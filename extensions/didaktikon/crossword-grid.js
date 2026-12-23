/* =============================================================================
   Kreuzworträtsel: das Gitter – `skr.ext.didaktikon.crosswordGrid`
   -----------------------------------------------------------------------------
   Was Baustein und Layout `crossword-puzzle` gemeinsam brauchen: Begriffe ins Gitter legen,
   die Felder mit ihren Wörtern, das Lösungswort darin und die Güte einer Lage. OHNE DOM – ein
   Eintrag ist `{ wort, … }`, was er sonst trägt, reicht das Gitter nur durch.

     crosswordGrid.term(text)           ein Begriff im Gitter: Großbuchstaben, ohne Leer- und
                                        Satzzeichen; `ß` wird zu `SS`
     crosswordGrid.checksum(text)       eine kurze Prüfsumme – für gespeicherte Stände
     crosswordGrid.lay(eintraege)       das Gitter `{ gitter, woerter }`, deterministisch
     crosswordGrid.fields(lage)         die Felder in Lesereihenfolge, je mit ihren Wörtern
     crosswordGrid.solution(loesung, felder, anzahlWoerter)
                                        die Felder des Lösungsworts, sonst `[]`
     crosswordGrid.score(woerter)       wie schlecht sich Wörter legen lassen; 0 ist am besten

   DAS GITTER ENTSTEHT DETERMINISTISCH: Begriffe nach Länge (bei gleicher Länge in der
   Reihenfolge des Autors), jeder an der ersten passenden Kreuzung – kein Zufall. Alle sehen
   dasselbe Rätsel, und gedruckt ist es dasselbe. Nummern stehen in Lesereihenfolge, wie in
   jedem gedruckten Rätsel. Das Verfahren stammt aus den Vorlagen in k8s-materials und
   cloud-native-entwicklung/docs.

   Eine Lage: `gitter[r][c]` ist `null` oder `{ zeichen, richtungen }`, ein Wort
   `{ eintrag, r, c, richtung: "H" | "V", nummer }`. Ein Feld aus `fields`:
   `{ index, r, c, zeichen, woerter: [{ wort, stelle }] }` – `wort` ist die Stelle in
   `lage.woerter`, `stelle` zählt ab 1; jedes Wort bekommt dazu `felder`.

   ZWEIMAL GELADEN, EINMAL ANGEMELDET – wie dom.js.
   ============================================================================= */
