/* =============================================================================
   Auswahl aus dem Pool: der Zustand – `skr.ext.didaktikon.poolSelection`
   -----------------------------------------------------------------------------
   Welche Themen im Baustein angehakt sind (#622), OHNE DOM. Nur für pool-choice.js, das die
   Auswahl zeigt; Wissens-Check und Kreuzworträtsel erreichen beide über `pool.choice`
   (payload.js).

     poolSelection.create(daten, schluessel, speicher, erledigt)   ein Zustand, siehe unten
     poolSelection.clean(daten, kennungen)  eine Auswahl `{ subjects }`, beschränkt auf die Themen
                                            der Gruppen, in ihrer Reihenfolge

   DIE WAHL BLEIBT IM BROWSER, je Baustein, in `speicher` (`skr.storage` des Skriptoriums) –
   unter `schluessel` (`skr-didaktikon:«art»-selection:«pfad»:«id»`), als `{ m }`. Unbekannte
   Kennungen fallen beim Lesen weg; nennt der Eintrag nur noch unbekannte, gilt wieder die
   Vorauswahl. Entspricht die Wahl der Vorauswahl, gibt es keinen Eintrag – so kommt eine
   geänderte Vorauswahl der Autorin an.

   NUR ERLEDIGTE THEMEN (#643): `erledigt(kennung)` sagt, ob ein Thema als erledigt gespeichert
   ist (pool-choice.js fragt done.js nach seiner Themenseite). Ist mindestens eines der Gruppen
   erledigt, lassen sich nur erledigte anhaken (`limited`), und die Vorauswahl ist die der Autorin,
   beschränkt auf erledigte – bleibt davon nichts, sind es alle erledigten. Ist keines erledigt
   oder fehlt `erledigt`, gilt alles wie zuvor: Wer „erledigt“ nicht nutzt, zieht weiter aus der
   Vorauswahl der Autorin.

   ÄNDERT SICH DER STAND (#748), stellt `update()` neu fest, was sich anhaken lässt, und mit
   `limited` die Vorauswahl. Die Wahl bleibt, wie sie ist: Ein laufender Durchgang geht nicht
   verloren, weil anderswo etwas erledigt wurde. Die nächste Änderung beschränkt sie.

   DER ZUSTAND: `preset` (die Vorauswahl) und `current` (die Wahl), je `{ subjects }`, dazu
   `limited`. Geändert wird er nur über `set(wahl)`, das die Wahl auch merkt; dazu
   `has(kennung)`, `open(kennung)` (lässt es sich anhaken?), `isPreset()`, `clean(kennungen)` und
   `update()`.

   ZWEIMAL GELADEN, EINMAL ANGEMELDET – wie payload.js.
   ============================================================================= */
(function () {
  "use strict";
  var ext = window.skr && window.skr.ext;
  if (!ext || (ext.didaktikon && "poolSelection" in ext.didaktikon)) { return; }

  function liste(v) { return Array.isArray(v) ? v : []; }

  /* Was sich anhaken lässt: jedes Thema einer Gruppe, in der Reihenfolge der Gruppen. Eine
     Kategorie gruppiert nur, sie hat keine eigenen Einträge. */
  function waehlbar(daten) {
    var w = [];
    liste(daten.groups).forEach(function (g) {
      liste(g && g.subjects).forEach(function (m) { if (m && m.id !== undefined) { w.push(String(m.id)); } });
    });
    return w;
  }

  function clean(daten, kennungen) {
    var m = liste(kennungen).map(String);
    return { subjects: waehlbar(daten).filter(function (id) { return m.indexOf(id) >= 0; }) };
  }

  function gleich(a, b) { return a.subjects.join("\n") === b.subjects.join("\n"); }

  function Selection(daten, schluessel, speicher, erledigt) {
    this.daten = daten;
    this.key = schluessel;
    this.storage = speicher;
    this.erledigt = erledigt;
    this.update();
    this.current = this.preset;
    var gespeichert = speicher.get(schluessel);
    if (gespeichert && typeof gespeichert === "object" && Array.isArray(gespeichert.m)) {
      var gelesen = this.clean(gespeichert.m);
      if (gelesen.subjects.length || !gespeichert.m.length) { this.current = gelesen; }
    }
  }

  /* Was sich anhaken lässt und die Vorauswahl – nach dem Stand „erledigt“. */
  Selection.prototype.update = function () {
    var erledigt = this.erledigt;
    var alle = waehlbar(this.daten);
    var fertig = typeof erledigt === "function" ? alle.filter(function (id) { return erledigt(id) === true; }) : [];
    this.limited = fertig.length > 0;
    this.offen = this.limited ? fertig : alle;
    this.preset = this.clean(this.daten.selected && this.daten.selected.subjects);
    if (this.limited && !this.preset.subjects.length) { this.preset = { subjects: fertig.slice() }; }
  };

  /* Wie `clean`, nur auf das beschränkt, was sich anhaken lässt. */
  Selection.prototype.clean = function (kennungen) {
    var offen = this.offen;
    return { subjects: clean(this.daten, kennungen).subjects.filter(function (id) { return offen.indexOf(id) >= 0; }) };
  };
  Selection.prototype.open = function (id) { return this.offen.indexOf(id) >= 0; };
  Selection.prototype.has = function (id) { return this.current.subjects.indexOf(id) >= 0; };
  Selection.prototype.isPreset = function () { return gleich(this.current, this.preset); };

  Selection.prototype.set = function (wahl) {
    this.current = wahl;
    if (this.isPreset()) { this.storage.remove(this.key); }
    else { this.storage.set(this.key, { m: wahl.subjects }); }
  };

  function create(daten, schluessel, speicher, erledigt) { return new Selection(daten, schluessel, speicher, erledigt); }

  ext.register("didaktikon", function () {
    return { poolSelection: Object.freeze({ create: create, clean: clean }) };
  });
})();
