/* =============================================================================
   Kreuzworträtsel: der Editor der Begriffe (#590) – `skr.ext.didaktikon.crosswordEditor`
   -----------------------------------------------------------------------------
   EIN EDITOR, ZWEI ORTE: das Layout `crossword-puzzle` auf der veröffentlichten Seite und der
   Editor des Bausteins in der Vorschau (editors/crossword/browser.js). Beide haben dieselben
   Zeilen aus Begriff und Hinweis mit Entfernen, eine leere Zeile kommt von selbst nach, darunter
   Lösungswort und was nicht ins Rätsel kommt – dieselbe Prüfung, dieselben Texte. Nur die
   Elemente baut der Ort selbst, mit seinem Bausatz (`teile.kit`): die Seite mit den Klassen von
   crossword-puzzle.css, die Vorschau mit `skr.edit.ui` in den Tokens des Bearbeitens.

   Lädt nach crossword-grid.js. Nach außen gibt es ihn über `skr.ext.didaktikon.crossword`
   (crossword.js): `editor(teile)` und `usable(zeilen)`.

     teile.rows      Element für die Zeilen
     teile.solution  Eingabefeld des Lösungsworts
     teile.problems  Element für die Probleme
     teile.kit       { row(zeile, i, an) → Element, problem(text) → Element } – `an.term(wert)`,
                     `an.clue(wert)` bei jeder Eingabe, `an.remove()` entfernt die Zeile
     teile.data      { terms: [{ term, clue, … }], solution } – weitere Schlüssel einer Zeile
                     (etwa ihre Stelle im Quelltext) bleiben an ihr
     teile.key       Schlüssel des Probebaus in `skr.storage`
     teile.onChange  (daten, befund) nach jeder Änderung

   Ergebnis: `{ data(), set(daten), check() }` – `data()` die Zeilen, in denen etwas steht,
   `check()` `{ terms, problems }`: was ins Rätsel kommt und die Probleme in Worten.
   ============================================================================= */
(function () {
  "use strict";

  var ctx = null;
  var grid = window.skr.ext.didaktikon.crosswordGrid;
  function T(schluessel, werte) { return ctx.text(schluessel, werte); }

  var MAX_TEXT = 300;
  function zeichen(v) { return typeof v === "string" ? v.slice(0, MAX_TEXT) : ""; }
  function leer(z) { return !z.term.trim() && !z.clue.trim(); }
  function kopie(z) {
    var k = {};
    Object.keys(z).forEach(function (s) { k[s] = z[s]; });
    k.term = zeichen(z.term);
    k.clue = zeichen(z.clue);
    return k;
  }
  function leeren(element) { while (element.firstChild) { element.removeChild(element.firstChild); } }

  /* Was ins Rätsel kommt und was zu melden ist – dieselben Regeln wie im Bau
     (lib/material.mjs, crosswordRules): mindestens zwei Buchstaben, ein Hinweis, jeder Begriff
     einmal. */
  function usable(zeilen) {
    var gesehen = {}, terms = [], problems = [];
    zeilen.forEach(function (z) {
      var term = zeichen(z.term).trim(), clue = zeichen(z.clue).trim();
      if (!term && !clue) { return; }
      var wort = grid.term(term);
      if (wort.length < 2) { problems.push(T("puzzleShort", { term: term || "…" })); return; }
      if (!clue) { problems.push(T("puzzleNoClue", { term: term })); return; }
      if (gesehen[wort]) { problems.push(T("puzzleDuplicate", { term: term })); return; }
      gesehen[wort] = true;
      terms.push({ term: term, clue: clue });
    });
    return { terms: terms, problems: problems };
  }

  function Editor(teile) {
    this.teile = teile;
    this.zeilen = [];
    teile.solution.addEventListener("input", this.geaendert.bind(this));
    this.setzen(teile.data);
  }

  Editor.prototype.daten = function () {
    return { terms: this.zeilen.filter(function (z) { return !leer(z); }).map(kopie), solution: this.teile.solution.value };
  };

  /* Die Probleme – mit einem Probebau, ob sich das Lösungswort legen lässt. Der Probebau bleibt
     außerhalb der Seite; gebaut wird er mit `crossword.render` (crossword.js). */
  Editor.prototype.pruefen = function () {
    var teile = this.teile, d = this.daten();
    var b = usable(d.terms);
    var problems = b.problems.slice();
    if (b.terms.length >= 2 && d.solution.trim()) {
      var info = window.skr.ext.didaktikon.crossword.render(document.createElement("div"), { terms: b.terms, solution: d.solution }, { key: teile.key, plain: true });
      if (info && info.solution === false) { problems.push(T("puzzleNoSolution")); }
    }
    leeren(teile.problems);
    problems.forEach(function (text) { teile.problems.appendChild(teile.kit.problem(text)); });
    return { terms: b.terms, problems: problems };
  };

  Editor.prototype.geaendert = function () {
    var befund = this.pruefen();
    if (this.teile.onChange) { this.teile.onChange(this.daten(), befund); }
    return befund;
  };

  Editor.prototype.zeile = function (z, i) {
    var self = this;
    return this.teile.kit.row(z, i, {
      term: function (wert) { z.term = wert; self.nachlegen(); self.geaendert(); },
      clue: function (wert) { z.clue = wert; self.nachlegen(); self.geaendert(); },
      remove: function () { self.zeilen.splice(self.zeilen.indexOf(z), 1); self.zeichnen(); self.geaendert(); }
    });
  };

  /* Steht in der letzten Zeile etwas, kommt eine neue leere dazu – einen Knopf dafür gibt es
     nicht. */
  Editor.prototype.nachlegen = function () {
    var letzte = this.zeilen[this.zeilen.length - 1];
    if (letzte && leer(letzte)) { return; }
    var neu = { term: "", clue: "" };
    this.zeilen.push(neu);
    this.teile.rows.appendChild(this.zeile(neu, this.zeilen.length - 1));
  };

  /* Die Zeilen aus den Daten – mindestens zwei, die letzte immer leer zum Weiterschreiben. */
  Editor.prototype.zeichnen = function () {
    var self = this;
    leeren(this.teile.rows);
    while (this.zeilen.length < 2) { this.zeilen.push({ term: "", clue: "" }); }
    this.zeilen.forEach(function (z, i) { self.teile.rows.appendChild(self.zeile(z, i)); });
    this.nachlegen();
  };

  Editor.prototype.setzen = function (d) {
    this.zeilen = (d && Array.isArray(d.terms) ? d.terms : []).filter(function (z) { return z && typeof z === "object"; }).map(kopie);
    this.teile.solution.value = zeichen(d && d.solution);
    this.zeichnen();
    return this.pruefen();
  };

  function editor(teile) {
    var e = new Editor(teile);
    return { data: e.daten.bind(e), set: e.setzen.bind(e), check: e.pruefen.bind(e) };
  }

  window.skr.ext.register("didaktikon", function (c) {
    ctx = c;
    return { crosswordEditor: Object.freeze({ editor: editor, usable: usable }) };
  });
})();
