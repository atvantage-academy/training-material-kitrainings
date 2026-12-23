/* =============================================================================
   Auswahl aus dem Pool: Darstellung und Steuerung – `skr.ext.didaktikon.poolChoice`
   -----------------------------------------------------------------------------
   Die Themen zum Anhaken im Baustein (#622). Wissens-Check und Kreuzworträtsel rufen sie über
   `pool.choice(daten, optionen)` (payload.js), das hierher weitergibt; den Zustand hält
   pool-selection.js. Lädt nach dom.js, done.js und pool-selection.js.

     poolChoice.create(daten, optionen)   die Auswahl, Optionen und Ergebnis siehe unten

   Aufklappbar über „Auswahl ändern“ (`<details>`), damit der Baustein kompakt bleibt: je Gruppe
   ein `<fieldset>` mit dem Titel der Kategorie als `<legend>` – die Gruppe ohne Kategorie heißt
   „Weitere Themen“ –, darin je Thema eine Checkbox mit Label. Titel sind Klartext und kommen
   als Text in die Seite, nie als HTML. Jede Änderung gilt sofort: Der Baustein zieht neu
   (`onChange(wahl)`). „Zurück zur Vorauswahl“ stellt die Vorauswahl der Autorin wieder her.

       optionen.prefix   Klasse des Bausteins, Präfix der Klassen (`skr-didaktikon-quiz`)
       optionen.kind     `quiz` oder `crossword` – wählt die Texte
       optionen.key      Schlüssel in `skr.storage` (siehe pool-selection.js)
       optionen.button   Klassen des Knopfs „Zurück zur Vorauswahl“
       optionen.ask      () vor jeder Änderung: `true` oder ein Promise darauf – sonst bleibt die
                         Wahl, und die Kästchen kehren zurück. Der Baustein fragt nur nach, wenn
                         ein Durchgang läuft, der verloren ginge.
       optionen.onChange (wahl) nach jeder Änderung

   NUR ERLEDIGTE THEMEN (#643): Ob ein Thema erledigt ist, sagt done.js über seine Themenseite –
   die Adresse trägt das Thema in den Daten (`href`, build/payload.mjs), dazu die Kennung der Seite
   (`pageId`, #776), die es done.js mitteilt (`donePages`). Ist eines erledigt, lassen
   sich nur erledigte anhaken (pool-selection.js): Die übrigen stehen ausgegraut da, mit
   „noch nicht erledigt“, und über den Gruppen steht, warum. Ohne done.js oder ohne Adresse gilt
   ein Thema als nicht erledigt.

   ÄNDERT SICH DER STAND AUF DIESER SEITE (`skr-didaktikon-donechange`, #748), etwa weil die
   Themenseite unter dem Wissens-Check als erledigt gespeichert wird, ziehen Kästchen, Hinweis und
   „Zurück zur Vorauswahl“ nach. Die Wahl und das Gezogene bleiben (pool-selection.js); ein noch
   angehaktes Thema, das nicht mehr wählbar ist, lässt sich abhaken.

   DER HINWEIS STEHT UNTER DER AUSWAHL, NICHT IN IHR: eine Live-Region (`role="status"`), immer
   im Baum – leer braucht sie keinen Platz, und auch bei zugeklappter Auswahl wird angesagt,
   dass neu gezogen ist oder weniger da ist als vorgesehen.

   Ergebnis: `{ element, selection(), note(text), open() }` – `note` setzt den Hinweis, `open`
   klappt die Auswahl auf.

   ZWEIMAL GELADEN, EINMAL ANGEMELDET – wie payload.js.
   ============================================================================= */
