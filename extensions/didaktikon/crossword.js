/* =============================================================================
   Kreuzworträtsel – Komponente `skr-didaktikon-crossword` (#371)
   -----------------------------------------------------------------------------
   Gehört zu `crossword.css`. Das Skriptorium lädt beides auf jeder Seite, deren
   Inhalt das Merkmal `skr-didaktikon-crossword` enthält (extension.yml), nach `payload.js`,
   `dom.js`, den Teilen der Auswahl aus dem Pool (`pool-selection.js`, `pool-choice.js`) und
   den Teilen des Rätsels.

   DER AUTOR SCHREIBT YAML (schemas/crossword.schema.json):

     ```skr-didaktikon-crossword {#tag-1}
     solution: POD
     terms:
       - term: POD
         clue: Kleinste deploybare Einheit
     ```

   Der Begriff ist die Antwort, `clue` der Hinweis (Inline-Markdown). Das Lösungswort ist
   optional: Seine Buchstaben werden im Gitter markiert und ergeben es.

   EINE NUTZLAST GEHT VOR: Nach dem Bau trägt der Rahmen das Rätsel als Base64-Nutzlast
   (`{ terms, solution }`), daneben einen Rückfall nur mit den Hinweisen; dekodiert von
   `skr.ext.didaktikon.payload` (payload.js). In der Vorschau trägt er die Daten selbst
   (`skr.componentData`).

   AUS DEM POOL (#622): Nennt der Autor statt der Begriffe Themen, Kategorien und eine Zahl,
   tragen Nutzlast und `skr.componentData()` den Pool der Schulung (`count`, `selected`,
   `groups`, `terms` je mit ihrem `subject`, kein Lösungswort; payload.js). Dann zieht
   crossword-pool.js `count` Begriffe aus der Auswahl und baut daraus das Rätsel, bei jedem
   Neubeginn neu; darüber steht die Auswahl der Themen zum Anhaken.

   DIE TEILE, in der Reihenfolge der extension.yml:
     - crossword-grid.js    das Gitter ohne DOM: legen, Felder, Lösungswort – gemeinsam mit
                            dem Layout `crossword-puzzle`
     - crossword-state.js   der Zustand ohne DOM: Buchstaben, Feld und Richtung, Stand im Browser
     - crossword-view.js    die Darstellung: Gitter, Hinweise, Lösungswort, Leiste
     - crossword-editor.js  der Editor der Begriffe (#590)
     - crossword-pool.js    aus dem Pool (#622)
     - crossword.js         die Steuerung: verbindet die Teile, nimmt Eingaben an, führt den Fokus

   DER FORTSCHRITT BLEIBT IM BROWSER (#394), nicht in der Adresse – über `skr.storage` des
   Skriptoriums, unter dem Bereich der Unterlage (crossword-state.js).
   ============================================================================= */
