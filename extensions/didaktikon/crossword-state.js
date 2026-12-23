/* =============================================================================
   Kreuzworträtsel: der Zustand – `skr.ext.didaktikon.crosswordState(optionen)`
   -----------------------------------------------------------------------------
   Was in einem Rätsel gerade gilt: die Buchstaben in den Feldern, das aktuelle Feld und die
   Richtung, ob es aufgelöst ist, und der Stand im Browser. OHNE DOM: Ein Feld ist eines aus
   `crosswordGrid.fields`, sein Wert steht unter seinem `index`. Lädt nach crossword-grid.js.
   Nur für crossword.js und seine Teile.

     optionen.lage       das Gitter aus `crosswordGrid.lay`
     optionen.felder     seine Felder aus `crosswordGrid.fields`
     optionen.words      die Begriffe in der Reihenfolge des Autors – für die Prüfsumme
     optionen.solution   das Lösungswort, wie im Gitter (`crosswordGrid.term`)
     optionen.storage    `skr.storage`
     optionen.key        der Schlüssel darin

     werte                je Feld sein Buchstabe oder ""
     aktuell, richtung    das aktuelle Feld; "H" waagrecht, "V" senkrecht
     aufgeloest           ob „Auflösen“ das Rätsel gefüllt hat

   DER FORTSCHRITT BLEIBT IM BROWSER (#394): `{ h, a, e }` – Prüfsumme der Begriffe und des
   Lösungsworts, aufgelöst, die Buchstaben in Lesereihenfolge. Ändert der Autor das Rätsel,
   passt die Prüfsumme nicht mehr, und der Stand wird verworfen.
   ============================================================================= */
