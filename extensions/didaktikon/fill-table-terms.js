/* =============================================================================
   Tabelle zum Ausfüllen: Begriffe zuordnen – `skr.ext.didaktikon.fillTableTerms(optionen)`
   -----------------------------------------------------------------------------
   Die Schlagwörter über der Tabelle, je Spalte mit `terms` eine Gruppe, und die Felder dieser
   Spalten (#580). Ein Begriff wird gezogen – oder angeklickt (Enter, Leertaste) und dann in ein
   Feld geklickt; Escape bricht ab. Nur für fill-table.js und seine Teile.

     optionen.root        das Element der Tabelle
     optionen.state       der Zustand (`fillTableState`)
     optionen.announce    meldet einen Text an Screenreader
     optionen.show        zeigt geänderte Zellen `[[z, s], …]` und danach die Begriffe

     bar()                die Leiste der Schlagwörter – null ohne Spalte mit Begriffen
     slot(z, s, spalte)   das Feld einer Zelle `{el, zeigen(wert), platz: true}`
     show()               vergebene abgeblendet, der gewählte gedrückt, Ziele markiert
     drop()               vergisst die Wahl, etwa vor dem Leeren
     escape(ereignis)     Escape hebt die Wahl auf
   ============================================================================= */
(function () {
  "use strict";

  var ctx = null;
  var dom = window.skr.ext.didaktikon.dom;
  var element = dom.element;
  function T(schluessel, werte) { return ctx.text(schluessel, werte); }

  var KLASSE = "skr-didaktikon-fill-table";

  /* Ein Begriff unterwegs per Ziehen: Tabelle, Spalte, Begriff und die Zeile, aus der er kommt
     (null für ein Schlagwort). Er reist unter einem eigenen Datentyp, nicht als `text/plain` –
     sonst nähme jedes Textfeld der Seite ihn an. Gilt für alle Tabellen der Seite. */
  var DATENTYP = "application/x-skr-didaktikon-term";
  var gezogen = null;

  function Terms(optionen) {
    this.wurzel = optionen.root;
    this.state = optionen.state;
    this.melden = optionen.announce;
    this.anzeigen = optionen.show;
    this.schlagwoerter = {};
    this.plaetze = [];
    this.gewaehlt = null;
  }

  /* --- Wählen und Ziehen -------------------------------------------------------------- */

  Terms.prototype.passt = function (ereignis, s) {
    var typen = ereignis.dataTransfer && ereignis.dataTransfer.types;
    return !!gezogen && gezogen.wurzel === this.wurzel && gezogen.s === s && !!typen && Array.prototype.indexOf.call(typen, DATENTYP) >= 0;
  };

  Terms.prototype.ziehen = function (ereignis, s, begriff, von) {
    if (!ereignis.dataTransfer) { return; }
    ereignis.dataTransfer.setData(DATENTYP, begriff);
    ereignis.dataTransfer.effectAllowed = "move";
    gezogen = { wurzel: this.wurzel, s: s, begriff: begriff, von: von };
    this.gewaehlt = null;
    this.show();
  };

  Terms.prototype.ziehenEnde = function () {
    gezogen = null;
    this.wurzel.querySelectorAll("." + KLASSE + "__slot--over").forEach(function (f) { f.classList.remove(KLASSE + "__slot--over"); });
  };

  /* Nimmt den gezogenen Begriff an, wenn er in diese Spalte passt; liefert ihn oder null. */
  Terms.prototype.annehmen = function (ereignis, s) {
    if (!this.passt(ereignis, s)) { return null; }
    ereignis.preventDefault();
    var g = gezogen;
    this.ziehenEnde();
    return g;
  };

  Terms.prototype.platzieren = function (z, s, begriff, von) {
    this.anzeigen(this.state.place(z, s, begriff, von));
    this.melden(T("fillTableTermPlaced", { term: begriff, row: this.state.labels[z] }));
  };

  Terms.prototype.entfernen = function (z, s, begriff) {
    var geaendert = this.state.set(z, s, "");
    this.state.save();
    this.anzeigen(geaendert);
    this.melden(T("fillTableTermRemoved", { term: begriff }));
  };

  Terms.prototype.waehlen = function (s, begriff, von) {
    var g = this.gewaehlt;
    if (g && g.s === s && g.begriff === begriff && g.von === von) {
      this.abbrechen();
      return;
    }
    this.gewaehlt = { s: s, begriff: begriff, von: von };
    this.show();
    this.melden(T("fillTableTermPicked", { term: begriff, column: this.state.columns[s].title }));
  };

  Terms.prototype.abbrechen = function () {
    if (!this.gewaehlt) { return; }
    this.gewaehlt = null;
    this.show();
    this.melden(T("fillTableTermCancelled"));
  };

  Terms.prototype.drop = function () { this.gewaehlt = null; };

  Terms.prototype.escape = function (ereignis) {
    if (ereignis.key !== "Escape" || !this.gewaehlt) { return; }
    ereignis.preventDefault();
    this.abbrechen();
  };

  /* Vergebene Begriffe abgeblendet, der gewählte gedrückt, die Felder seiner Spalte als Ziel. */
  Terms.prototype.show = function () {
    var self = this, g = this.gewaehlt;
    Object.keys(this.schlagwoerter).forEach(function (s) {
      var vergeben = self.state.labels.map(function (_, z) { return self.state.value(z, s); });
      self.schlagwoerter[s].forEach(function (k) {
        var benutzt = vergeben.indexOf(k.begriff) >= 0;
        var gedrueckt = !!g && String(g.s) === s && g.von === null && g.begriff === k.begriff;
        k.knopf.classList.toggle(KLASSE + "__term--used", benutzt);
        k.knopf.setAttribute("aria-label", benutzt ? T("fillTableTermUsed", { term: k.begriff }) : k.begriff);
        k.knopf.setAttribute("aria-pressed", gedrueckt ? "true" : "false");
      });
    });
    this.plaetze.forEach(function (reihe, z) {
      reihe.forEach(function (knopf, s) {
        if (!knopf) { return; }
        knopf.classList.toggle(KLASSE + "__slot--target", !!g && g.s === s);
        knopf.classList.toggle(KLASSE + "__slot--picked", !!g && g.s === s && g.von === z);
      });
    });
  };

  /* --- Schlagwörter ------------------------------------------------------------------- */

  Terms.prototype.bar = function () {
    var self = this, leiste = element("div", KLASSE + "__terms-bar");
    this.state.columns.forEach(function (sp, s) {
      if (sp.type === "terms") { leiste.appendChild(self.gruppe(sp, s)); }
    });
    return leiste.children.length ? leiste : null;
  };

  Terms.prototype.gruppe = function (sp, s) {
    var self = this, gruppe = element("div", KLASSE + "__terms");
    gruppe.setAttribute("role", "group");
    gruppe.setAttribute("aria-label", T("fillTableTerms", { column: sp.title }));
    var titel = element("span", KLASSE + "__terms-title", sp.title);
    titel.setAttribute("aria-hidden", "true");
    gruppe.appendChild(titel);
    this.schlagwoerter[s] = sp.terms.map(function (begriff) {
      var knopf = dom.button(KLASSE + "__term", begriff);
      knopf.setAttribute("draggable", "true");
      knopf.addEventListener("click", function () { self.waehlen(s, begriff, null); });
      knopf.addEventListener("dragstart", function (ereignis) { self.ziehen(ereignis, s, begriff, null); });
      knopf.addEventListener("dragend", function () { self.ziehenEnde(); });
      gruppe.appendChild(knopf);
      return { begriff: begriff, knopf: knopf };
    });
    /* Zurück auf die Schlagwörter gezogen, verlässt ein Begriff seine Zeile. */
    gruppe.addEventListener("dragover", function (ereignis) {
      if (!self.passt(ereignis, s) || gezogen.von === null) { return; }
      ereignis.preventDefault();
      ereignis.dataTransfer.dropEffect = "move";
    });
    gruppe.addEventListener("drop", function (ereignis) {
      if (!self.passt(ereignis, s) || gezogen.von === null) { return; }
      var g = self.annehmen(ereignis, s);
      self.entfernen(g.von, s, g.begriff);
    });
    return gruppe;
  };

  /* --- Felder ------------------------------------------------------------------------- */

  /* Ein Feld für Begriffe: schreibgeschützt, eine Schaltfläche statt eines Textfelds. Ein
     Klick setzt den gewählten Begriff ein oder nimmt den eingesetzten auf; Entf bzw.
     Rücktaste entfernt ihn. */
  Terms.prototype.slot = function (z, s, sp) {
    var self = this, knopf = dom.button(KLASSE + "__slot");
    var beschriftung = T("fillTableCell", { row: this.state.labels[z], column: sp.title });
    (this.plaetze[z] = this.plaetze[z] || [])[s] = knopf;

    function zeigen(neu) {
      knopf.textContent = neu;
      knopf.setAttribute("aria-label", beschriftung + ": " + (neu || T("fillTableEmpty")));
      knopf.setAttribute("draggable", neu ? "true" : "false");
      knopf.classList.toggle(KLASSE + "__slot--filled", !!neu);
    }

    knopf.addEventListener("click", function () { self.klick(z, s, sp); });
    knopf.addEventListener("keydown", function (ereignis) { self.taste(ereignis, z, s); });
    this.ziehbar(knopf, z, s);
    return { el: knopf, zeigen: zeigen, platz: true };
  };

  Terms.prototype.klick = function (z, s, sp) {
    var g = this.gewaehlt, eigen = this.state.value(z, s);
    if (g && g.s === s) {
      this.gewaehlt = null;
      if (g.von === z) { this.show(); this.melden(T("fillTableTermCancelled")); return; }
      this.platzieren(z, s, g.begriff, g.von);
      return;
    }
    if (eigen) { this.waehlen(s, eigen, z); return; }
    this.melden(T("fillTableTermHint", { column: sp.title }));
  };

  Terms.prototype.taste = function (ereignis, z, s) {
    if (ereignis.key !== "Delete" && ereignis.key !== "Backspace") { return; }
    ereignis.preventDefault();
    var alt = this.state.value(z, s), g = this.gewaehlt;
    if (!alt) { return; }
    if (g && g.s === s && g.von === z) { this.gewaehlt = null; }
    this.entfernen(z, s, alt);
  };

  Terms.prototype.ziehbar = function (knopf, z, s) {
    var self = this;
    knopf.addEventListener("dragstart", function (ereignis) {
      var eigen = self.state.value(z, s);
      if (!eigen) { ereignis.preventDefault(); return; }
      self.ziehen(ereignis, s, eigen, z);
    });
    knopf.addEventListener("dragend", function () { self.ziehenEnde(); });
    knopf.addEventListener("dragover", function (ereignis) {
      if (!self.passt(ereignis, s)) { return; }
      ereignis.preventDefault();
      ereignis.dataTransfer.dropEffect = "move";
      knopf.classList.add(KLASSE + "__slot--over");
    });
    knopf.addEventListener("dragleave", function () { knopf.classList.remove(KLASSE + "__slot--over"); });
    knopf.addEventListener("drop", function (ereignis) {
      var g = self.annehmen(ereignis, s);
      if (g) { self.platzieren(z, s, g.begriff, g.von); }
    });
  };

  window.skr.ext.register("didaktikon", function (c) {
    ctx = c;
    return { fillTableTerms: function (optionen) { return new Terms(optionen); } };
  });
})();
