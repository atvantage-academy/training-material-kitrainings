/* =============================================================================
   Tabelle zum Ausfüllen: Zellen und Symbole – `skr.ext.didaktikon.fillTableCells`
   -----------------------------------------------------------------------------
   Je Spaltenart ein Feld (#580) und die Symbolknöpfe der Leiste (#573). Jedes Feld ist
   `{el, zeigen(wert)}`: `zeigen` stellt nur dar; was die Lernenden ändern, meldet das Feld an
   `aendern(wert)`, und die Steuerung speichert. Die Begriffe baut fill-table-terms.js. Nur für
   fill-table.js und seine Teile.

     input(spalte, beschriftung, aendern)   Text, Zahl, Datum, Versionsnummer
     check(beschriftung, aendern)           Haken
     scale(spalte, beschriftung, aendern)   Skala
     iconButton(art, symbol, text)          ein Knopf nur mit Symbol
     showIcon(knopf, symbol)                tauscht sein Symbol
   ============================================================================= */
(function () {
  "use strict";

  var ctx = null;
  var didaktikon = window.skr.ext.didaktikon;
  var dom = didaktikon.dom;
  var spalten = didaktikon.fillTableColumns;
  function T(schluessel, werte) { return ctx.text(schluessel, werte); }

  var KLASSE = "skr-didaktikon-fill-table";

  var element = dom.element;

  /* --- Symbole ------------------------------------------------------------------------ */

  var SVG = "http://www.w3.org/2000/svg";
  /* Umrisse wie bei Lucide (ISC): Kopieren, Haken, Papierkorb, Glühbirne. */
  var ICONS = {
    copy: ["M8 4h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z", "M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2"],
    check: ["M20 6 9 17l-5-5"],
    trash: ["M3 6h18", "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6", "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2", "M10 11v6", "M14 11v6"],
    lightbulb: ["M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5", "M9 18h6", "M10 22h4"]
  };

  function icon(name) {
    var svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    svg.setAttribute("class", KLASSE + "__icon");
    ICONS[name].forEach(function (d) {
      var path = document.createElementNS(SVG, "path");
      path.setAttribute("d", d);
      svg.appendChild(path);
    });
    return svg;
  }

  /* Ein Knopf nur mit Symbol: Name für Screenreader und Tooltip aus demselben Text. */
  function symbolKnopf(art, name, text) {
    var knopf = dom.button(KLASSE + "__button " + KLASSE + "__" + art);
    knopf.setAttribute("aria-label", text);
    knopf.setAttribute("title", text);
    knopf.appendChild(icon(name));
    return knopf;
  }

  function symbolZeigen(knopf, name) {
    knopf.textContent = "";
    knopf.appendChild(icon(name));
  }

  /* --- Eingabefeld -------------------------------------------------------------------- */

  /* Markiert einen Wert, der nicht zur Spalte passt – behalten wird er trotzdem. */
  function markieren(s, feld) {
    var p = spalten.problem(s, feld.value);
    if (p) {
      feld.setAttribute("aria-invalid", "true");
      feld.setAttribute("title", T(p.key, p.values));
    } else {
      feld.removeAttribute("aria-invalid");
      feld.removeAttribute("title");
    }
  }

  /* Text, Zahl, Datum, Versionsnummer: ein Eingabefeld. Zahl und Versionsnummer bleiben
     Textfelder – ein `type="number"` verwirft, was es nicht lesen kann, auch beim Einfügen.
     Ein Datum ist ein Datumsfeld; ein gespeicherter Wert, den es nicht lesen kann, steht im
     Textfeld, bis er ein Datum ist oder leer. */
  function eingabe(s, beschriftung, aendern) {
    var feld = element("input", KLASSE + "__input " + KLASSE + "__input--" + s.type);
    feld.type = s.type === "date" ? "date" : "text";
    if (s.type === "number") { feld.setAttribute("inputmode", "decimal"); }
    feld.setAttribute("aria-label", beschriftung);

    function zeigen(wert) {
      if (s.type === "date") {
        var iso = spalten.isoDate(wert);
        feld.type = !wert || iso ? "date" : "text";
        feld.value = iso || wert;
      } else {
        feld.value = wert;
      }
      markieren(s, feld);
    }

    feld.addEventListener("input", function () {
      aendern(feld.value);
      markieren(s, feld);
    });
    if (s.type === "date") {
      feld.addEventListener("change", function () {
        if (feld.type !== "text") { return; }
        var iso = spalten.isoDate(feld.value);
        if (!spalten.plain(feld.value) || iso) {
          zeigen(iso || "");
          aendern(iso || "");
        }
      });
    }
    return { el: feld, zeigen: zeigen };
  }

  /* --- Haken -------------------------------------------------------------------------- */

  /* Ein Kästchen zum Abhaken, als Schaltfläche mit `role="checkbox"`. Gespeichert wird „✓“;
     ein anderer Wert (älter gespeichert, eingefügt) bleibt und gilt als abgehakt. */
  function haken(beschriftung, aendern) {
    var knopf = dom.button(KLASSE + "__check");
    knopf.setAttribute("role", "checkbox");
    knopf.setAttribute("aria-label", beschriftung);
    knopf.appendChild(icon("check"));
    function zeigen(wert) { knopf.setAttribute("aria-checked", spalten.checked(wert) ? "true" : "false"); }
    knopf.addEventListener("click", function () {
      var neu = knopf.getAttribute("aria-checked") === "true" ? "" : "✓";
      zeigen(neu);
      aendern(neu);
    });
    return { el: knopf, zeigen: zeigen };
  }

  /* --- Skala -------------------------------------------------------------------------- */

  /* Eine Linie mit einem Strich je Stufe, der Kurzname darüber. Die Stufen bauen aufeinander
     auf; markiert sind die gewählte und – nach `fill` – alle davor (`start`), alle danach
     (`end`) oder nur sie (`none`). Ein zweiter Klick auf die gewählte hebt die Wahl auf. Eine
     `radiogroup` aus Schaltflächen mit `role="radio"`, mit Pfeiltasten, Pos1 und Ende
     bedienbar. Ein Wert, den die Skala nicht kennt, steht als Text daneben. */
  function Skala(s, beschriftung, aendern) {
    this.s = s;
    this.aendern = aendern;
    this.gewaehlt = -1;
    this.el = element("div", KLASSE + "__scale-cell");
    this.gruppe = element("div", KLASSE + "__scale");
    this.gruppe.setAttribute("role", "radiogroup");
    this.gruppe.setAttribute("aria-label", beschriftung);
    this.anders = element("span", KLASSE + "__other");
    this.anders.hidden = true;
    this.stufen = s.scale.map(this.stufe, this);
    this.gruppe.addEventListener("keydown", this.taste.bind(this));
    this.el.appendChild(this.gruppe);
    this.el.appendChild(this.anders);
    this.zeigen = this.zeigen.bind(this);
  }

  Skala.prototype.stufe = function (stufe, i) {
    var self = this;
    var knopf = dom.button(KLASSE + "__step");
    knopf.setAttribute("role", "radio");
    knopf.setAttribute("aria-label", stufe.value);
    if (stufe.short !== stufe.value) { knopf.setAttribute("title", stufe.value); }
    var kurz = element("span", KLASSE + "__short", stufe.short);
    kurz.setAttribute("aria-hidden", "true");
    knopf.appendChild(kurz);
    knopf.appendChild(element("span", KLASSE + "__tick"));
    knopf.addEventListener("click", function () { self.waehlen(self.gewaehlt === i ? "" : stufe.value); });
    this.gruppe.appendChild(knopf);
    return knopf;
  };

  Skala.prototype.waehlen = function (wert) {
    this.zeigen(wert);
    this.aendern(wert);
  };

  Skala.prototype.zeigen = function (wert) {
    var s = this.s, gewaehlt = -1;
    s.scale.forEach(function (stufe, i) { if (wert && stufe.value === wert) { gewaehlt = i; } });
    this.gewaehlt = gewaehlt;
    this.stufen.forEach(function (knopf, i) {
      var an = gewaehlt >= 0 && (s.fill === "start" ? i <= gewaehlt : s.fill === "end" ? i >= gewaehlt : i === gewaehlt);
      knopf.setAttribute("aria-checked", i === gewaehlt ? "true" : "false");
      knopf.setAttribute("tabindex", i === Math.max(gewaehlt, 0) ? "0" : "-1");
      knopf.classList.toggle(KLASSE + "__step--on", an);
    });
    var fremd = wert && gewaehlt < 0;
    this.anders.textContent = fremd ? wert : "";
    this.anders.hidden = !fremd;
  };

  Skala.prototype.taste = function (ereignis) {
    var stufen = this.stufen;
    var i = stufen.indexOf(ereignis.target.closest ? ereignis.target.closest("." + KLASSE + "__step") : ereignis.target);
    if (i < 0) { return; }
    var schritt = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: stufen.length - 1 }[ereignis.key];
    if (schritt === undefined) { return; }
    ereignis.preventDefault();
    var ziel = (schritt + stufen.length) % stufen.length;
    this.waehlen(this.s.scale[ziel].value);
    stufen[ziel].focus();
  };

  window.skr.ext.register("didaktikon", function (c) {
    ctx = c;
    return {
      fillTableCells: Object.freeze({
        input: eingabe,
        check: haken,
        scale: function (s, beschriftung, aendern) { return new Skala(s, beschriftung, aendern); },
        iconButton: symbolKnopf,
        showIcon: symbolZeigen
      })
    };
  });
})();
