/* =============================================================================
   Glücksrad – Layout `wheel` (#530)
   -----------------------------------------------------------------------------
   Gehört zu `wheel.css` und `templates/wheel.html`. Das Skriptorium lädt beides auf jeder
   Seite mit `layout: wheel` (extension.yml), nach `dom.js` und den Teilen des Rads.

   DIE EINSTELLUNGEN STEHEN IM FRONT MATTER (schemas/wheel.schema.json), gelesen über
   `ctx.page.fields`:

     wheel:
       entries: [Anna, Ben, Clara]   die Einträge; mit `editable` der Anfangsstand
       shuffle: true                 zu Beginn und bei „Neu beginnen“ mischen
       remove: true                  true: der Gezogene fliegt raus · false: er bleibt ·
                                     ohne Angabe: nach jedem Zug fragen
       editable: true                Eingabefeld, eine Zeile je Eintrag

   DER ZUG STEHT VOR DER DREHUNG FEST: Erst wird zufällig ein Eintrag gewählt
   (`crypto.getRandomValues`), dann die Drehung so berechnet, dass der Zeiger rechts auf
   einer zufälligen Stelle in dessen Segment stehen bleibt – nie auf einer Kante. Das Ticken
   folgt dem Segment unter dem Zeiger, Bild für Bild. Zum Ergebnis Applaus und Konfetti in den
   Farben des Themes (wheel.css), Konfetti nicht bei reduzierter Bewegung. Ton und Lautstärke
   gelten für alle Räder der Unterlage.

   DIE TEILE, in der Reihenfolge der extension.yml:
     - wheel-state.js   der Zustand ohne DOM: Einträge, entfernte, Drehstand, Rechnung des Zugs
     - wheel-sound.js   der Ton über Web Audio: Klacken und Applaus
     - wheel-disc.js    das Rad als SVG
     - wheel-view.js    die Darstellung daneben: Liste, Ergebniskarte, Ton, Konfetti
     - wheel.js         die Steuerung: liest Einstellungen und Stand, verbindet die Teile

   DER ZUSTAND BLEIBT IM BROWSER – über `skr.storage` des Skriptoriums, unter dem Bereich der
   Unterlage, je Seite (`skr-didaktikon:wheel:«pfad»`): Einträge in ihrer Reihenfolge, die
   entfernten und der Drehstand. Ändert die Autorin die Einträge im Front Matter, beginnt das
   Rad neu (Prüfsumme). Ton und Lautstärke unter `skr-didaktikon:wheel-sound` und
   `skr-didaktikon:wheel-volume`.

   AM OBJEKT DES LAYOUTS (Client-API der Bühne): `skr.layout.spin()`, `shuffle()`,
   `restart()` – steuernd, also hinter `ctx.guard`.
   ============================================================================= */
