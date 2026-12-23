/* =============================================================================
   Nutzlast und Pool eines Lehrmediums mit Lösung – `skr.ext.didaktikon.payload(wurzel)`,
   `skr.ext.didaktikon.pool`
   -----------------------------------------------------------------------------
   Für Wissens-Check (quiz.js) und Kreuzworträtsel (crossword.js); beide Bausteine
   laden diese Datei vor ihren eigenen Skripten (extension.yml).

   Steht im Rahmen eines Bausteins ein `<script type="text/plain" data-skr-didaktikon-payload>`,
   liefert `payload(wurzel)` daraus die Daten des Bausteins – Base64 (UTF-8) über JSON:
   `{ questions }` beim Wissens-Check, `{ terms, solution }` beim Kreuzworträtsel. Sonst
   `null`, und der Baustein liest seine Daten mit `skr.componentData(wurzel)` – so in der
   Vorschau, die nicht umwandelt. So hält der Bau die Lösung aus dem lesbaren HTML heraus.

   AUS DEM POOL (#622): Zieht ein Baustein aus dem Pool seiner Schulung, tragen Nutzlast und
   `skr.componentData()` den Pool ganz – `count`, `selected` (die Vorauswahl der Autorin),
   `groups` (je Kategorie ihre Themen, zuletzt die Themen ohne Kategorie) und die Einträge, je mit
   ihrem `subject`. Gezogen wird hier im Browser, bei jedem Durchgang neu. `pool` bringt, was beide
   Bausteine dafür brauchen:

     pool.is(daten)                     Daten aus dem Pool? (erkennbar an `count` und `groups`)
     pool.matches(eintrag, wahl)        gehört der Eintrag zur Auswahl { subjects }?
     pool.available(eintraege, wahl, schluessel)
                                        wie viele Einträge die Auswahl hergibt – mit `schluessel`
                                        (Eintrag → Text) zählt jeder Schlüssel einmal
     pool.draw(eintraege, wahl, anzahl, { key, random })
                                        zufällig gezogen: höchstens `anzahl` Stellen der Liste, je
                                        Schlüssel eine, aufsteigend – in der Reihenfolge des Pools
     pool.choice(daten, optionen)       die Auswahl im Baustein: Themen zum Anhaken, gruppiert nach
                                        Kategorie, gemerkt im Browser – gebaut von pool-selection.js
                                        (Zustand) und pool-choice.js (Darstellung, Steuerung), die
                                        nach dieser Datei und dom.js laden

   ZWEIMAL GELADEN, EINMAL ANGEMELDET: Stehen Wissens-Check und Kreuzworträtsel auf
   derselben Seite, lädt das Skriptorium diese Datei für jeden Baustein. Derselbe Teil
   zweimal angemeldet wäre ein Fehler – die zweite Ausführung tut deshalb nichts.
   ============================================================================= */
(function () {
  "use strict";
  var ext = window.skr && window.skr.ext;
  if (!ext || (ext.didaktikon && "payload" in ext.didaktikon)) { return; }

  function base64Text(roh) {
    var bin = window.atob(String(roh).replace(/\s+/g, ""));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) { bytes[i] = bin.charCodeAt(i); }
    return new TextDecoder().decode(bytes);
  }

  function payload(wurzel) {
    var k = wurzel && wurzel.querySelector(":scope > script[data-skr-didaktikon-payload]");
    if (!k) { return null; }
    try { return JSON.parse(base64Text(k.textContent)); } catch (e) { return null; }
  }

  /* --- Der Pool (#622) ------------------------------------------------------ */

  function liste(v) { return Array.isArray(v) ? v : []; }

  function istPool(daten) {
    return !!daten && typeof daten === "object" && !Array.isArray(daten) &&
      Array.isArray(daten.groups) && daten.count !== undefined;
  }

  function trifft(eintrag, wahl) {
    return !!eintrag && eintrag.subject !== undefined && liste(wahl && wahl.subjects).indexOf(String(eintrag.subject)) >= 0;
  }

  /* Zufall aus `crypto`, wo es ihn gibt – sonst `Math.random`. */
  function zufall() {
    var c = window.crypto;
    if (c && c.getRandomValues) { return c.getRandomValues(new Uint32Array(1))[0] / 4294967296; }
    return Math.random();
  }

  /* Die Stellen der Einträge in der Auswahl, je Schlüssel die erste. */
  function kandidaten(eintraege, wahl, schluessel) {
    var gesehen = {}, out = [];
    liste(eintraege).forEach(function (e, i) {
      if (!trifft(e, wahl)) { return; }
      if (schluessel) {
        var k = "§" + schluessel(e);
        if (gesehen[k]) { return; }
        gesehen[k] = true;
      }
      out.push(i);
    });
    return out;
  }

  function verfuegbar(eintraege, wahl, schluessel) { return kandidaten(eintraege, wahl, schluessel).length; }

  /* ZIEHEN: alle Einträge der Auswahl gemischt (Fisher-Yates), dann der Reihe nach, bis die Zahl
     erreicht ist – je Schlüssel einer, damit ein Begriff aus zwei Themen nicht doppelt ins Rätsel
     kommt. Welcher von beiden, entscheidet der Zufall. Gezeigt wird in der Reihenfolge des Pools:
     Kategorien und Themen wie in der Schulung, so bauen die Fragen aufeinander auf wie dort. */
  function ziehen(eintraege, wahl, anzahl, optionen) {
    optionen = optionen || {};
    var r = typeof optionen.random === "function" ? optionen.random : zufall;
    var stellen = kandidaten(eintraege, wahl, null);
    for (var i = stellen.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var t = stellen[i]; stellen[i] = stellen[j]; stellen[j] = t;
    }
    var gesehen = {}, out = [], n = Math.max(0, anzahl | 0);
    for (var s = 0; s < stellen.length && out.length < n; s++) {
      if (optionen.key) {
        var k = "§" + optionen.key(eintraege[stellen[s]]);
        if (gesehen[k]) { continue; }
        gesehen[k] = true;
      }
      out.push(stellen[s]);
    }
    return out.sort(function (a, b) { return a - b; });
  }

  /* Die Auswahl im Baustein bauen pool-selection.js (Zustand) und pool-choice.js (Darstellung
     und Steuerung); beide laden nach dieser Datei, gerufen wird erst, wenn alle da sind. */
  function choice(daten, optionen) { return ext.didaktikon.poolChoice.create(daten, optionen); }

  ext.register("didaktikon", function () {
    return {
      payload: payload,
      pool: Object.freeze({ is: istPool, matches: trifft, available: verfuegbar, draw: ziehen, choice: choice })
    };
  });
})();
