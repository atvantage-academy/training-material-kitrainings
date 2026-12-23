/* =============================================================================
   Simulation: der Zustand – `skr.ext.didaktikon.simulationModel`
   -----------------------------------------------------------------------------
   Szenarien, Schritte und wo die Simulation gerade steht, ohne ein Element der Seite. Nur für
   simulation.js.

     simulationModel.create()     ein leerer Ablauf, siehe `Model` unten
     simulationModel.field(o, n, vorgabe)   ein Feld lesen, mit Vorgabe

   Eine Simulation besteht aus einem oder mehreren SZENARIEN. Jedes bringt eigene Schritte mit
   und darf eigene Ausgangslage und Zeichenfunktion haben; fehlen sie, gelten die aus `setup()`.

   Der EINFACHE FALL bleibt unangetastet: Wer nur `registerStep` ruft, bekommt ein unbenanntes
   Szenario, keine Reiter und keine Übersicht. Erst `registerScenario` schaltet beides frei.

   DER ZUSTAND DER BÜHNE entsteht bei jedem Wechsel neu: Ausgangslage, dann `apply` jedes
   Schritts bis zum aktuellen (`build`). Darum braucht Zurück keine eigene Logik.
   ============================================================================= */
(function () {
  "use strict";

  var SPEEDS = [0.5, 1, 2, 5];

  /* Ein Feld lesen, mit Vorgabe. EIN Name, nicht zwei: Die deutschen Zweitnamen sind mit 2.0
     entfallen (Kopf von simulation.js). */
  function field(obj, name, fallback) {
    return obj[name] !== undefined ? obj[name] : fallback;
  }

  function clone(v) {
    if (v === null || typeof v !== "object") return v;
    if (typeof structuredClone === "function") {
      try { return structuredClone(v); } catch (e) { /* Funktionen im Zustand – s. u. */ }
    }
    return JSON.parse(JSON.stringify(v));
  }

  function direction(from, to) { return to === from ? 0 : to > from ? 1 : -1; }

  function Model() {
    this.scenarios = [];
    this.scIndex = 0;
    this.overview = false;
    this.index = 0;
    this.opts = { state: null, render: null };
    this.speedIdx = 1;      // 1×, bis Front Matter oder setup() etwas anderes sagen
    this.baseDuration = 2500;
  }

  /* Das Szenario, in dem wir gerade stecken – und seine Schritte. Alles rechnet gegen diese
     beiden, nie gegen eine globale Schrittliste. */
  Model.prototype.scenario = function () { return this.scenarios[this.scIndex] || { steps: [] }; };
  Model.prototype.steps = function () { return this.scenario().steps || []; };
  Model.prototype.step = function () { return this.steps()[this.index] || {}; };
  Model.prototype.several = function () { return this.scenarios.length > 1; };
  Model.prototype.atEnd = function () { return this.index >= this.steps().length - 1; };

  Model.prototype.find = function (id) {
    for (var i = 0; i < this.scenarios.length; i++) if (this.scenarios[i].id === id) return i;
    return -1;
  };

  Model.prototype.addScenario = function (sz) {
    this.scenarios.push({
      id: sz.id || ("szenario-" + (this.scenarios.length + 1)),
      title: field(sz, "title", ""),
      description: field(sz, "description", ""),
      state: sz.state,
      render: sz.render,
      steps: (sz.steps || []).slice()
    });
  };

  /* Ein unbenanntes Szenario für den einfachen Fall (`registerStep` ohne `registerScenario`).
     Es taucht in keiner Leiste auf. */
  Model.prototype.addStep = function (step) {
    if (!this.scenarios.length) this.scenarios.push({ id: "", title: "", steps: [] });
    this.scenarios[0].steps.push(step);
  };

  /* `state` darf eine Funktion sein (empfohlen – sie liefert garantiert eine frische Struktur)
     oder ein Objekt, das dann geklont wird. Das Szenario darf eine eigene mitbringen. */
  Model.prototype.initialState = function () {
    var source = this.scenario().state !== undefined ? this.scenario().state : this.opts.state;
    if (typeof source === "function") return source();
    if (source && typeof source === "object") return clone(source);
    return {};
  };

  Model.prototype.renderer = function () {
    return this.scenario().render !== undefined ? this.scenario().render : this.opts.render;
  };

  Model.prototype.build = function (bis) {
    var s = this.initialState();
    var stepList = this.steps();
    for (var i = 0; i <= bis && i < stepList.length; i++) {
      var apply = field(stepList[i], "apply", null);
      if (typeof apply === "function") apply(s, { index: i, step: stepList[i] });
    }
    return s;
  };

  Model.prototype.limit = function (n) {
    if (isNaN(n)) return 0;
    return Math.max(0, Math.min(this.steps().length - 1, n));
  };

  /* Zu einem Schritt im laufenden Szenario. Liefert, wovon aus und in welche Richtung zu zeichnen
     ist: Aus der Übersicht heraus wird nicht animiert – dort war vorher nichts, was sich
     verändern könnte. */
  Model.prototype.moveTo = function (target) {
    var fresh = this.limit(target);
    var previous = this.index;
    var fromOverview = this.overview;
    this.overview = false;
    this.index = fresh;
    return fromOverview ? { from: fresh, direction: 0 } : { from: previous, direction: direction(previous, fresh) };
  };

  Model.prototype.toScenario = function (i) {
    if (i < 0 || i >= this.scenarios.length) return false;
    this.scIndex = i;
    this.overview = false;
    this.index = 0;
    return true;
  };

  Model.prototype.toOverview = function () {
    if (!this.several()) return false;
    this.overview = true;
    return true;
  };

  /* Zurück auf Schritt 1; liefert den Schritt davor. */
  Model.prototype.reset = function () {
    var previous = this.index;
    this.overview = false;
    this.index = 0;
    return previous;
  };

  /* Ohne Argument das nächste Tempo, mit Argument genau dieses; `1` ist die Voreinstellung, auf
     sie fällt jede unbekannte Angabe zurück. Liefert das Tempo. */
  Model.prototype.speed = function (stufe) {
    if (stufe !== undefined) {
      var i = SPEEDS.indexOf(Number(stufe));
      this.speedIdx = i < 0 ? SPEEDS.indexOf(1) : i;
    } else {
      this.speedIdx = (this.speedIdx + 1) % SPEEDS.length;
    }
    return SPEEDS[this.speedIdx];
  };

  Model.prototype.speedValue = function () { return SPEEDS[this.speedIdx]; };

  /* Die Standzeit des Schritts: seine eigene oder die Vorgabe, durch das Tempo; mindestens
     150 ms. */
  Model.prototype.duration = function () {
    var s = this.steps()[this.index];
    var own = s ? field(s, "duration", null) : null;
    var ms = (typeof own === "number" ? own : this.baseDuration) / SPEEDS[this.speedIdx];
    return Math.max(150, ms);
  };

  window.skr.ext.register("didaktikon", function () {
    return {
      simulationModel: Object.freeze({
        create: function () { return new Model(); },
        field: field
      })
    };
  });
})();
