/* =============================================================================
   Skriptorium – Bausteine, die auf- und zugehen, im Zustand der Adresse
   -----------------------------------------------------------------------------
   Ein Teil des Seitenskripts (core.js), nach state-address.js und vor state.js: führt die
   Bausteine, die sich mit `skr.state.openable` anmelden, und ihren gemeinsamen Schlüssel `open`
   (`core.stateOpen`). Anmeldung und Herstellen steuert state.js.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;

  var encode = core.stateAddress.encode;
  var disclosures = [];    /* {id, exclusive, isOpen, set} */

  /* DER AUSGANGSZUSTAND IST DAS MARKUP, nicht der gerade sichtbare Stand. Beides
     fällt auseinander, sobald eine Anmeldung nachträgt: `read()` lieferte dann
     den bereits hergestellten Zustand, und der Vergleich „weicht ab?" ginge
     künftig gegen die Adresse statt gegen das Dokument. */
  function openDefault() {
    var ids = [];
    disclosures.forEach(function (o) {
      if (!o.defaultOpen || o.exclusive) { return; }
      ids.push(o.id);
    });
    return ids.join(",");
  }

  var openPart = {
    key: "open",
    read: function () {
      var ids = [];
      disclosures.forEach(function (o) {
        if (!o.isOpen()) { return; }
        /* EXKLUSIVES steht nur drin, wenn es abweicht: Ein Reiterstreifen hat
           IMMER einen offenen Reiter - stünde er stets in der Adresse, trüge
           jede Seite mit Reitern von Anfang an einen Zustand mit sich. */
        if (o.exclusive && o.defaultOpen) { return; }
        ids.push(o.id);
      });
      return ids.join(",");
    },
    apply: function (value) {
      var wanted = value ? value.split(",") : [];
      disclosures.forEach(function (o) {
        var expected = wanted.indexOf(o.id) !== -1;
        /* EXKLUSIV heißt: Genau eines ist offen. "Nicht genannt" bedeutet dort
           deshalb nicht "zu" - sonst stünde ein Reiterstreifen ohne Reiter da.
           Bei allem anderen ist die Liste vollständig: Was fehlt, ist zu. */
        if (o.exclusive && !expected) { return; }
        if (expected !== o.isOpen()) { o.set(expected); }
      });
    }
  };

  /* Einen Baustein aufnehmen. Dieselbe Kennung eines Bausteins des Kerns, der nicht mehr im
     Dokument steht – ein ausgetauschter –, ersetzt die alte Anmeldung an ihrer Stelle; sonst
     wie immer. */
  function add(o) {
    o.defaultOpen = !!o.isOpen();
    var same = disclosures.findIndex(function (d) { return d.id === o.id && d.el && !d.el.isConnected; });
    if (same !== -1) { disclosures[same] = o; } else { disclosures.push(o); }
  }

  /* INTERN, NACH EINEM AUSTAUSCH: Anmeldungen des Kerns, deren Element (`el`) nicht mehr im
     Dokument steht, fallen weg; der Ausgangszustand gilt danach ohne sie. */
  function prune() {
    disclosures = disclosures.filter(function (o) { return !o.el || o.el.isConnected; });
    openPart.standard = encode(openDefault());
  }

  core.stateOpen = {
    part: openPart, add: add, openDefault: openDefault, prune: prune,
    all: function () { return disclosures; }
  };
})();
