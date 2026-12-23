/* =============================================================================
   Materialübersicht: der Zustand – `skr.ext.didaktikon.materialsState`
   -----------------------------------------------------------------------------
   Welche Gruppe der Übersicht offen ist und was die Suche findet, OHNE DOM. Nur für
   materials.js.

     materialsState.create(gruppen)   ein Zustand; `gruppen` je `{ columns }`, je Spalte die
                                      Titel ihrer Einträge
     materialsState.normalize(text)   für den Vergleich: klein, Leerraum zusammengefasst

   JE GRUPPE ZWEI WERTE: `wanted` ist, was jemand aufgeklappt hat – das steht in der Adresse;
   `open`, was gerade zu sehen ist – während der Suche auch die Gruppen mit Treffern. Anfangs
   ist alles zu. Geändert wird nur über die Methoden:

     toggle(i)            die Gruppe auf- oder zuklappen; aufgeklappt ist dann auch gewollt
     want(i, offen)       gewollt setzen (aus der Adresse); zu sehen nur ohne Suchbegriff
     reveal(i)            auf und gewollt – die Adresse zeigt auf die Gruppe oder etwas darin
     search(begriff)      suchen; Ergebnis `{ term, hits, groups }`, je Gruppe
                          `{ hidden, open, columns }`, je Spalte `{ hidden, items }` mit je
                          Eintrag `true`, wenn er zu sehen ist
   ============================================================================= */
(function () {
  "use strict";

  function normalize(text) { return String(text).replace(/\s+/g, " ").trim().toLowerCase(); }

  function State(gruppen) {
    this.term = "";
    this.groups = gruppen.map(function (g) {
      return {
        columns: g.columns.map(function (titel) { return titel.map(normalize); }),
        open: false,
        wanted: false
      };
    });
  }

  State.prototype.toggle = function (i) {
    var g = this.groups[i];
    g.open = !g.open;
    g.wanted = g.open;
  };

  State.prototype.want = function (i, offen) {
    var g = this.groups[i];
    g.wanted = offen;
    if (!this.term) { g.open = offen; }
  };

  State.prototype.reveal = function (i) {
    this.groups[i].open = true;
    this.groups[i].wanted = true;
  };

  /* Eine Spalte tritt zurück, wenn sie keinen Treffer hat, eine Gruppe ebenso; Gruppen mit
     Treffern gehen auf. Ohne Begriff ist alles zu sehen, und jede Gruppe steht wieder so da,
     wie sie gewollt ist. */
  State.prototype.search = function (begriff) {
    var term = this.term = normalize(begriff);
    var hits = 0;
    var groups = this.groups.map(function (g) {
      var inGruppe = 0;
      var columns = g.columns.map(function (titel) {
        var items = titel.map(function (t) { return !term || t.indexOf(term) >= 0; });
        var inSpalte = items.filter(Boolean).length;
        inGruppe += inSpalte;
        return { hidden: Boolean(term) && !inSpalte, items: items };
      });
      g.open = term ? inGruppe > 0 : g.wanted;
      hits += inGruppe;
      return { hidden: Boolean(term) && !inGruppe, open: g.open, columns: columns };
    });
    return { term: term, hits: hits, groups: groups };
  };

  function create(gruppen) { return new State(gruppen); }

  window.skr.ext.register("didaktikon", function () {
    return { materialsState: Object.freeze({ create: create, normalize: normalize }) };
  });
})();
