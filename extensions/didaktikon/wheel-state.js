/* =============================================================================
   Glücksrad: der Zustand – `skr.ext.didaktikon.wheelState`
   -----------------------------------------------------------------------------
   Was im Layout `wheel` gerade gilt, und die Rechnung des Zugs. OHNE DOM. Nur für wheel.js.

     wheelState.create(einstellungen, gespeichert)   ein Zustand, siehe unten
     wheelState.clean(liste)       die Einträge als Texte, ohne Leerraum am Rand, ohne leere
     wheelState.checksum(text)     eine kurze Prüfsumme
     wheelState.random()           eine Zufallszahl in [0, 1), aus `crypto.getRandomValues`
     wheelState.shuffled(liste)    eine gemischte Kopie
     wheelState.remaining(e, r)    die Einträge im Rad: alle abzüglich der entfernten
     wheelState.stillThere(e, r)   die entfernten, soweit es sie unter den Einträgen noch gibt
     wheelState.norm(grad)         ein Winkel in [0, 360)
     wheelState.segmentAt(d, n)    das Segment unter dem Zeiger bei der Drehung d
     wheelState.target(…)          die Enddrehung einer Drehung
     wheelState.ease(t)            der Verlauf der Drehung, langsam auslaufend

   DER ZUSTAND kennt die Einstellungen der Seite (`entries`, `shuffle`, `remove`, `editable`)
   und den gespeicherten Stand `{h, entries, removed, rotation}`. Ändert die Autorin die
   Einstellungen, passt die Prüfsumme `h` nicht mehr, und das Rad beginnt neu. Geändert wird er
   nur über seine Methoden: `turn`, `remove`, `shuffle`, `restart`, `clear`, `read`.
   ============================================================================= */
(function () {
  "use strict";

  function clean(list) {
    return (Array.isArray(list) ? list : []).map(function (e) { return String(e).trim(); })
      .filter(function (e) { return e.length > 0; });
  }

  function checksum(text) {
    var h = 5381;
    for (var i = 0; i < text.length; i++) { h = ((h << 5) + h + text.charCodeAt(i)) | 0; }
    return (h >>> 0).toString(36);
  }

  /* Eine Zufallszahl in [0, 1) – aus der Kryptografie des Browsers, wo es sie gibt. */
  function random() {
    var c = window.crypto;
    if (c && typeof c.getRandomValues === "function") {
      var a = new Uint32Array(1);
      c.getRandomValues(a);
      return a[0] / 4294967296;
    }
    return Math.random();
  }

  function shuffled(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* Die Einträge im Rad: alle, abzüglich der entfernten – je Name so oft, wie er entfernt ist. */
  function remaining(entries, removed) {
    var left = {};
    removed.forEach(function (r) { left[r] = (left[r] || 0) + 1; });
    return entries.filter(function (e) {
      if (left[e]) { left[e]--; return false; }
      return true;
    });
  }

  /* Die entfernten, soweit es sie unter den Einträgen noch gibt. */
  function stillThere(entries, removed) {
    var count = {};
    entries.forEach(function (e) { count[e] = (count[e] || 0) + 1; });
    return removed.filter(function (r) {
      if (count[r]) { count[r]--; return true; }
      return false;
    });
  }

  function norm(deg) { return ((deg % 360) + 360) % 360; }

  /* Das Segment unter dem Zeiger (rechts, bei 0°) bei der Drehung `rotation`. */
  function segmentAt(rotation, count) {
    if (count < 1) { return -1; }
    return Math.min(count - 1, Math.floor(norm(-rotation) / (360 / count)));
  }

  /* Die Enddrehung: von `from` aus `turns` volle Runden, dann so weit, dass der Zeiger bei
     `offset` (0…1) im Segment `index` steht. */
  function target(from, index, count, offset, turns) {
    var seg = 360 / count;
    return from + turns * 360 + norm(-(index + offset) * seg - from);
  }

  function ease(t) { return 1 - Math.pow(1 - t, 3); }

  /* --- Der Zustand eines Rads ------------------------------------------------------------ */
  function State(s, saved) {
    this.editable = s.editable === true;
    this.mix = s.shuffle === true;
    // remove: true – der Gezogene fliegt raus, false – er bleibt, ohne Angabe – fragen.
    this.mode = s.remove === true ? "remove" : s.remove === false ? "keep" : "ask";
    var preset = clean(s.entries);
    this.h = checksum(JSON.stringify([preset, this.editable, this.mix]));
    var mine = !!saved && saved.h === this.h;
    if (mine && Array.isArray(saved.entries)) {
      this.entries = clean(saved.entries);
      this.removed = stillThere(this.entries, clean(saved.removed));
    } else {
      this.entries = this.mix ? shuffled(preset) : preset.slice();
      this.removed = [];
    }
    /* Der Drehstand bleibt mit dem Zustand; ohne ihn steht der Zeiger mitten im ersten Segment. */
    var count = this.left().length;
    this.rotation = mine && typeof saved.rotation === "number" ? norm(saved.rotation) : (count ? norm(-180 / count) : 0);
  }

  State.prototype.left = function () { return remaining(this.entries, this.removed); };

  State.prototype.data = function () {
    return { h: this.h, entries: this.entries, removed: this.removed, rotation: this.rotation };
  };

  /* Der Drehstand – während der Drehung Bild für Bild, danach `norm` auf [0, 360). */
  State.prototype.turn = function (rotation, done) { this.rotation = done ? norm(rotation) : rotation; };

  State.prototype.remove = function (name) { this.removed.push(name); };

  State.prototype.shuffle = function () { this.entries = shuffled(this.entries); };

  /* Neu beginnen: alle zurück ins Rad, gemischt, wenn die Seite es so will. */
  State.prototype.restart = function () {
    this.removed = [];
    if (this.mix) { this.entries = shuffled(this.entries); }
  };

  State.prototype.clear = function () {
    this.entries = [];
    this.removed = [];
  };

  /* Die Einträge aus dem Eingabefeld, eine Zeile je Eintrag; entfernt bleibt, wer noch da ist. */
  State.prototype.read = function (text) {
    this.entries = clean(String(text).split("\n"));
    this.removed = stillThere(this.entries, this.removed);
  };

  /* Der Zug steht vor der Drehung fest: ein Eintrag, eine zufällige Stelle in seinem Segment –
     nie auf einer Kante –, einige Runden und eine Dauer. Bei reduzierter Bewegung kurz. */
  State.prototype.plan = function (reduced) {
    var list = this.left();
    if (!list.length) { return null; }
    var index = Math.floor(random() * list.length);
    var from = this.rotation;
    return {
      list: list,
      from: from,
      to: target(from, index, list.length, 0.15 + random() * 0.7, reduced ? 1 : 5 + Math.floor(random() * 3)),
      duration: reduced ? 900 : 4200 + random() * 1600
    };
  };

  function create(settings, saved) { return new State(settings || {}, saved); }

  window.skr.ext.register("didaktikon", function () {
    return {
      wheelState: Object.freeze({
        create: create, clean: clean, checksum: checksum, random: random, shuffled: shuffled,
        remaining: remaining, stillThere: stillThere, norm: norm, segmentAt: segmentAt, target: target, ease: ease
      })
    };
  });
})();