(function () {
  "use strict";

  /* DIE TEXTE KOMMEN AUS DER ERWEITERUNG (texts/«sprache».yml) – über `ctx.text` in der
     Sprache der Seite, mit Zahlen in ihrem Zahlformat; ein Theme darf sie ändern. */
  var ctx = null;
  var didaktikon = window.skr.ext.didaktikon;
  var grid = didaktikon.crosswordGrid;
  var view = didaktikon.crosswordView;
  var editor = didaktikon.crosswordEditor;
  /* Eine Rückfrage (dom.js) – für „Auflösen“ und „Neu beginnen“. */
  var fragen = didaktikon.dom.confirm;
  /* AM NAMENSRAUM: `skr.ext.didaktikon.crossword.render(wurzel, daten, optionen)` baut ein Rätsel
     in ein Element – dieselbe Logik für den Baustein und das Layout `crossword-puzzle`
     (crossword-puzzle.js). `optionen.key` ist der Schlüssel des Fortschritts in `skr.storage`,
     `optionen.plain` liest die Hinweise als Text statt als HTML – für Hinweise, die jemand im
     Browser eingegeben oder aus einer Datei geladen hat. Ergebnis: `{ words, solution }` – die
     Zahl der Wörter im Gitter und ob das Lösungswort Platz fand (ohne Lösungswort `true`).
     `optionen.restart` ersetzt das Leeren bei „Neu beginnen“: Nach der Rückfrage ist der Stand
     gelöscht, und die Funktion baut ein neues Rätsel (aus dem Pool).
     `skr.ext.didaktikon.crossword.editor(teile)` ist der Editor der Begriffe – derselbe im
     Layout `crossword-puzzle` und im Editor der Vorschau (editors/crossword/), siehe
     crossword-editor.js; `usable(zeilen)` seine Prüfung: `{ terms, problems }`. */
  window.skr.ext.register("didaktikon", function (c) {
    ctx = c;
    return { crossword: Object.freeze({ render: render, editor: editor.editor, usable: editor.usable }) };
  });
  function T(schluessel, werte) { return ctx.text(schluessel, werte); }

  /* --- Ein Rätsel aufbauen: Gitter, Lösungswort, Zustand und Darstellung --------------------- */
  function render(wurzel, daten, optionen) {
    optionen = optionen || {};
    var loesungRoh = (daten && daten.solution) || "";
    var eintraege = view.entries(daten && daten.terms, optionen.plain === true);
    if (!eintraege.length) { return { words: 0, solution: !loesungRoh }; }
    var lage = grid.lay(eintraege);
    var felder = grid.fields(lage);
    var loesung = grid.term(loesungRoh);
    var loesungsFelder = grid.solution(loesung, felder, lage.woerter.length);
    if (loesung && !loesungsFelder.length && window.console) {
      console.warn("Kreuzworträtsel: Das Lösungswort lässt sich nicht im Gitter legen.");
    }
    var state = didaktikon.crosswordState({
      lage: lage, felder: felder, solution: loesung, storage: window.skr.storage, key: optionen.key,
      words: eintraege.map(function (e) { return e.wort; })
    });
    new Raetsel(wurzel, state, loesungsFelder, optionen.restart);
    return { words: lage.woerter.length, solution: !loesung || loesungsFelder.length > 0 };
  }

  /* --- Die Steuerung eines Rätsels ------------------------------------------------------------ */
  function Raetsel(wurzel, state, loesungsFelder, neuBauen) {
    var self = this;
    this.state = state;
    this.neuBauen = neuBauen;
    this.view = view.create(wurzel, {
      lage: state.lage, felder: state.felder, loesungsFelder: loesungsFelder,
      waehlen: function (wi) { self.gehe(state.waehlen(wi)); }
    });
    state.felder.forEach(function (f) { self.feld(f, self.view.eingaben[f.index]); });
    this.knoepfe(this.view.knoepfe);
    state.laden();
    this.view.markieren(state);
    this.view.pruefen(state);
    wurzel.classList.add("skr-didaktikon-crossword--ready");
  }

  Raetsel.prototype.gehe = function (feld) {
    if (!feld) { return; }
    var eingabe = this.view.eingaben[feld.index];
    this.state.aktuell = feld;
    this.view.markieren(this.state);
    eingabe.focus();
    eingabe.select();
  };

  /* Nach jeder Änderung der Buchstaben: zeigen und sichern. */
  Raetsel.prototype.geaendert = function () {
    this.view.pruefen(this.state);
    this.state.sichern();
  };

  Raetsel.prototype.feld = function (f, eingabe) {
    var self = this, state = this.state;
    eingabe.addEventListener("focus", function () {
      if (state.aktuell !== f) { state.aktuell = f; self.view.markieren(state); }
    });
    eingabe.addEventListener("mousedown", function () {
      if (state.drehen(f)) { self.view.markieren(state); }
    });
    eingabe.addEventListener("input", function () {
      var zeichen = state.eingeben(f, eingabe.value);
      self.geaendert();
      if (zeichen) { self.gehe(state.imWort(f, 1) || f); }
    });
    eingabe.addEventListener("keydown", function (e) { self.taste(f, e); });
  };

  var PFEILE = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] };

  /* Pfeile springen über Lücken und setzen die Richtung; Rückschritt leert und geht zurück. */
  Raetsel.prototype.taste = function (f, e) {
    if (e.key === "Backspace") {
      e.preventDefault();
      var zurueck = this.state.zurueck(f);
      this.geaendert();
      if (zurueck) { this.gehe(zurueck); }
      return;
    }
    var pfeil = PFEILE[e.key];
    if (!pfeil) { return; }
    e.preventDefault();
    var ziel = this.state.nachbar(f, pfeil[0], pfeil[1]);
    if (ziel) { this.gehe(ziel); } else { this.view.markieren(this.state); }
  };

  Raetsel.prototype.knoepfe = function (k) {
    var self = this, state = this.state;
    k.letter.addEventListener("click", function () {
      var feld = state.tippBuchstabe();
      self.geaendert();
      self.gehe(feld);
    });
    k.word.addEventListener("click", function () {
      state.tippWort();
      self.geaendert();
      self.gehe(state.aktuell);
    });
    k.reveal.addEventListener("click", function () {
      fragen(T("crosswordRevealTitle"), T("crosswordRevealText"), T("crosswordReveal")).then(function (ja) {
        if (!ja) { return; }
        state.aufloesen();
        self.geaendert();
      });
    });
    k.reset.addEventListener("click", function () { self.neuBeginnen(); });
  };

  /* Neu beginnen: nach der Rückfrage leer – oder, aus dem Pool, ein neues Rätsel. */
  Raetsel.prototype.neuBeginnen = function () {
    var self = this, state = this.state;
    fragen(T("crosswordRestartTitle"), T(this.neuBauen ? "crosswordRestartPoolText" : "crosswordRestartText"), T("crosswordRestart")).then(function (ja) {
      if (!ja) { return; }
      state.vergessen();
      if (self.neuBauen) { self.neuBauen(); return; }
      state.leeren();
      self.view.pruefen(state);
      self.gehe(state.felder[0]);
    });
  };

  /* --- Der Baustein: jedes Element mit dem Merkmal in der Seite ------------------------------- */
  function daten(wurzel) {
    /* Nach dem Bau die Nutzlast, in der Vorschau die Daten am Element (`skr.componentData`). */
    var nutzlast = didaktikon.payload ? didaktikon.payload(wurzel) : null;
    return nutzlast && Array.isArray(nutzlast.terms) ? nutzlast
      : (window.skr.componentData ? window.skr.componentData(wurzel) : null);
  }

  document.querySelectorAll(".skr-didaktikon-crossword").forEach(function (wurzel, index) {
    /* NICHT GEZOGEN (#622): Ein Rätsel aus dem Pool, das der Bau nicht ziehen konnte, trägt
       `data-skr-didaktikon-undrawn` und nur einen Hinweis, keine Daten – es bleibt, wie es ist. */
    if (wurzel.hasAttribute("data-skr-didaktikon-undrawn")) { return; }
    var d = daten(wurzel);
    if (!d) { return; }
    var ort = location.pathname + ":" + (wurzel.id || index);
    var schluessel = {
      progress: "skr-didaktikon:crossword:" + ort,
      selection: "skr-didaktikon:crossword-selection:" + ort,
      draw: "skr-didaktikon:crossword-draw:" + ort
    };
    /* Aus dem Pool: ohne `pool` (payload.js) kein Rätsel – der Rückfall bleibt stehen. */
    if (Array.isArray(d.groups)) {
      var pool = didaktikon.pool;
      if (pool && didaktikon.crosswordPool && pool.is(d) && Array.isArray(d.terms)) { didaktikon.crosswordPool(wurzel, d, pool, schluessel, render); }
      return;
    }
    render(wurzel, d, { key: schluessel.progress });
  });
})();