(function () {
  "use strict";

  var grid = window.skr.ext.didaktikon.crosswordGrid;

  function State(optionen) {
    var feldAn = {};
    this.lage = optionen.lage;
    this.felder = optionen.felder;
    this.felder.forEach(function (f) { feldAn[f.r + ":" + f.c] = f; });
    this.feldAn = feldAn;
    this.werte = this.felder.map(function () { return ""; });
    this.aktuell = this.felder[0];
    this.richtung = "H";
    this.aufgeloest = false;
    this.storage = optionen.storage;
    this.key = optionen.key;
    this.pruefsumme = grid.checksum(optionen.words.join(",") + "|" + optionen.solution);
  }

  State.prototype.wert = function (feld) { return this.werte[feld.index]; };
  State.prototype.setzen = function (feld, zeichen) { this.werte[feld.index] = zeichen; };

  /* Das Wort eines Felds in einer Richtung – oder sein erstes, wenn es dort keines hat. */
  State.prototype.wortAn = function (feld, richtung) {
    var woerter = this.lage.woerter;
    var treffer = feld.woerter.filter(function (fw) { return woerter[fw.wort].richtung === richtung; })[0];
    return treffer ? treffer.wort : feld.woerter[0].wort;
  };

  /* Das aktuelle Wort; die Richtung folgt ihm. */
  State.prototype.wort = function () {
    var wi = this.wortAn(this.aktuell, this.richtung);
    this.richtung = this.lage.woerter[wi].richtung;
    return wi;
  };

  /* Ein zweiter Klick auf das aktuelle Feld wechselt die Richtung – wo zwei Wörter kreuzen. */
  State.prototype.drehen = function (feld) {
    if (this.aktuell !== feld || feld.woerter.length < 2) { return false; }
    this.richtung = this.richtung === "H" ? "V" : "H";
    return true;
  };

  /* Ein Hinweis gewählt: seine Richtung und das erste leere Feld des Worts, sonst das erste. */
  State.prototype.waehlen = function (wi) {
    var self = this, w = this.lage.woerter[wi];
    this.richtung = w.richtung;
    return w.felder.filter(function (f) { return !self.wert(f); })[0] || w.felder[0];
  };

  /* Das nächste Feld in einer Richtung – über Lücken hinweg; die Richtung folgt. */
  State.prototype.nachbar = function (feld, dr, dc) {
    this.richtung = dr ? "V" : "H";
    var hoehe = this.lage.gitter.length, breite = hoehe ? this.lage.gitter[0].length : 0;
    for (var r = feld.r + dr, c = feld.c + dc; r >= 0 && c >= 0 && r < hoehe && c < breite; r += dr, c += dc) {
      if (this.feldAn[r + ":" + c]) { return this.feldAn[r + ":" + c]; }
    }
    return null;
  };

  /* Im aktuellen Wort weiter oder zurück. */
  State.prototype.imWort = function (feld, schritt) {
    var w = this.lage.woerter[this.wortAn(feld, this.richtung)];
    return w.felder[w.felder.indexOf(feld) + schritt] || null;
  };

  /* Eine Eingabe: ein Buchstabe, der letzte, wie im Gitter geschrieben. */
  State.prototype.eingeben = function (feld, text) {
    var zeichen = grid.term(text).slice(-1);
    this.setzen(feld, zeichen);
    return zeichen;
  };

  /* Rückschritt: leert das Feld, ist es leer, das davor im Wort. Liefert das Feld davor. */
  State.prototype.zurueck = function (feld) {
    if (this.wert(feld)) { this.setzen(feld, ""); return null; }
    var ziel = this.imWort(feld, -1);
    if (ziel) { this.setzen(ziel, ""); }
    return ziel;
  };

  /* Tipp: der Buchstabe des aktuellen Felds – steht er schon richtig, der nächste falsche im
     Wort. Liefert das Feld. */
  State.prototype.tippBuchstabe = function () {
    var self = this, feld = this.aktuell;
    if (this.wert(feld) === feld.zeichen) {
      feld = this.lage.woerter[this.wortAn(feld, this.richtung)].felder
        .filter(function (f) { return self.wert(f) !== f.zeichen; })[0] || feld;
    }
    this.setzen(feld, feld.zeichen);
    return feld;
  };

  State.prototype.tippWort = function () {
    var self = this;
    this.lage.woerter[this.wortAn(this.aktuell, this.richtung)].felder.forEach(function (f) { self.setzen(f, f.zeichen); });
  };

  State.prototype.aufloesen = function () {
    var self = this;
    this.felder.forEach(function (f) { self.setzen(f, f.zeichen); });
    this.aufgeloest = true;
  };

  State.prototype.leeren = function () {
    this.werte = this.felder.map(function () { return ""; });
    this.aufgeloest = false;
  };

  /* Je Wort, ob es stimmt oder vollständig, aber falsch ist – ein halbes Wort ist noch kein
     Fehler; dazu, ob alle stimmen. */
  State.prototype.auswertung = function () {
    var self = this, alle = true;
    var woerter = this.lage.woerter.map(function (w) {
      var richtig = w.felder.every(function (f) { return self.wert(f) === f.zeichen; });
      var falsch = !richtig && w.felder.every(function (f) { return self.wert(f) !== ""; });
      if (!richtig) { alle = false; }
      return { richtig: richtig, falsch: falsch };
    });
    return { woerter: woerter, alle: alle };
  };

  State.prototype.sichern = function () {
    this.storage.set(this.key, { h: this.pruefsumme, a: this.aufgeloest, e: this.werte.slice() });
  };

  State.prototype.vergessen = function () { this.storage.remove(this.key); };

  /* Ein gespeicherter Stand, wenn er zu diesem Rätsel passt; liefert, ob es einen gab. */
  State.prototype.laden = function () {
    var s = this.storage.get(this.key);
    if (!s || s.h !== this.pruefsumme || !Array.isArray(s.e) || s.e.length !== this.felder.length) { return false; }
    this.werte = s.e.map(function (e) { return grid.term(e || "").slice(-1); });
    this.aufgeloest = !!s.a;
    return true;
  };

  window.skr.ext.register("didaktikon", function () {
    return { crosswordState: function (optionen) { return new State(optionen); } };
  });
})();
