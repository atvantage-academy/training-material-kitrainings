/* =============================================================================
   Kreuzworträtsel zum Selbstbauen: Zoomen und Verschieben – `skr.ext.didaktikon.crosswordPuzzleZoom`
   -----------------------------------------------------------------------------
   Die Fläche des Layouts `crossword-puzzle`, in der das Gitter liegt: zoomen mit +, − und
   Einpassen, mit Strg und Rad oder Kneifen auf dem Trackpad; verschieben mit gedrückter Maustaste,
   zwei Fingern oder dem Rad. Nicht kleiner als ein Fünftel, ein Feld nie größer als CELL_MAX
   Pixel auf dem Schirm. Nur für crossword-puzzle.js.

     crosswordPuzzleZoom(teile)   `{ fit(), refresh(), fitted() }`
       teile.root                 Wurzel des Layouts – trägt beim Ziehen eine Marke
       teile.viewport, canvas     die Fläche und das, was darin zoomt
       teile.zoomIn, zoomOut, zoomFit   die Knöpfe
       teile.active()             ob gerade ein Rätsel da ist

   `refresh()` passt nach einer Größenänderung an: eingepasst bleibt eingepasst, sonst bleibt das
   Rätsel im Bild.
   ============================================================================= */
(function () {
  "use strict";

  var ZOOM_MIN = 0.2, ZOOM_MAX = 4, CELL_MAX = 64;

  function Zoom(parts) {
    this.p = parts;
    this.s = 1;
    this.x = 0;
    this.y = 0;
    this.isFitted = true;
    this.drag = null;
    this.swallow = false;
  }

  Zoom.prototype.apply = function () {
    var p = this.p;
    if (!p.canvas) { return; }
    p.canvas.style.transform = "translate(" + this.x.toFixed(1) + "px, " + this.y.toFixed(1) + "px) scale(" + this.s.toFixed(3) + ")";
    if (p.zoomIn) { p.zoomIn.disabled = this.s >= this.most() - 0.001; }
    if (p.zoomOut) { p.zoomOut.disabled = this.s <= ZOOM_MIN + 0.001; }
  };

  /* Der größte Zoom: so weit, dass ein Feld CELL_MAX Pixel misst. */
  Zoom.prototype.most = function () {
    var cell = this.p.canvas && this.p.canvas.querySelector(".skr-didaktikon-crossword__cell");
    var w = cell && cell.offsetWidth;
    return w ? Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, CELL_MAX / w)) : ZOOM_MAX;
  };

  Zoom.prototype.content = function () {
    var grid = this.p.canvas && this.p.canvas.firstChild;
    return { w: (grid && grid.offsetWidth) || 0, h: (grid && grid.offsetHeight) || 0 };
  };

  Zoom.prototype.frame = function () {
    var v = this.p.viewport;
    return { w: (v && v.clientWidth) || 0, h: (v && v.clientHeight) || 0 };
  };

  /* Ist das Rätsel kleiner als die Fläche, steht es in der Mitte; sonst bleibt es im Bild. */
  Zoom.prototype.bound = function () {
    var c = this.content(), f = this.frame(), m = 24;
    var w = c.w * this.s, h = c.h * this.s;
    this.x = w <= f.w ? (f.w - w) / 2 : Math.min(m, Math.max(f.w - w - m, this.x));
    this.y = h <= f.h ? (f.h - h) / 2 : Math.min(m, Math.max(f.h - h - m, this.y));
  };

  Zoom.prototype.fit = function () {
    var c = this.content(), f = this.frame(), m = 32;
    if (!c.w || !c.h || !f.w || !f.h) { this.s = 1; this.x = 0; this.y = 0; this.apply(); return; }
    this.s = Math.max(ZOOM_MIN, Math.min(this.most(), Math.min((f.w - m) / c.w, (f.h - m) / c.h)));
    this.isFitted = true;
    this.bound();
    this.apply();
  };

  Zoom.prototype.fitted = function () { return this.isFitted; };

  Zoom.prototype.refresh = function () {
    if (this.isFitted) { this.fit(); } else { this.bound(); this.apply(); }
  };

  Zoom.prototype.zoomAt = function (factor, cx, cy) {
    var f = this.frame();
    if (cx === undefined) { cx = f.w / 2; cy = f.h / 2; }
    var s = Math.max(ZOOM_MIN, Math.min(this.most(), this.s * factor));
    this.x = cx - (cx - this.x) * (s / this.s);
    this.y = cy - (cy - this.y) * (s / this.s);
    this.s = s;
    this.moved();
  };

  Zoom.prototype.pan = function (dx, dy) {
    this.x += dx;
    this.y += dy;
    this.moved();
  };

  Zoom.prototype.moved = function () {
    this.isFitted = false;
    this.bound();
    this.apply();
  };

  /* Trackpad: zwei Finger verschieben, Kneifen (als Strg + Rad gemeldet) zoomt; das Mausrad
     verschiebt, mit Strg zoomt es. */
  Zoom.prototype.wheel = function (e) {
    if (!this.p.active()) { return; }
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      var r = this.p.viewport.getBoundingClientRect();
      this.zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top);
    } else {
      this.pan(-e.deltaX, -e.deltaY);
    }
  };

  /* Maus (linke Taste) und Finger: Ziehen verschiebt. Erst ab ein paar Pixeln, damit ein Klick
     ins Feld ein Klick bleibt; nach dem Ziehen fällt der Klick aus. */
  Zoom.prototype.down = function (e) {
    if (!this.p.active() || e.button !== 0) { return; }
    if (e.target && e.target.closest && e.target.closest(".skr-didaktikon-crossword-puzzle__zoom")) { return; }
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, vx: this.x, vy: this.y, moving: false };
  };

  Zoom.prototype.move = function (e) {
    var drag = this.drag, viewport = this.p.viewport;
    if (!drag || e.pointerId !== drag.id) { return; }
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moving) {
      if (Math.abs(dx) + Math.abs(dy) < 5) { return; }
      drag.moving = true;
      this.p.root.setAttribute("data-skr-didaktikon-crossword-puzzle-dragging", "");
      if (viewport.setPointerCapture) { try { viewport.setPointerCapture(e.pointerId); } catch (x) { /* gleich */ } }
    }
    e.preventDefault();
    this.x = drag.vx + dx;
    this.y = drag.vy + dy;
    this.moved();
  };

  Zoom.prototype.up = function (e) {
    if (!this.drag || (e && e.pointerId !== this.drag.id)) { return; }
    this.swallow = this.drag.moving;
    this.drag = null;
    this.p.root.removeAttribute("data-skr-didaktikon-crossword-puzzle-dragging");
  };

  Zoom.prototype.click = function (e) {
    if (this.swallow) { this.swallow = false; e.preventDefault(); e.stopPropagation(); }
  };

  /* Ein Feld mit Fokus außerhalb des Bilds rückt herein – etwa beim Tippen am Rand. */
  Zoom.prototype.focus = function (e) {
    var t = e.target, viewport = this.p.viewport;
    if (!t || !t.getBoundingClientRect || !viewport.getBoundingClientRect) { return; }
    var r = t.getBoundingClientRect(), v = viewport.getBoundingClientRect(), m = 16;
    var dx = 0, dy = 0;
    if (r.left < v.left + m) { dx = v.left + m - r.left; } else if (r.right > v.right - m) { dx = v.right - m - r.right; }
    if (r.top < v.top + m) { dy = v.top + m - r.top; } else if (r.bottom > v.bottom - m) { dy = v.bottom - m - r.bottom; }
    if (dx || dy) { this.pan(dx, dy); }
  };

  Zoom.prototype.listen = function () {
    var p = this.p, self = this;
    function on(target, type, method, options) {
      if (target) { target.addEventListener(type, method.bind(self), options); }
    }
    on(p.viewport, "wheel", this.wheel, { passive: false });
    on(p.viewport, "pointerdown", this.down);
    on(p.viewport, "pointermove", this.move);
    on(p.viewport, "pointerup", this.up);
    on(p.viewport, "pointercancel", this.up);
    on(p.viewport, "click", this.click, true);
    on(p.viewport, "focusin", this.focus);
    on(p.zoomIn, "click", function () { this.zoomAt(1.25); });
    on(p.zoomOut, "click", function () { this.zoomAt(0.8); });
    on(p.zoomFit, "click", function () { this.fit(); });
  };

  function create(parts) {
    var zoom = new Zoom(parts);
    zoom.listen();
    return { fit: zoom.fit.bind(zoom), refresh: zoom.refresh.bind(zoom), fitted: zoom.fitted.bind(zoom) };
  }

  window.skr.ext.register("didaktikon", function () {
    return { crosswordPuzzleZoom: create };
  });
})();
