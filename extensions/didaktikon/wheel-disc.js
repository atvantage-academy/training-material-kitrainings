/* =============================================================================
   Glücksrad: das Rad – `skr.ext.didaktikon.wheelDisc`
   -----------------------------------------------------------------------------
   Das Rad des Layouts `wheel` als SVG: eine Scheibe, darauf der Rotor mit durchscheinenden
   Segmenten in Farben des Themes (wheel.css), darüber ein leuchtender Rand und ein Glanz, der
   nicht mitdreht; Nabe in der Mitte, Zeiger rechts außerhalb des Rotors. Zeigt nur, was die
   Steuerung ihm gibt. Nur für wheel.js.

     wheelDisc(ziel)   hängt das Rad in `ziel` und liefert `{ turn(drehung), draw(bild) }`
       draw(bild)      bild.list – die Einträge im Rad, bild.lit – der gezogene oder null,
                       bild.label – die Beschriftung für Screenreader, bild.message – der Satz
                       auf der leeren Scheibe
   ============================================================================= */
(function () {
  "use strict";

  var SVG = "http://www.w3.org/2000/svg";
  var SHINE = "skr-didaktikon-wheel-shine", GLOW_ID = "skr-didaktikon-wheel-glow";
  var GLOW = "url(#" + GLOW_ID + ")";

  function shape(tag, cls, attrs) {
    var e = document.createElementNS(SVG, tag);
    if (cls) { e.setAttribute("class", cls); }
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    return e;
  }

  /* Glanz als Verlauf und Glow: die Form in ihrer eigenen Farbe weichgezeichnet darunter –
     gleich, wie das Theme seinen Akzent schreibt. */
  function defs() {
    var d = shape("defs");
    var gradient = shape("radialGradient", null, { id: SHINE, cx: "0.3", cy: "0.22", r: "0.75" });
    gradient.appendChild(shape("stop", "skr-didaktikon-wheel__shine-stop--from", { offset: "0" }));
    gradient.appendChild(shape("stop", "skr-didaktikon-wheel__shine-stop--to", { offset: "0.6" }));
    d.appendChild(gradient);
    var glow = shape("filter", null, { id: GLOW_ID, x: "-50%", y: "-50%", width: "200%", height: "200%" });
    glow.appendChild(shape("feGaussianBlur", null, { "in": "SourceGraphic", stdDeviation: "2.4", result: "blur" }));
    var merge = shape("feMerge");
    ["blur", "blur", "SourceGraphic"].forEach(function (n) { merge.appendChild(shape("feMergeNode", null, { "in": n })); });
    glow.appendChild(merge);
    d.appendChild(glow);
    return d;
  }

  function tone(i, count) {
    // Vier Töne im Wechsel; der letzte stößt nie mit demselben Ton an den ersten.
    if (count > 1 && i === count - 1 && count % 4 === 1) { return 2; }
    return (i % 4) + 1;
  }

  function point(deg, r) {
    var a = deg * Math.PI / 180;
    return (r * Math.cos(a)).toFixed(3) + " " + (r * Math.sin(a)).toFixed(3);
  }

  function shorten(text, max) {
    return text.length > max ? text.slice(0, max - 1) + "…" : text;
  }

  function empty(node) { while (node.firstChild) { node.removeChild(node.firstChild); } }

  /* --- Das Rad --------------------------------------------------------------------------- */
  function Disc(target) {
    var svg = shape("svg", "skr-didaktikon-wheel__svg", { viewBox: "-112 -112 224 224", role: "img" });
    svg.appendChild(defs());
    svg.appendChild(shape("circle", "skr-didaktikon-wheel__base", { r: "100" }));
    /* Zwei Ebenen drehen mit: Segmente unter dem Glanz, Beschriftung darüber – so bleibt sie klar. */
    this.rotor = svg.appendChild(shape("g", "skr-didaktikon-wheel__rotor"));
    svg.appendChild(shape("circle", "skr-didaktikon-wheel__shine", { r: "100", fill: "url(#" + SHINE + ")" }));
    this.labels = svg.appendChild(shape("g", "skr-didaktikon-wheel__labels"));
    svg.appendChild(shape("circle", "skr-didaktikon-wheel__rim", { r: "101", filter: GLOW }));
    svg.appendChild(shape("circle", "skr-didaktikon-wheel__hub", { r: "13", filter: GLOW }));
    svg.appendChild(shape("path", "skr-didaktikon-wheel__pointer", { d: "M 92 0 L 108 -9 L 108 9 Z", filter: GLOW }));
    this.message = svg.appendChild(shape("text", "skr-didaktikon-wheel__message", { "text-anchor": "middle", y: "-24" }));
    this.svg = svg;
    this.rotation = 0;
    target.appendChild(svg);
  }

  Disc.prototype.turn = function (rotation) {
    this.rotation = rotation;
    var t = "rotate(" + rotation.toFixed(3) + ")";
    this.rotor.setAttribute("transform", t);
    this.labels.setAttribute("transform", t);
  };

  /* Ein Segment: bei einem einzigen Eintrag die ganze Scheibe. */
  Disc.prototype.piece = function (i, n, winner) {
    var seg = 360 / n, piece;
    if (n === 1) {
      piece = shape("circle", null, { r: "100" });
    } else {
      piece = shape("path", null, { d: "M 0 0 L " + point(i * seg, 100) + " A 100 100 0 " + (seg > 180 ? 1 : 0) + " 1 " + point((i + 1) * seg, 100) + " Z" });
    }
    piece.setAttribute("class", "skr-didaktikon-wheel__segment skr-didaktikon-wheel__segment--" + tone(i, n) + (winner ? " skr-didaktikon-wheel__segment--winner" : ""));
    if (winner) { piece.setAttribute("filter", GLOW); }
    return piece;
  };

  /* Die Beschriftung eines Segments, außen bündig; die Größe richtet sich nach der Breite. */
  Disc.prototype.name = function (text, i, n, winner) {
    var chord = n > 1 ? 2 * 62 * Math.sin(Math.PI / n) : 60;
    var size = Math.max(3.2, Math.min(10, chord * 0.6));
    var max = Math.max(6, Math.round(72 / (size * 0.58)));
    var e = shape("text", "skr-didaktikon-wheel__name" + (winner ? " skr-didaktikon-wheel__name--winner" : ""), {
      transform: "rotate(" + ((i + 0.5) * 360 / n).toFixed(3) + ")", x: "86", y: "0",
      "text-anchor": "end", "dominant-baseline": "central", "font-size": size.toFixed(2)
    });
    e.textContent = shorten(text, max);
    return e;
  };

  Disc.prototype.draw = function (view) {
    var self = this, list = view.list, n = list.length;
    var lit = view.lit === null ? -1 : list.indexOf(view.lit);
    var top = null;
    empty(this.rotor);
    empty(this.labels);
    list.forEach(function (text, i) {
      var piece = self.rotor.appendChild(self.piece(i, n, i === lit));
      self.labels.appendChild(self.name(text, i, n, i === lit));
      if (i === lit) { top = piece; }
    });
    // Das leuchtende Segment zuletzt, damit sein Schein über den Nachbarn liegt.
    if (top) { this.rotor.appendChild(top); }
    // Ohne Einträge bleibt die Form des Rads als leere Scheibe.
    if (!n) { this.rotor.appendChild(shape("circle", "skr-didaktikon-wheel__segment skr-didaktikon-wheel__segment--empty", { r: "100" })); }
    this.turn(this.rotation);
    this.svg.setAttribute("aria-label", view.label);
    this.message.textContent = view.message;
  };

  window.skr.ext.register("didaktikon", function () {
    return { wheelDisc: function (target) { return new Disc(target); } };
  });
})();
