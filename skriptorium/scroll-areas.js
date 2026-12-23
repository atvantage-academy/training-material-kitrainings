/* =============================================================================
   Skriptorium – waagerecht scrollende Bereiche
   -----------------------------------------------------------------------------
   Ein Teil des Seitenskripts (core.js), nach zoom.js: Rahmen um breite Tabellen und ein
   Haltepunkt in der Tabulatorreihenfolge für jeden Bereich, der tatsächlich überläuft.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;

  /* --- Waagerecht scrollende Bereiche (Tabellen, Code) -------------------- */
  /* ZWEI DINGE AUF EINMAL, weil es dieselbe Ursache hat: Eine breite Tabelle
     schiebt auf einem schmalen Gerät die GANZE SEITE nach rechts (WCAG 1.4.10:
     bei 320 CSS-Pixeln darf nur der Inhalt scrollen, nicht das Dokument), und
     ein Bereich, den nur die Maus scrollen kann, ist per Tastatur unerreichbar
     (WCAG 2.1.1). Der Rahmen um die Tabelle löst das Erste, `tabindex` das
     Zweite. Gesetzt wird nur, was tatsächlich überläuft - eine schmale Tabelle
     bekommt keinen Haltepunkt in der Tabulatorreihenfolge, den niemand braucht. */
  var scrollAreasIn = function () {};
  function initScrollAreas() {
    var main = document.querySelector(".skr-guide-main, main");
    if (!main) return;

    function wrap(tab) {
      if (tab.parentNode.classList &&
          tab.parentNode.classList.contains("skr-tablescroll")) return;
      var frame = document.createElement("div");
      frame.className = "skr-tablescroll";
      tab.parentNode.insertBefore(frame, tab);
      frame.appendChild(tab);
    }
    main.querySelectorAll("table").forEach(wrap);

    /* GESUCHT IST, WAS TATSAECHLICH SCROLLT - nicht, was danach aussieht. Beim
       Code sind es je nach Auszeichnung mal das `pre`, mal das `code` darin
       (highlight.css setzt `overflow-x: auto` auf `pre code.hljs`); wer nur
       eines von beiden nimmt, lässt die Hälfte unerreichbar. */
    /* SCHON EIN PIXEL ZÄHLT: Auch ein Block, der nur um einen Pixel überläuft, lässt sich
       scrollen – und die Messung der Barrierefreiheit verlangt dann den Haltepunkt. */
    function check(b) {
      var kind = window.getComputedStyle(b).overflowX;
      var scrolls = (kind === "auto" || kind === "scroll") && b.scrollWidth > b.clientWidth;
      if (scrolls) { b.setAttribute("tabindex", "0"); }
      else if (b.getAttribute("tabindex") === "0") { b.removeAttribute("tabindex"); }
    }
    var SELECTION = ".skr-tablescroll, .skr-walkthrough, pre, pre > code";
    var candidates = Array.prototype.slice.call(main.querySelectorAll(SELECTION));

    /* EINMAL MESSEN GENUEGT NICHT. Ob ein Block überläuft, steht erst fest, wenn
       Schrift UND Inhalt endgültig sind - und die Syntaxhervorhebung baut den
       Inhalt danach noch einmal um: Sie ersetzt den Text durch ausgezeichnete
       Spannen, und die sind breiter. Gemessen davor, fehlte dem Codeblock der
       Haltepunkt in der Tabulatorreihenfolge - und der Befund tauchte je nach
       Rechnertempo mal auf und mal nicht.
       `ResizeObserver` meldet jede Größenänderung – den Schriftwechsel, das Fenster.
       Wo es ihn nicht gibt, bleibt es beim einmaligen Messen und einem Blick nach dem
       Schriftwechsel. */
    var observer = window.ResizeObserver ? new ResizeObserver(function (entries) {
      entries.forEach(function (e) { check(e.target); });
    }) : null;
    function add(list) {
      list.forEach(function (b) { if (observer) { observer.observe(b); } check(b); });
    }
    add(candidates);
    if (!observer) {
      var remeasure = function () { candidates.forEach(check); };
      if (document.fonts && document.fonts.ready) { document.fonts.ready.then(remeasure); }
      var t = null;
      window.addEventListener("resize", function () {
        window.clearTimeout(t); t = window.setTimeout(remeasure, 150);
      });
    }
    /* NACH DER HERVORHEBUNG SOFORT MESSEN, nicht erst im nächsten Frame. Sie macht den
       Inhalt breiter, aber den Block nicht unbedingt größer – und auch wenn, meldet der
       Observer das erst im Frame danach. Wer auf `skr-highlight-ready` wartet und gleich
       misst, wie `skr a11y`, fand den Block sonst ohne Haltepunkt (skriptorium#511). */
    document.addEventListener("skr-highlight-ready", function () { candidates.forEach(check); });

    /* SPAETER EINGEHAENGTER INHALT. Was ein Baustein erst im Browser baut – etwa
       eine Karte mit geklontem Code –, meldet er mit dem
       Ereignis `skr-content-added` an seinem neuen Teilbaum. Dieselbe
       Prüfung greift dann auch dort; die Regel steht nur hier. */
    document.addEventListener("skr-content-added", function (e) {
      var root = e.target;
      if (!root || !root.querySelectorAll) return;
      var fresh = Array.prototype.slice.call(root.querySelectorAll(SELECTION));
      if (root.matches && root.matches(SELECTION)) fresh.unshift(root);
      candidates = candidates.concat(fresh);
      add(fresh);
    });

    /* AUSGETAUSCHTER INHALT (`skr-content-replaced`) bekommt die volle Behandlung wie beim
       Laden – eine Tabelle auch ihren Rahmen –; Blöcke, die nicht mehr im Dokument stehen,
       fallen weg. */
    scrollAreasIn = function (root) {
      if (!main.isConnected || !main.contains(root)) return;
      if (root.tagName === "TABLE") wrap(root);
      root.querySelectorAll("table").forEach(wrap);
      candidates = candidates.filter(function (b) {
        if (b.isConnected) return true;
        if (observer) observer.unobserve(b);
        return false;
      });
      var scope = root.parentNode && root.parentNode.classList && root.parentNode.classList.contains("skr-tablescroll") ? root.parentNode : root;
      var fresh = Array.prototype.slice.call(scope.querySelectorAll(SELECTION));
      if (scope.matches(SELECTION)) fresh.unshift(scope);
      fresh = fresh.filter(function (b) { return candidates.indexOf(b) === -1; });
      candidates = candidates.concat(fresh);
      add(fresh);
    };
  }

  Object.assign(core, {
    initScrollAreas: initScrollAreas,
    scrollAreasIn: function (root) { scrollAreasIn(root); }
  });
})();
