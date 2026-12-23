/* =============================================================================
   Simulation: Helfer für das Bühnenbild – `skr.ext.didaktikon.simulationTools`
   -----------------------------------------------------------------------------
   Was das Skript einer Seite zum Zeichnen braucht. simulation.js reicht `list`, `pulse` und
   `codeLine` als `sim.list`, `sim.pulse` und `sim.codeLine` an die Seite weiter, `reduced` als
   `sim.reducedMotion`; nur darüber sind sie Schnittstelle.

     tools.list(container, items, {key, create, update, animated})
     tools.pulse(el)             kurzes Hervorheben (Klasse `is-pulse`)
     tools.codeLine(block, n)    Balken hinter Zeile `n` eines Codeblocks
     tools.reduced               ob die Seite weniger Bewegung wünscht
   ============================================================================= */
(function () {
  "use strict";

  var REDUCED = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  function defaultKey(item, i) { return item && item.id !== undefined ? item.id : i; }

  /* Knoten, die gerade ausblenden, zählen nicht mehr mit: Sonst würde ein Element, das im selben
     Schritt neu entsteht, den sterbenden wiederbeleben. */
  function known(container) {
    var present = {};
    Array.prototype.forEach.call(container.children, function (node) {
      var k = node.getAttribute("data-skr-didaktikon-simulation-key");
      if (k !== null && !node.hasAttribute("data-skr-didaktikon-simulation-gone")) present[k] = node;
    });
    return present;
  }

  function leave(node, animated) {
    if (!animated) { node.remove(); return; }
    node.setAttribute("data-skr-didaktikon-simulation-gone", "");
    node.classList.remove("is-new");
    node.classList.add("is-gone");
    setTimeout(function () { node.remove(); }, 280);
  }

  /* --- Listen-Abgleich -------------------------------------------------------
     Der Kern jeder Bewegung. `innerHTML = …` erzeugt bei jedem Schritt frische
     Elemente – der Browser sieht nichts, das sich verändert, und animiert nichts.
     Hier bleiben bestehende Knoten erhalten (Übergänge greifen), neue kommen mit
     `is-new` hinzu (Einblend-Animation) und verschwundene gehen mit `is-gone`. */
  function list(container, items, cfg) {
    if (!container) return [];
    cfg = cfg || {};
    var animated = cfg.animated !== undefined ? cfg.animated : !REDUCED;
    var key = cfg.key || defaultKey;
    var present = known(container);

    var result = [];
    (items || []).forEach(function (item, i) {
      var k = String(key(item, i));
      var node = present[k];
      if (node) {
        delete present[k];
        node.classList.remove("is-new");
      } else {
        node = cfg.create ? cfg.create(item, i) : document.createElement("div");
        node.setAttribute("data-skr-didaktikon-simulation-key", k);
        if (animated) node.classList.add("is-new");
      }
      if (cfg.update) cfg.update(node, item, i);
      container.appendChild(node);          // stellt zugleich die Reihenfolge her
      result.push(node);
    });

    Object.keys(present).forEach(function (k) { leave(present[k], animated); });
    return result;
  }

  function pointer(block) {
    var marker = block.querySelector(".skr-didaktikon-simulation-code__pointer");
    if (!marker) {
      marker = document.createElement("div");
      marker.className = "skr-didaktikon-simulation-code__pointer";
      marker.setAttribute("aria-hidden", "true");
      block.insertBefore(marker, block.firstChild);
    }
    return marker;
  }

  /* --- Laufende Codezeile -----------------------------------------------------
     Hebt Zeile `n` (0-basiert) in einem Codeblock hervor – über einen Balken
     DAHINTER, nicht durch Umbauen des Markups. Nur so bleibt die Ausgabe von
     highlight.js unangetastet: Sie besteht aus verschachtelten Spans, die man
     nicht zeilenweise zerlegen kann, ohne die Farben zu zerreißen.

     `n = null` (oder < 0) blendet den Balken aus. Vorausgesetzt wird eine feste
     Zeilenhöhe – simulation.css setzt sie auf `.skr-didaktikon-simulation-code`. */
  function codeLine(block, n) {
    if (!block) return null;
    var marker = pointer(block);
    if (n === null || n === undefined || n < 0) {
      marker.setAttribute("hidden", "");
      return marker;
    }
    var code = block.querySelector("code") || block;
    var style = window.getComputedStyle(code);
    var zh = parseFloat(style.lineHeight);
    // `line-height: normal` ist nicht messbar – dann bleibt der Balken lieber weg,
    // als an einer willkürlichen Stelle zu stehen.
    if (!zh) { marker.setAttribute("hidden", ""); return marker; }
    marker.removeAttribute("hidden");
    marker.style.height = zh + "px";
    /* Das Polster des <code> MUSS mitgerechnet werden: highlight.js gibt ihm
       eines, und ohne den Summanden säße der Balken um genau diesen Betrag zu
       hoch – gleichmäßig verschoben, deshalb leicht zu übersehen. */
    var top = code.offsetTop + (parseFloat(style.paddingTop) || 0);
    marker.style.transform = "translateY(" + (top + n * zh) + "px)";
    return marker;
  }

  function pulse(node) {
    if (!node || REDUCED) return;
    node.classList.remove("is-pulse");
    void node.offsetWidth;               // Reflow erzwingen → Animation startet fresh
    node.classList.add("is-pulse");
    setTimeout(function () { node.classList.remove("is-pulse"); }, 900);
  }

  window.skr.ext.register("didaktikon", function () {
    return { simulationTools: Object.freeze({ list: list, pulse: pulse, codeLine: codeLine, reduced: REDUCED }) };
  });
})();