(function () {
  "use strict";

  var ctx = null;
  var ext = null, state = null, audio = null, view = null;
  var KEY_PREFIX = "skr-didaktikon:wheel:";
  var KEY_SOUND = "skr-didaktikon:wheel-sound";
  var KEY_VOLUME = "skr-didaktikon:wheel-volume";
  var api = { spin: function () {}, shuffle: function () {}, restart: function () {} };

  function T(key, values) { return ctx ? ctx.text(key, values) : key; }

  function settings() {
    var f = ctx && ctx.page && ctx.page.fields;
    return (f && f.wheel) || {};
  }

  /* Die Elemente des Layouts, über ihre Haken in templates/wheel.html. */
  function elements(root) {
    function q(name) { return root.querySelector("[data-skr-didaktikon-wheel-" + name + "]"); }
    return {
      disc: q("disc"), fallback: q("fallback"), spin: q("spin"), result: q("result"), input: q("entries"),
      list: q("list"), tools: q("tools"), shuffle: q("shuffle"), restart: q("restart"),
      clear: q("clear"), sound: q("sound"), volumePanel: q("volume-panel"),
      volume: q("volume"), mute: q("mute")
    };
  }

  /* --- Die Steuerung ------------------------------------------------------------------- */
  function Wheel(root, el) {
    this.root = root;
    this.el = el;
    this.store = window.skr.storage;
    this.key = KEY_PREFIX + location.pathname;
    this.reduced = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    this.state = state.create(settings(), this.store.get(this.key));
    this.sound = this.store.get(KEY_SOUND) !== false;
    var volume = this.store.get(KEY_VOLUME);
    audio.volume(typeof volume === "number" ? volume : 0.8);
    this.spinning = false;
    this.pending = null;
    this.highlight = null;
    // Ohne Skript und im Druck stehen die Einträge als Liste da; jetzt ersetzt sie das Rad.
    if (el.fallback && el.fallback.parentNode) { el.fallback.parentNode.removeChild(el.fallback); }
    this.disc = ext.wheelDisc(el.disc);
    this.disc.turn(this.state.rotation);
    this.card = view.card(el.result, this.reduced);
  }

  Wheel.prototype.save = function () { this.store.set(this.key, this.state.data()); };

  Wheel.prototype.draw = function () {
    var s = this.state, el = this.el, list = s.left(), n = list.length;
    this.disc.draw({
      list: list, lit: this.highlight, label: T("wheelLabel", { count: n }),
      message: n ? "" : (s.entries.length ? T("wheelAllDrawn") : T("wheelEmpty"))
    });
    el.spin.disabled = n === 0 || this.spinning;
    el.shuffle.disabled = this.spinning || s.entries.length < 2;
    el.restart.disabled = this.spinning || s.removed.length === 0;
    if (el.clear) { el.clear.disabled = this.spinning || s.entries.length === 0; }
    view.lines(el, s.entries, s.removed);
    return list;
  };

  Wheel.prototype.changed = function () { this.save(); this.draw(); };

  Wheel.prototype.clearResult = function () {
    this.pending = null;
    this.highlight = null;
    this.card.clear();
  };

  Wheel.prototype.remove = function (name) {
    this.state.remove(name);
    this.changed();
  };

  /* --- Der Zug ------------------------------------------------------------------------- */
  Wheel.prototype.result = function (name) {
    var self = this, mode = this.state.mode;
    this.clearResult();
    var note = this.card.open(name);
    if (mode === "ask") {
      this.pending = name;
      this.card.ask(note, function () { self.decide(true); }, function () { self.decide(false); });
      return;
    }
    if (mode === "remove") {
      this.remove(name);
      this.card.flash(note, T("wheelRemoved", { entry: name }));
    } else {
      this.card.flash(note, T("wheelResult", { entry: name }));
    }
    this.card.show();
  };

  Wheel.prototype.decide = function (drop) {
    if (this.pending === null) { return; }
    var name = this.pending;
    this.pending = null;
    var note = this.card.settle();
    if (drop) {
      this.remove(name);
      this.card.flash(note, T("wheelRemoved", { entry: name }));
    } else {
      this.card.flash(note, T("wheelKept", { entry: name }));
    }
    this.el.spin.focus();
  };

  Wheel.prototype.busy = function (on) {
    this.spinning = on;
    if (on) { this.root.setAttribute("data-skr-didaktikon-wheel-spinning", ""); }
    else { this.root.removeAttribute("data-skr-didaktikon-wheel-spinning"); }
    if (this.el.input) { this.el.input.readOnly = on; }
  };

  Wheel.prototype.spin = function () {
    if (this.spinning) { return; }
    if (this.pending !== null) { this.decide(false); }
    var self = this, s = this.state, plan = s.plan(this.reduced);
    if (!plan) { return; }
    this.clearResult();
    var began = null, last = state.segmentAt(plan.from, plan.list.length);
    this.busy(true);
    this.draw();
    if (this.sound) { audio.prepare(); }
    function frame(now) {
      if (began === null) { began = now; }
      var t = Math.min(1, (now - began) / plan.duration);
      s.turn(plan.from + (plan.to - plan.from) * state.ease(t));
      self.disc.turn(s.rotation);
      var at = state.segmentAt(s.rotation, plan.list.length);
      if (at !== last) { last = at; if (self.sound) { audio.tick(); } }
      if (t < 1) { window.requestAnimationFrame(frame); return; }
      self.stopped(plan);
    }
    window.requestAnimationFrame(frame);
  };

  /* Das Rad steht: der Eintrag unter dem Zeiger hat gewonnen. */
  Wheel.prototype.stopped = function (plan) {
    var s = this.state;
    s.turn(plan.to, true);
    this.disc.turn(s.rotation);
    this.busy(false);
    this.save();
    var won = plan.list[state.segmentAt(s.rotation, plan.list.length)];
    if (this.sound) { audio.applause(); }
    if (!this.reduced) { view.confetti(state.random); }
    this.result(won);
    this.highlight = won;
    this.draw();
  };

  /* --- Mischen, Neu beginnen, Leeren, Eingabe ------------------------------------------- */
  Wheel.prototype.fill = function () { if (this.el.input) { this.el.input.value = this.state.entries.join("\n"); } };

  Wheel.prototype.shuffle = function () {
    if (this.spinning || this.state.entries.length < 2) { return; }
    this.state.shuffle();
    this.fill();
    this.changed();
  };

  Wheel.prototype.restart = function () {
    if (this.spinning) { return; }
    this.clearResult();
    this.state.restart();
    this.fill();
    this.changed();
  };

  /* Leeren: alle Einträge weg, nach Rückfrage (dom.js) – nur mit Eingabefeld. */
  Wheel.prototype.clear = function () {
    var self = this;
    if (this.spinning || !this.el.input || this.state.entries.length === 0) { return Promise.resolve(false); }
    return ext.dom.confirm(T("wheelClearTitle"), T("wheelClearText"), T("wheelClear")).then(function (yes) {
      if (yes !== true) { return false; }
      self.clearResult();
      self.state.clear();
      self.el.input.value = "";
      self.changed();
      self.el.input.focus();
      return true;
    });
  };

  /* Das Eingabefeld: eine Zeile je Eintrag; ein offener Zug verfällt, wenn sein Eintrag geht. */
  Wheel.prototype.edit = function () {
    this.state.read(this.el.input.value);
    if (this.pending !== null && this.state.left().indexOf(this.pending) < 0) { this.clearResult(); }
    this.changed();
  };

  /* --- Eingaben ------------------------------------------------------------------------ */
  Wheel.prototype.listen = function () {
    var self = this, el = this.el;
    function on(target, method) { target.addEventListener("click", function () { return method.call(self); }); }
    if (el.input) {
      this.fill();
      el.input.addEventListener("input", function () { self.edit(); });
      if (el.list && el.list.parentNode) { el.list.parentNode.classList.add("skr-didaktikon-wheel__field--mirrored"); }
      el.input.addEventListener("scroll", function () { if (el.list) { el.list.scrollTop = el.input.scrollTop; } });
    }
    on(el.spin, this.spin);
    on(el.disc, this.spin);
    on(el.shuffle, this.shuffle);
    on(el.restart, this.restart);
    if (el.clear) { on(el.clear, this.clear); }
    this.listenSound();
    /* Die Leertaste dreht, solange der Fokus nicht in einem Feld oder auf einem Knopf steht. */
    document.addEventListener("keydown", function (e) {
      if (e.key !== " " || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) { return; }
      var t = e.target;
      if (t && t.closest && t.closest("input, textarea, select, button, a, [contenteditable], dialog")) { return; }
      e.preventDefault();
      self.spin();
    });
  };

  Wheel.prototype.showSound = function () { view.sound(this.el, this.sound, audio.level()); };

  Wheel.prototype.toggleSound = function () {
    this.sound = !this.sound;
    this.store.set(KEY_SOUND, this.sound);
    this.showSound();
  };

  /* Der Lautsprecher öffnet den Schieber; Escape und ein Klick daneben schließen ihn. */
  Wheel.prototype.listenSound = function () {
    var self = this, el = this.el;
    el.sound.addEventListener("click", function () {
      if (!el.volumePanel) { self.toggleSound(); return; }
      view.volume(el, el.volumePanel.hidden);
      if (!el.volumePanel.hidden && el.volume && !el.volume.disabled) { el.volume.focus(); }
    });
    if (el.mute) { el.mute.addEventListener("click", function () { self.toggleSound(); }); }
    if (el.volume) {
      el.volume.addEventListener("input", function () {
        audio.volume(Number(el.volume.value) / 100);
        self.store.set(KEY_VOLUME, audio.level());
        self.showSound();
      });
      // Zur Probe ein Klick in der neuen Lautstärke, wenn der Schieber losgelassen wird.
      el.volume.addEventListener("change", function () { if (self.sound) { audio.tick(); } });
    }
    document.addEventListener("click", function (e) {
      if (!el.volumePanel || el.volumePanel.hidden) { return; }
      var t = e.target;
      if (t && t.closest && t.closest("[data-skr-didaktikon-wheel-sound], [data-skr-didaktikon-wheel-volume-panel]")) { return; }
      view.volume(el, false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && el.volumePanel && !el.volumePanel.hidden) { view.volume(el, false); el.sound.focus(); }
    });
  };

  function start() {
    var root = document.querySelector("[data-skr-didaktikon-wheel]");
    if (!root) { return; }
    ext = window.skr.ext.didaktikon;
    state = ext.wheelState;
    audio = ext.wheelSound;
    view = ext.wheelView;
    var wheel = new Wheel(root, elements(root));
    api.spin = function () { wheel.spin(); };
    api.shuffle = function () { wheel.shuffle(); };
    api.restart = function () { wheel.restart(); };
    wheel.listen();
    wheel.el.spin.hidden = false;
    wheel.el.tools.hidden = false;
    wheel.showSound();
    wheel.draw();
  }

  window.skr.ext.register("didaktikon", function (c) {
    ctx = c;
    var methods = {};
    ["spin", "shuffle", "restart"].forEach(function (k) {
      methods[k] = ctx.guard("wheel." + k, function () { api[k](); });
    });
    window.skr.layouts.define("didaktikon.wheel", methods);
    return {};
  });

  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", start); }
  else { start(); }
})();
