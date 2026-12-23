/* =============================================================================
   Glücksrad: die Darstellung – `skr.ext.didaktikon.wheelView`
   -----------------------------------------------------------------------------
   Was das Layout `wheel` neben dem Rad zeigt. Liest den Zustand, ändert ihn nie. Nur für wheel.js.

     wheelView.lines(el, entries, removed)   die Liste der Einträge, die gezogenen durchgestrichen
     wheelView.sound(el, an, lautstärke)     Lautsprecher, Schieber und Stummschalter
     wheelView.volume(el, offen)             den Schieber öffnen oder schließen
     wheelView.card(ergebnis, reduziert)     die Karte mit dem Ergebnis, siehe unten
     wheelView.confetti(zufall)              Konfetti über die ganze Fläche

   DIE LISTE zeigt, wer schon gezogen ist: durchgestrichen und ausgegraut. Mit `editable` liegt
   sie als Spiegel hinter dem durchsichtigen Eingabefeld, Zeile für Zeile deckungsgleich, und
   scrollt mit ihm; sonst steht sie allein.
   ============================================================================= */
(function () {
  "use strict";

  var ctx = null;
  var LEAVE = 350, STAND = 2200;

  function T(key, values) { return ctx ? ctx.text(key, values) : key; }
  function dom() { return window.skr.ext.didaktikon.dom; }
  function empty(node) { while (node.firstChild) { node.removeChild(node.firstChild); } }

  /* Je Name so oft gezogen, wie er entfernt ist, von oben nach unten. */
  function counter(removed) {
    var left = {};
    removed.forEach(function (r) { left[r] = (left[r] || 0) + 1; });
    return function (name) {
      if (!name || !left[name]) { return false; }
      left[name]--;
      return true;
    };
  }

  /* Mit Eingabefeld: sein Text Zeile für Zeile, auch leere Zeilen und Leerzeichen. */
  function mirror(el, drawn) {
    var rows = el.input.value.split("\n");
    rows.forEach(function (row, i) {
      el.list.appendChild(dom().element("span", "skr-didaktikon-wheel__line" + (drawn(row.trim()) ? " skr-didaktikon-wheel__line--drawn" : ""), row));
      // Ein Umbruch nach jeder Zeile; nach der letzten ein Leerzeichen, das ihn trägt.
      el.list.appendChild(document.createTextNode(i < rows.length - 1 ? "\n" : "\n "));
    });
    el.list.scrollTop = el.input.scrollTop;
  }

  function items(el, entries, drawn) {
    var ol = dom().element("ol", "skr-didaktikon-wheel__items");
    entries.forEach(function (name) {
      var gone = drawn(name);
      var li = dom().element("li", "skr-didaktikon-wheel__line" + (gone ? " skr-didaktikon-wheel__line--drawn" : ""), name);
      // Für Screenreader: Durchstreichen allein sagt nichts.
      if (gone) { li.appendChild(dom().element("span", "skr-visually-hidden", " – " + T("wheelDrawnMark"))); }
      ol.appendChild(li);
    });
    el.list.appendChild(ol);
  }

  function lines(el, entries, removed) {
    if (!el.list) { return; }
    empty(el.list);
    if (el.input) { mirror(el, counter(removed)); }
    else { items(el, entries, counter(removed)); }
  }

  function sound(el, on, level) {
    var percent = Math.round(level * 100) + " %";
    if (on && level > 0) { el.sound.setAttribute("data-skr-didaktikon-wheel-audible", ""); }
    else { el.sound.removeAttribute("data-skr-didaktikon-wheel-audible"); }
    el.sound.setAttribute("title", T("wheelSound") + " – " + (on ? percent : T("wheelSoundOff")));
    if (el.mute) {
      el.mute.setAttribute("aria-pressed", on ? "false" : "true");
      el.mute.textContent = on ? T("wheelSoundOff") : T("wheelSoundOn");
    }
    if (el.volume) {
      el.volume.value = String(Math.round(level * 100));
      el.volume.disabled = !on;
      el.volume.setAttribute("aria-valuetext", percent);
    }
  }

  function volume(el, open) {
    if (!el.volumePanel) { return; }
    el.volumePanel.hidden = !open;
    el.sound.setAttribute("aria-expanded", open ? "true" : "false");
  }

  /* --- Die Karte mit dem Ergebnis -------------------------------------------------------- */
  /* Ein Hinweis nach dem Zug („… bleibt im Rad“, „… ist aus dem Rad“) blendet weich ein und steht
     kurz; dann blendet die ganze Karte mit dem Namen zügig aus (wheel.css). Fragt das Rad nach,
     bleibt die Karte bis zur Antwort stehen. */
  function Card(box, reduced) {
    this.box = box;
    this.reduced = reduced;
    this.timer = null;
  }

  Card.prototype.stop = function () {
    if (this.timer) { window.clearTimeout(this.timer); this.timer = null; }
    this.box.classList.remove("skr-didaktikon-wheel__result--leaving");
  };

  Card.prototype.clear = function () {
    this.stop();
    this.box.hidden = true;
    empty(this.box);
  };

  /* Die Karte mit dem Namen; liefert die Zeile für den Hinweis. */
  Card.prototype.open = function (name) {
    this.clear();
    this.box.appendChild(dom().element("p", "skr-didaktikon-wheel__winner", name));
    return this.box.appendChild(dom().element("p", "skr-didaktikon-wheel__note"));
  };

  Card.prototype.show = function () { this.box.hidden = false; };

  /* Entfernen oder Behalten; der Fokus springt auf die erste Wahl. */
  Card.prototype.ask = function (note, onDrop, onKeep) {
    var bar = dom().element("div", "skr-didaktikon-wheel__decide");
    [[T("wheelRemove"), true, onDrop], [T("wheelKeep"), false, onKeep]].forEach(function (c) {
      var b = dom().button("skr-btn " + (c[1] ? "skr-btn--primary" : "skr-btn--ghost"), c[0]);
      b.addEventListener("click", c[2]);
      bar.appendChild(b);
    });
    this.box.appendChild(bar);
    note.textContent = T("wheelDecide");
    this.show();
    bar.querySelector("button").focus();
  };

  /* Nach der Antwort: die Wahl verschwindet; liefert die Zeile für den Hinweis. */
  Card.prototype.settle = function () {
    var bar = this.box.querySelector(".skr-didaktikon-wheel__decide");
    if (bar && bar.parentNode) { bar.parentNode.removeChild(bar); }
    return this.box.querySelector(".skr-didaktikon-wheel__note");
  };

  Card.prototype.flash = function (note, text) {
    if (!note) { return; }
    var self = this, box = this.box;
    this.stop();
    note.textContent = text;
    note.classList.remove("skr-didaktikon-wheel__note--flash");
    void note.offsetWidth; // die Animation von vorn
    note.classList.add("skr-didaktikon-wheel__note--flash");
    if (typeof window.setTimeout !== "function") { return; }
    this.timer = window.setTimeout(function () {
      box.classList.add("skr-didaktikon-wheel__result--leaving");
      self.timer = window.setTimeout(function () {
        self.timer = null;
        box.classList.remove("skr-didaktikon-wheel__result--leaving");
        box.hidden = true;
        empty(box);
      }, self.reduced ? 0 : LEAVE);
    }, STAND);
  };

  /* --- Konfetti -------------------------------------------------------------------------- */
  /* Ein Regen aus Schnipseln über die ganze Fläche: Elemente mit Farbklassen aus wheel.css,
     bewegt Bild für Bild, nach gut drei Sekunden wieder entfernt. */
  function bits(layer, random) {
    var w = window.innerWidth || 1200, h = window.innerHeight || 800, all = [];
    for (var i = 0; i < 160; i++) {
      var e = layer.appendChild(dom().element("span", "skr-didaktikon-wheel__bit skr-didaktikon-wheel__bit--" + (1 + (i % 6)) + (i % 3 === 0 ? " skr-didaktikon-wheel__bit--round" : "")));
      all.push({
        e: e, x: random() * w, y: -20 - random() * h * 0.6,
        vx: (random() - 0.5) * 120, vy: 140 + random() * 220,
        r: random() * 360, vr: (random() - 0.5) * 720,
        sway: random() * Math.PI * 2, swing: 20 + random() * 40
      });
    }
    return all;
  }

  function move(b, dt, age, fade) {
    b.vy += 60 * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.r += b.vr * dt;
    var x = b.x + Math.sin(b.sway + age / 300) * b.swing;
    b.e.style.transform = "translate(" + x.toFixed(1) + "px," + b.y.toFixed(1) + "px) rotate(" + b.r.toFixed(0) + "deg) rotateX(" + (age / 4 + b.sway * 57).toFixed(0) + "deg)";
    b.e.style.opacity = String(fade);
  }

  function confetti(random) {
    var body = document.body;
    if (!body) { return; }
    var layer = dom().element("div", "skr-didaktikon-wheel__confetti");
    layer.setAttribute("aria-hidden", "true");
    var all = bits(layer, random);
    body.appendChild(layer);
    var last = null, age = 0, LIFE = 3400;
    function frame(now) {
      if (last === null) { last = now; }
      var dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      age += dt * 1000;
      var fade = age > LIFE - 600 ? Math.max(0, (LIFE - age) / 600) : 1;
      all.forEach(function (b) { move(b, dt, age, fade); });
      if (age < LIFE) { window.requestAnimationFrame(frame); return; }
      if (layer.parentNode) { layer.parentNode.removeChild(layer); }
    }
    window.requestAnimationFrame(frame);
  }

  window.skr.ext.register("didaktikon", function (c) {
    ctx = c;
    return {
      wheelView: Object.freeze({
        lines: lines, sound: sound, volume: volume, confetti: confetti,
        card: function (box, reduced) { return new Card(box, reduced); }
      })
    };
  });
})();