(function () {
  "use strict";
  var ext = window.skr && window.skr.ext;
  if (!ext || (ext.didaktikon && "crosswordGrid" in ext.didaktikon)) { return; }

  function term(text) {
    return String(text).toLocaleUpperCase("de-DE").replace(/[^\p{L}\p{N}]/gu, "");
  }

  function checksum(text) {
    var h = 5381;
    for (var i = 0; i < text.length; i++) { h = ((h << 5) + h + text.charCodeAt(i)) | 0; }
    return (h >>> 0).toString(36);
  }

  /* Das Feld an Stelle `i` eines Worts, das bei `r`, `c` in `richtung` beginnt. */
  function an(r, c, richtung, i) {
    return richtung === "V" ? [r + i, c] : [r, c + i];
  }

  /* --- Ein Gitter beim Legen: quadratisch, groß genug, mit Rand -------------------------- */
  function Gitter(eintraege) {
    this.groesse = Math.min(160, Math.max(30, eintraege.reduce(function (s, e) { return s + e.wort.length; }, 0) * 2));
    this.zeilen = [];
    for (var z = 0; z < this.groesse; z++) { this.zeilen.push(new Array(this.groesse).fill(null)); }
    this.woerter = [];
  }

  /* Ob ein Wort hier liegen kann: im Rand, Kreuzungen nur mit gleichem Buchstaben und quer,
     kein Nachbar längs daneben, kein Feld direkt davor oder dahinter. */
  Gitter.prototype.passt = function (text, r, c, richtung) {
    if (r < 1 || c < 1) { return false; }
    if ((richtung === "V" ? r : c) + text.length >= this.groesse - 1) { return false; }
    for (var i = 0; i < text.length; i++) {
      var p = an(r, c, richtung, i), feld = this.zeilen[p[0]][p[1]];
      if (feld ? (feld.zeichen !== text[i] || feld.richtungen.indexOf(richtung) >= 0) : !this.frei(p[0], p[1], richtung, i, text.length)) {
        return false;
      }
    }
    return true;
  };

  /* Ein leeres Feld an Stelle `i` eines Worts: frei zu beiden Seiten, am Anfang davor, am Ende
     dahinter. */
  Gitter.prototype.frei = function (rr, cc, richtung, i, laenge) {
    var z = this.zeilen, v = richtung === "V";
    if (v ? (z[rr][cc - 1] || z[rr][cc + 1]) : (z[rr - 1][cc] || z[rr + 1][cc])) { return false; }
    if (i === 0 && (v ? z[rr - 1][cc] : z[rr][cc - 1])) { return false; }
    if (i === laenge - 1 && (v ? z[rr + 1][cc] : z[rr][cc + 1])) { return false; }
    return true;
  };

  Gitter.prototype.setzen = function (eintrag, r, c, richtung) {
    for (var i = 0; i < eintrag.wort.length; i++) {
      var p = an(r, c, richtung, i);
      if (!this.zeilen[p[0]][p[1]]) { this.zeilen[p[0]][p[1]] = { zeichen: eintrag.wort[i], richtungen: [] }; }
      this.zeilen[p[0]][p[1]].richtungen.push(richtung);
    }
    this.woerter.push({ eintrag: eintrag, r: r, c: c, richtung: richtung });
  };

  /* Die erste Kreuzung mit einem gelegten Wort, quer zu ihm – oder `null`. */
  Gitter.prototype.kreuzung = function (text) {
    for (var w = 0; w < this.woerter.length; w++) {
      var da = this.woerter[w], quer = da.richtung === "H" ? "V" : "H";
      for (var j = 0; j < da.eintrag.wort.length; j++) {
        for (var k = 0; k < text.length; k++) {
          if (da.eintrag.wort[j] !== text[k]) { continue; }
          var r = quer === "V" ? da.r - k : da.r + j, c = quer === "V" ? da.c + j : da.c - k;
          if (this.passt(text, r, c, quer)) { return { r: r, c: c, richtung: quer }; }
        }
      }
    }
    return null;
  };

  /* Was nirgends kreuzt, steht für sich – waagrecht, mit Abstand. */
  Gitter.prototype.fuerSich = function (eintrag) {
    for (var r = 2; r < this.groesse - 2; r += 2) {
      for (var c = 2; c < this.groesse - 2; c += 2) {
        if (this.passt(eintrag.wort, r, c, "H")) { this.setzen(eintrag, r, c, "H"); return true; }
      }
    }
    return false;
  };

  /* Auf das Nötige zuschneiden; die Wörter rücken mit. */
  Gitter.prototype.zuschneiden = function () {
    var g = this.groesse, minR = g, maxR = 0, minC = g, maxC = 0;
    this.zeilen.forEach(function (zeile, r) {
      zeile.forEach(function (feld, c) {
        if (feld) { minR = Math.min(minR, r); maxR = Math.max(maxR, r); minC = Math.min(minC, c); maxC = Math.max(maxC, c); }
      });
    });
    var zugeschnitten = [];
    for (var zr = minR; zr <= maxR; zr++) { zugeschnitten.push(this.zeilen[zr].slice(minC, maxC + 1)); }
    this.woerter.forEach(function (w) { w.r -= minR; w.c -= minC; });
    return zugeschnitten;
  };

  /* NUMMERN IN LESEREIHENFOLGE: je Anfangsfeld eine Nummer, ein Feld, an dem ein waagrechtes und
     ein senkrechtes Wort beginnen, trägt beide unter einer. */
  function nummerieren(woerter) {
    var anfaenge = {};
    woerter.forEach(function (w) { anfaenge[w.r + ":" + w.c] = { r: w.r, c: w.c }; });
    Object.keys(anfaenge).map(function (k) { return anfaenge[k]; })
      .sort(function (a, b) { return (a.r - b.r) || (a.c - b.c); })
      .forEach(function (a, i) { a.nummer = i + 1; });
    woerter.forEach(function (w) { w.nummer = anfaenge[w.r + ":" + w.c].nummer; });
  }

  function lay(eintraege) {
    var sortiert = eintraege.map(function (e, i) { return { e: e, i: i }; })
      .sort(function (a, b) { return (b.e.wort.length - a.e.wort.length) || (a.i - b.i); })
      .map(function (x) { return x.e; });
    if (!sortiert.length) { return { gitter: [], woerter: [] }; }
    var g = new Gitter(eintraege);
    g.setzen(sortiert[0], Math.floor(g.groesse / 3), Math.floor(g.groesse / 3), "H");
    var gelegt = [sortiert[0]];
    for (var runde = 0; runde < 10 && gelegt.length < sortiert.length; runde++) {
      sortiert.forEach(function (eintrag) {
        if (gelegt.indexOf(eintrag) >= 0) { return; }
        var ort = g.kreuzung(eintrag.wort);
        if (ort) { g.setzen(eintrag, ort.r, ort.c, ort.richtung); gelegt.push(eintrag); }
      });
    }
    sortiert.forEach(function (eintrag) {
      if (gelegt.indexOf(eintrag) < 0 && g.fuerSich(eintrag)) { gelegt.push(eintrag); }
    });
    var gitter = g.zuschneiden();
    nummerieren(g.woerter);
    return { gitter: gitter, woerter: g.woerter };
  }

  /* --- Die Felder in Lesereihenfolge, je mit ihren Wörtern ------------------------------- */
  function fields(lage) {
    var felder = [], feldAn = {};
    lage.gitter.forEach(function (zeile, r) {
      zeile.forEach(function (f, c) {
        if (!f) { return; }
        var feld = { index: felder.length, r: r, c: c, zeichen: f.zeichen, woerter: [] };
        feldAn[r + ":" + c] = feld;
        felder.push(feld);
      });
    });
    lage.woerter.forEach(function (w, wi) {
      w.felder = [];
      for (var i = 0; i < w.eintrag.wort.length; i++) {
        var p = an(w.r, w.c, w.richtung, i), f = feldAn[p[0] + ":" + p[1]];
        w.felder.push(f);
        f.woerter.push({ wort: wi, stelle: i + 1 });
      }
    });
    return felder;
  }

  /* Das Lösungswort legen: je Buchstabe ein Feld mit diesem Buchstaben, verteilt über
     möglichst viele Wörter – hingen alle in einem, verriete dessen Lösung schon das
     Lösungswort. Gesucht wird die Belegung, deren meistbelegtes Wort am wenigsten Felder
     trägt, danach die gleichmäßigste; ein Kreuzungsfeld zählt für beide Wörter. Die Suche
     ist deterministisch (Lesereihenfolge bei Gleichstand) und begrenzt; reicht die Grenze
     nicht, gilt die beste bis dahin gefundene Belegung. Fehlt ein Buchstabe im Gitter,
     gibt es kein Lösungswort (leere Liste). */
  function solution(loesung, felder, anzahlWoerter) {
    if (!loesung) { return []; }
    var kandidaten = [];
    for (var i = 0; i < loesung.length; i++) {
      kandidaten.push(felder.filter(function (f) { return f.zeichen === loesung[i]; }));
      if (!kandidaten[i].length) { return []; }
    }
    var suche = new Suche(kandidaten, anzahlWoerter);
    suche.suchen(0);
    return suche.best ? suche.best.felder : [];
  }

  /* Die Suche nach der Belegung – der Buchstabe mit den wenigsten Feldern zuerst. */
  function Suche(kandidaten, anzahlWoerter) {
    this.kandidaten = kandidaten;
    this.folge = kandidaten.map(function (k, j) { return j; })
      .sort(function (a, b) { return kandidaten[a].length - kandidaten[b].length || a - b; });
    this.belegt = [];
    this.zahl = [];
    for (var w = 0; w < anzahlWoerter; w++) { this.zahl.push(0); }
    this.best = null;
    this.schritte = 0;
  }

  /* `[meistbelegtes Wort, Summe der Quadrate]` – kleiner ist besser. */
  Suche.prototype.wert = function () {
    var max = 0, quadrate = 0;
    this.zahl.forEach(function (z) { if (z > max) { max = z; } quadrate += z * z; });
    return [max, quadrate];
  };

  function schlechter(a, b) { return a[0] > b[0] || (a[0] === b[0] && a[1] >= b[1]); }

  Suche.prototype.suchen = function (k) {
    if (++this.schritte > 5000) { return; }
    var jetzt = this.wert();
    if (this.best && schlechter(jetzt, this.best.wert)) { return; }
    if (k === this.folge.length) { this.best = { wert: jetzt, felder: this.belegt.slice() }; return; }
    var self = this, stelle = this.folge[k], zahl = this.zahl;
    var frei = this.kandidaten[stelle].filter(function (f) { return self.belegt.indexOf(f) < 0; });
    frei.sort(function (a, b) {
      var ka = 0, kb = 0;
      a.woerter.forEach(function (fw) { ka += zahl[fw.wort]; });
      b.woerter.forEach(function (fw) { kb += zahl[fw.wort]; });
      return ka - kb || a.woerter.length - b.woerter.length;
    });
    frei.forEach(function (f) {
      self.belegt[stelle] = f;
      f.woerter.forEach(function (fw) { zahl[fw.wort]++; });
      self.suchen(k + 1);
      f.woerter.forEach(function (fw) { zahl[fw.wort]--; });
      self.belegt[stelle] = undefined;
    });
  };

  /* Wie viele Wörter für sich stehen (mit keinem anderen gekreuzt) – und wie viele fehlen,
     hundertfach gewichtet: Fehlen wiegt schwerer. */
  function score(woerter) {
    var lage = lay(woerter.map(function (w) { return { wort: w }; }));
    var allein = lage.woerter.filter(function (w) {
      for (var i = 0; i < w.eintrag.wort.length; i++) {
        var p = an(w.r, w.c, w.richtung, i), f = lage.gitter[p[0]][p[1]];
        if (f && f.richtungen.length > 1) { return false; }
      }
      return true;
    }).length;
    return (woerter.length - lage.woerter.length) * 100 + allein;
  }

  ext.register("didaktikon", function () {
    return { crosswordGrid: Object.freeze({ term: term, checksum: checksum, lay: lay, fields: fields, solution: solution, score: score }) };
  });
})();
