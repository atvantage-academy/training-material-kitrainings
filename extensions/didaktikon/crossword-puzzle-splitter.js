/* =============================================================================
   Kreuzworträtsel zum Selbstbauen: der Splitter – `skr.ext.didaktikon.crosswordPuzzleSplitter`
   -----------------------------------------------------------------------------
   Macht die Spalte rechts im Layout `crossword-puzzle` breiter oder schmaler: Ziehen mit Maus oder
   Finger, Pfeiltasten in Schritten von 24 px, Pos1/Ende für die Grenzen, Doppelklick zurück zur
   Vorgabe. Die Breite gilt für alle Kreuzworträtsel der Unterlage und bleibt im Browser
   (`skr-didaktikon:crossword-puzzle-width`). Nur für crossword-puzzle.js.

     crosswordPuzzleSplitter(teile)
       teile.root        Wurzel des Layouts – trägt beim Ziehen eine Marke
       teile.splitter    das Element des Splitters; die Spalte ist im selben Elternelement
       teile.store       `skr.storage`
       teile.onResize()  nach jeder neuen Breite
       teile.onReset()   nach dem Doppelklick
   ============================================================================= */
(function () {
  "use strict";

  var KEY_WIDTH = "skr-didaktikon:crossword-puzzle-width";
  var PROPERTY = "--skr-didaktikon-crossword-puzzle-panel";

  function Splitter(parts) {
    this.p = parts;
    this.main = parts.splitter.parentNode;
    this.resize = null;
  }

  Splitter.prototype.limits = function () {
    var w = this.main.clientWidth || 1200;
    return { min: 256, max: Math.max(256, Math.round(w * 0.6)) };
  };

  Splitter.prototype.width = function (px, keep) {
    var main = this.main, splitter = this.p.splitter;
    if (!main.style) { return; }
    var l = this.limits(), v = Math.round(Math.max(l.min, Math.min(l.max, px)));
    main.style.setProperty(PROPERTY, v + "px");
    splitter.setAttribute("aria-valuemin", String(l.min));
    splitter.setAttribute("aria-valuemax", String(l.max));
    splitter.setAttribute("aria-valuenow", String(v));
    if (keep !== false) { this.p.store.set(KEY_WIDTH, v); }
    this.p.onResize();
  };

  Splitter.prototype.current = function () {
    var panel = this.p.root.querySelector(".skr-didaktikon-crossword-puzzle__panel");
    return (panel && panel.offsetWidth) || 0;
  };

  Splitter.prototype.down = function (e) {
    if (e.button !== 0) { return; }
    e.preventDefault();
    this.resize = { id: e.pointerId };
    this.p.root.setAttribute("data-skr-didaktikon-crossword-puzzle-resizing", "");
    var splitter = this.p.splitter;
    if (splitter.setPointerCapture) { try { splitter.setPointerCapture(e.pointerId); } catch (x) { /* gleich */ } }
  };

  Splitter.prototype.move = function (e) {
    if (!this.resize || e.pointerId !== this.resize.id) { return; }
    this.width(this.main.getBoundingClientRect().right - e.clientX);
  };

  Splitter.prototype.up = function (e) {
    if (!this.resize || (e && e.pointerId !== this.resize.id)) { return; }
    this.resize = null;
    this.p.root.removeAttribute("data-skr-didaktikon-crossword-puzzle-resizing");
  };

  Splitter.prototype.key = function (e) {
    var l = this.limits(), w = this.current();
    if (e.key === "ArrowLeft") { this.width(w + 24); }
    else if (e.key === "ArrowRight") { this.width(w - 24); }
    else if (e.key === "Home") { this.width(l.max); }
    else if (e.key === "End") { this.width(l.min); }
    else { return; }
    e.preventDefault();
  };

  Splitter.prototype.reset = function () {
    if (this.main.style.removeProperty) { this.main.style.removeProperty(PROPERTY); }
    this.p.store.remove(KEY_WIDTH);
    this.p.onReset();
  };

  Splitter.prototype.listen = function () {
    var splitter = this.p.splitter, self = this;
    [["pointerdown", this.down], ["pointermove", this.move], ["pointerup", this.up],
      ["pointercancel", this.up], ["keydown", this.key], ["dblclick", this.reset]].forEach(function (x) {
      splitter.addEventListener(x[0], x[1].bind(self));
    });
  };

  function create(parts) {
    if (!parts.splitter || !parts.splitter.parentNode) { return; }
    var splitter = new Splitter(parts);
    var saved = parts.store.get(KEY_WIDTH);
    if (typeof saved === "number") { splitter.width(saved, false); }
    splitter.listen();
  }

  window.skr.ext.register("didaktikon", function () {
    return { crosswordPuzzleSplitter: create };
  });
})();
