/* =============================================================================
   Kreuzworträtsel: die Darstellung – `skr.ext.didaktikon.crosswordView`
   -----------------------------------------------------------------------------
   Baut die Bedienung eines Rätsels – Gitter, Hinweise, Lösungswort, Status, Leiste – und zeigt
   den Zustand (crossword-state.js), nur lesend. Lädt nach dom.js und crossword-grid.js. Nur für
   crossword.js und seine Teile.

     crosswordView.entries(begriffe, klartext)
                       die Einträge `{ wort, hinweis }` der Daten – `hinweis` als Knoten, aus
                       Inline-HTML oder, mit `klartext`, als Text; Begriffe unter zwei
                       Buchstaben fallen weg
     crosswordView.create(wurzel, teile)
                       baut die Bedienung in `wurzel`; `teile`: `lage`, `felder`,
                       `loesungsFelder`, `waehlen(wi)` beim Klick auf einen Hinweis

   Die Darstellung: `eingaben[index]` je Feld, `knoepfe` `{ letter, word, reveal, reset }`,
   `markieren(state)` für aktuelles Feld, Wort und Hinweis, `pruefen(state)` für Buchstaben,
   gelöste und falsche Wörter, Lösungswort und Status.
   ============================================================================= */
(function () {
  "use strict";

  /* DIE TEXTE KOMMEN AUS DER ERWEITERUNG (texts/«sprache».yml) – über `ctx.text` in der
     Sprache der Seite; ein Theme darf sie ändern. */
  var ctx = null;
  var didaktikon = window.skr.ext.didaktikon;
  var dom = didaktikon.dom;
  var grid = didaktikon.crosswordGrid;
  function T(schluessel, werte) { return ctx.text(schluessel, werte); }

  var KLASSE = "skr-didaktikon-crossword";

  /* Ein Element mit Klasse und, wahlweise, Haken `data-skr-didaktikon-crossword-«haken»`. */
  function element(tag, klasse, haken) {
    var e = dom.element(tag, klasse);
    if (haken) { e.setAttribute("data-" + KLASSE + "-" + haken, ""); }
    return e;
  }

  /* --- Die Daten lesen: Begriff (`term`), Hinweis (`clue`, Inline-HTML) ------------------ */
  function entries(begriffe, klartext) {
    return (Array.isArray(begriffe) ? begriffe : []).map(function (b) {
      var text = typeof b.clue === "string" ? b.clue : "";
      return { wort: grid.term(b.term || ""), hinweis: klartext ? [document.createTextNode(text)] : dom.nodes(text) };
    }).filter(function (e) { return e.wort.length >= 2; });
  }

  function View(wurzel, teile) {
    this.wurzel = wurzel;
    this.lage = teile.lage;
    this.felder = teile.felder;
    this.loesungsFelder = teile.loesungsFelder;
    this.eingaben = [];
    this.zellen = [];
    this.hinweisZu = [];
    this.loesungsEingaben = [];
    var bedienung = element("div", KLASSE + "__ui");
    var brett = element("div", KLASSE + "__board");
    brett.appendChild(this.gitter());
    brett.appendChild(this.hinweise(teile.waehlen));
    bedienung.appendChild(brett);
    if (this.loesungsFelder.length) { bedienung.appendChild(this.loesung()); }
    this.status = element("p", KLASSE + "__status", "status");
    this.status.setAttribute("role", "status");
    bedienung.appendChild(this.status);
    bedienung.appendChild(this.leiste());
    wurzel.appendChild(bedienung);
  }

  /* --- Das Gitter: je Feld eine Zelle mit Eingabe, sonst ein Block ------------------------ */
  View.prototype.gitter = function () {
    var self = this, feldAn = {};
    this.felder.forEach(function (f) { feldAn[f.r + ":" + f.c] = f; });
    var rollbar = element("div", KLASSE + "__scroll");
    var gitterEl = element("div", KLASSE + "__grid");
    this.lage.gitter.forEach(function (zeile, r) {
      var zeileEl = element("div", KLASSE + "__row");
      zeile.forEach(function (f, c) { zeileEl.appendChild(self.zelle(feldAn[r + ":" + c])); });
      gitterEl.appendChild(zeileEl);
    });
    rollbar.appendChild(gitterEl);
    return rollbar;
  };

  View.prototype.zelle = function (feld) {
    var zelle = element("div", KLASSE + "__cell");
    if (!feld) { zelle.classList.add(KLASSE + "__cell--block"); return zelle; }
    var nummer = this.lage.woerter.filter(function (w) { return w.r === feld.r && w.c === feld.c; })[0];
    if (nummer) {
      var n = element("span", KLASSE + "__num");
      n.textContent = nummer.nummer;
      n.setAttribute("aria-hidden", "true");
      zelle.appendChild(n);
    }
    var si = this.loesungsFelder.indexOf(feld);
    if (si >= 0) {
      zelle.classList.add(KLASSE + "__cell--solution");
      zelle.setAttribute("data-" + KLASSE + "-solution-index", String(si + 1));
    }
    var eingabe = this.eingabe(feld);
    this.eingaben[feld.index] = eingabe;
    this.zellen[feld.index] = zelle;
    zelle.appendChild(eingabe);
    return zelle;
  };

  /* Die Eingabe eines Felds; vorgelesen wird, in welchen Wörtern es an welcher Stelle steht. */
  View.prototype.eingabe = function (feld) {
    var woerter = this.lage.woerter;
    var eingabe = element("input");
    eingabe.type = "text";
    eingabe.setAttribute("maxlength", "2");
    eingabe.setAttribute("autocomplete", "off");
    eingabe.setAttribute("autocapitalize", "characters");
    eingabe.setAttribute("spellcheck", "false");
    eingabe.tabIndex = -1;
    eingabe.setAttribute("aria-label", feld.woerter.map(function (fw) {
      var w = woerter[fw.wort];
      return T(w.richtung === "H" ? "crosswordCellAcross" : "crosswordCellDown", { number: w.nummer, position: fw.stelle });
    }).join("; "));
    return eingabe;
  };

  /* --- Die Hinweise: waagrecht und senkrecht, je nach Nummer ------------------------------ */
  View.prototype.hinweise = function (waehlen) {
    var self = this;
    var hinweise = element("div", KLASSE + "__clues");
    [["H", T("crosswordAcross"), "across"], ["V", T("crosswordDown"), "down"]].forEach(function (art) {
      var liste = self.lage.woerter.map(function (w, wi) { return { w: w, wi: wi }; })
        .filter(function (x) { return x.w.richtung === art[0]; })
        .sort(function (a, b) { return a.w.nummer - b.w.nummer; });
      if (!liste.length) { return; }
      var gruppe = element("div", KLASSE + "__clue-group");
      var titel = element("p", KLASSE + "__clue-title");
      titel.textContent = art[1];
      var ol = element("ol");
      ol.setAttribute("data-" + KLASSE + "-clues", art[2]);
      liste.forEach(function (x) { ol.appendChild(self.hinweis(x.w, x.wi, waehlen)); });
      gruppe.appendChild(titel);
      gruppe.appendChild(ol);
      hinweise.appendChild(gruppe);
    });
    return hinweise;
  };

  View.prototype.hinweis = function (w, wi, waehlen) {
    var item = element("li", KLASSE + "__clue");
    var knopf = element("button");
    knopf.type = "button";
    var nr = element("span", KLASSE + "__clue-num");
    nr.textContent = w.nummer;
    knopf.appendChild(nr);
    w.eintrag.hinweis.forEach(function (k) { knopf.appendChild(k.cloneNode(true)); });
    knopf.addEventListener("click", function () { waehlen(wi); });
    item.appendChild(knopf);
    this.hinweisZu[wi] = item;
    return item;
  };

  /* --- Das Lösungswort: seine Buchstaben unter dem Gitter, nur zum Lesen ------------------ */
  View.prototype.loesung = function () {
    var self = this;
    var loesungEl = element("div", KLASSE + "__solution");
    var lt = element("p", KLASSE + "__solution-title");
    lt.textContent = T("crosswordSolution");
    var reihe = element("div", KLASSE + "__solution-letters");
    this.loesungsFelder.forEach(function (f, i) {
      var e = element("input");
      e.type = "text"; e.readOnly = true; e.tabIndex = -1;
      e.setAttribute("aria-label", T("crosswordSolutionCell", { position: i + 1 }));
      reihe.appendChild(e);
      self.loesungsEingaben.push(e);
    });
    loesungEl.appendChild(lt);
    loesungEl.appendChild(reihe);
    return loesungEl;
  };

  /* --- Die Leiste: Tipps, Auflösen, Neu beginnen ------------------------------------------ */
  View.prototype.leiste = function () {
    var leiste = element("div", KLASSE + "__actions");
    function knopf(text, haken, wert) {
      var k = element("button", "skr-btn skr-btn--ghost");
      k.type = "button";
      k.textContent = text;
      k.setAttribute("data-" + KLASSE + "-" + haken, wert || "");
      leiste.appendChild(k);
      return k;
    }
    this.knoepfe = {
      letter: knopf(T("crosswordHintLetter"), "hint", "letter"),
      word: knopf(T("crosswordHintWord"), "hint", "word"),
      reveal: knopf(T("crosswordReveal"), "reveal"),
      reset: knopf(T("crosswordRestart"), "reset")
    };
    return leiste;
  };

  /* --- Den Zustand zeigen ----------------------------------------------------------------- */
  View.prototype.markieren = function (state) {
    var self = this, wi = state.wort(), wort = this.lage.woerter[wi];
    this.felder.forEach(function (f) {
      self.eingaben[f.index].tabIndex = f === state.aktuell ? 0 : -1;
      self.zellen[f.index].classList.toggle(KLASSE + "__cell--word", wort.felder.indexOf(f) >= 0);
      self.zellen[f.index].classList.toggle(KLASSE + "__cell--current", f === state.aktuell);
    });
    this.hinweisZu.forEach(function (li, i) {
      li.classList.toggle(KLASSE + "__clue--current", i === wi);
      if (i === wi) { li.setAttribute("aria-current", "true"); } else { li.removeAttribute("aria-current"); }
    });
  };

  View.prototype.pruefen = function (state) {
    var self = this, befund = state.auswertung();
    this.felder.forEach(function (f) {
      var e = self.eingaben[f.index];
      if (e.value !== state.wert(f)) { e.value = state.wert(f); }
      self.zellen[f.index].classList.remove(KLASSE + "__cell--solved", KLASSE + "__cell--wrong");
    });
    this.lage.woerter.forEach(function (w, wi) {
      var b = befund.woerter[wi];
      self.hinweisZu[wi].classList.toggle(KLASSE + "__clue--solved", b.richtig);
      self.hinweisZu[wi].classList.toggle(KLASSE + "__clue--wrong", b.falsch);
      w.felder.forEach(function (f) {
        if (b.richtig) { self.zellen[f.index].classList.add(KLASSE + "__cell--solved"); }
        if (b.falsch) { self.zellen[f.index].classList.add(KLASSE + "__cell--wrong"); }
      });
    });
    this.loesungsFelder.forEach(function (f, i) { self.loesungsEingaben[i].value = state.wert(f); });
    this.status.textContent = befund.alle ? T("crosswordSolved") : "";
    this.wurzel.classList.toggle(KLASSE + "--solved", befund.alle);
  };

  window.skr.ext.register("didaktikon", function (c) {
    ctx = c;
    return { crosswordView: Object.freeze({ entries: entries, create: function (wurzel, teile) { return new View(wurzel, teile); } }) };
  });
})();