(function () {
  "use strict";
  var ext = window.skr && window.skr.ext;
  if (!ext || (ext.didaktikon && "poolChoice" in ext.didaktikon)) { return; }

  var ctx = null;
  var dom = ext.didaktikon.dom;
  function T(schluessel, werte) { return ctx.text(schluessel, werte); }

  function liste(v) { return Array.isArray(v) ? v : []; }

  /* Ob ein Thema als erledigt gespeichert ist – über die Adresse seiner Themenseite; ihre Kennung
     erfährt done.js, damit der Stand in jeder Sprachfassung gilt (#787). */
  function adressenIn(daten, kennungen) {
    var adressen = {};
    var seiten = ext.didaktikon.donePages;
    liste(daten.groups).forEach(function (g) {
      liste(g && g.subjects).forEach(function (m) {
        if (!m || m.id === undefined || !m.href) { return; }
        adressen[String(m.id)] = m.href;
        if (typeof m.pageId === "string" && m.pageId) {
          kennungen.push(m.pageId);
          if (seiten) { seiten.add(m.href, m.pageId); }
        }
      });
    });
    return adressen;
  }

  function Choice(daten, optionen) {
    this.daten = daten;
    this.options = optionen;
    this.p = optionen.prefix;
    var done = ext.didaktikon.done;
    var kennungen = [];
    var adressen = adressenIn(daten, kennungen);
    var erledigt = function (id) { return Boolean(done && adressen[id] && done.get(adressen[id])); };
    this.selection = ext.didaktikon.poolSelection.create(daten, optionen.key, window.skr.storage, erledigt);
    this.boxes = [];
    this.build();
    if (done) { this.follow(adressen, kennungen, done); }
  }

  /* Nur eine Änderung an einer Themenseite dieser Auswahl zählt – erkannt am Pfad oder an der
     Kennung. */
  Choice.prototype.follow = function (adressen, kennungen, done) {
    var self = this;
    var pfade = Object.keys(adressen).map(function (id) { return done.path(adressen[id]); });
    window.addEventListener("skr-didaktikon-donechange", function (e) {
      var d = e.detail || {};
      if (pfade.indexOf(d.path) >= 0 || (d.pageId && kennungen.indexOf(d.pageId) >= 0)) { self.selection.update(); self.showState(); }
    });
  };

  /* --- Darstellung ------------------------------------------------------------------- */

  Choice.prototype.build = function () {
    var p = this.p;
    this.frame = dom.element("div", p + "__pool");
    this.details = dom.element("details", p + "__pool-choice");
    this.details.appendChild(dom.element("summary", p + "__pool-toggle", T("poolChange")));
    this.details.appendChild(dom.element("p", p + "__pool-intro", T(this.options.kind + "PoolIntro")));
    this.doneOnly = dom.element("p", p + "__pool-intro", T("poolDoneOnly"));
    this.groupsStart = null;
    liste(this.daten.groups).forEach(function (g) {
      if (g) {
        var feld = this.details.appendChild(this.group(g));
        if (!this.groupsStart) { this.groupsStart = feld; }
      }
    }, this);
    this.details.appendChild(this.actions());
    this.showDoneOnly();
    this.hint = dom.element("p", p + "__pool-note");
    this.hint.setAttribute("role", "status");
    this.frame.appendChild(this.details);
    this.frame.appendChild(this.hint);
  };

  Choice.prototype.group = function (g) {
    var feld = dom.element("fieldset", this.p + "__pool-group");
    var titel = g.category !== undefined ? String(g.title !== undefined ? g.title : g.category) : T("poolOther");
    feld.appendChild(dom.element("legend", this.p + "__pool-legend", titel));
    var optionen = dom.element("div", this.p + "__pool-options");
    liste(g.subjects).forEach(function (m) {
      if (m && m.id !== undefined) {
        optionen.appendChild(this.option(String(m.id), m.title !== undefined ? String(m.title) : String(m.id)));
      }
    }, this);
    feld.appendChild(optionen);
    return feld;
  };

  /* Das Label umschließt die Checkbox – so benennt es sie ohne Kennung. */
  Choice.prototype.option = function (id, text) {
    var self = this;
    var label = dom.element("label", this.p + "__pool-option");
    var box = dom.element("input");
    box.type = "checkbox";
    box.value = id;
    box.addEventListener("change", function () { self.change(self.selection.clean(self.checked()), box); });
    label.appendChild(box);
    label.appendChild(dom.element("span", null, text));
    var k = { id: id, box: box, label: label, pending: null };
    this.boxes.push(k);
    this.showOption(k);
    return label;
  };

  /* Nicht wählbar: ausgegraut mit „noch nicht erledigt“ – abhaken lässt es sich, solange es
     angehakt ist. */
  Choice.prototype.showOption = function (k) {
    var offen = this.selection.open(k.id);
    k.box.checked = this.selection.has(k.id);
    k.box.disabled = !offen && !k.box.checked;
    k.label.classList.toggle(this.p + "__pool-option--pending", !offen);
    if (!offen && !k.pending) { k.pending = k.label.appendChild(dom.element("span", this.p + "__pool-pending", T("poolNotDone"))); }
    if (offen && k.pending) { k.pending.remove(); k.pending = null; }
  };

  /* „Nur erledigte Themen“ steht über den Gruppen – nur, solange es gilt. */
  Choice.prototype.showDoneOnly = function () {
    var da = this.doneOnly.parentNode === this.details;
    if (this.selection.limited && !da) { this.details.insertBefore(this.doneOnly, this.groupsStart || this.reset.parentNode); }
    if (!this.selection.limited && da) { this.doneOnly.remove(); }
  };

  Choice.prototype.showState = function () {
    this.showDoneOnly();
    this.boxes.forEach(this.showOption, this);
    this.showReset();
  };

  Choice.prototype.actions = function () {
    var self = this;
    this.reset = dom.button(this.options.button || "", T("poolReset"));
    this.reset.addEventListener("click", function () { self.change(self.selection.preset, self.reset); });
    this.showReset();
    var aktionen = dom.element("div", this.p + "__pool-actions");
    aktionen.appendChild(this.reset);
    return aktionen;
  };

  Choice.prototype.show = function () { this.boxes.forEach(this.showOption, this); };

  Choice.prototype.showReset = function () { this.reset.hidden = this.selection.isPreset(); };

  /* --- Steuerung --------------------------------------------------------------------- */

  Choice.prototype.checked = function () {
    return this.boxes.filter(function (k) { return k.box.checked; }).map(function (k) { return k.id; });
  };

  /* EINE ÄNDERUNG GILT ERST NACH DER RÜCKFRAGE (`optionen.ask`), falls der Baustein eine stellt:
     Bricht die Person ab, kehren die Kästchen zurück. So oder so bleibt der Fokus, wo sie
     geklickt hat – der Dialog hat ihn zwischendurch genommen. */
  Choice.prototype.change = function (neu, ausloeser) {
    var self = this;
    var frage = this.options.ask ? this.options.ask() : true;
    if (frage && typeof frage.then === "function") {
      frage.then(function (ja) { self.apply(neu, !!ja); if (ausloeser.focus) { ausloeser.focus(); } });
    } else {
      this.apply(neu, frage !== false);
    }
  };

  Choice.prototype.apply = function (neu, ja) {
    if (ja) {
      this.selection.set(neu);
      this.showReset();
    }
    this.show();
    if (ja) { this.options.onChange(this.selection.current); }
  };

  function create(daten, optionen) {
    var c = new Choice(daten, optionen);
    return {
      element: c.frame,
      selection: function () { return c.selection.current; },
      note: function (text) { c.hint.textContent = text || ""; },
      open: function () { c.details.setAttribute("open", ""); }
    };
  }

  ext.register("didaktikon", function (c) {
    ctx = c;
    return { poolChoice: Object.freeze({ create: create }) };
  });
})();
