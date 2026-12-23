/* =============================================================================
   Layout „presentation“ – Verhalten (Skriptorium)
   -----------------------------------------------------------------------------
   Macht aus dem gerenderten Markdown einer Seite mit `layout: presentation` ein
   Foliendeck. Abhängigkeitsfrei, kein Build, kein CDN.

   1) AUFTEILEN: Der Inhalt von [data-skr-deck] wird an jedem <h2> in
      Folien zerlegt. Alles vor dem ersten <h2> wird zur Titelfolie; fehlt dort
      eine Überschrift, wird der Präsentationstitel eingesetzt.
   2) BLÄTTERN: Alle Folien liegen nebeneinander auf einer Schiene, die um
      n × 100 % verschoben wird – die alte Folie wandert nach links aus dem Bild.
   3) BEDIENEN: ← → (auch Leertaste, Bild ↑/↓, Pos1/Ende), Schaltflächen,
      Wischgesten; F schaltet Vollbild. Die Folie steht im Hash (#/3) – geschrieben
      von `skr.state` (state.js), bei dem sich die Präsentation als Layout anmeldet;
      dahinter darf der Zustand der Bausteine stehen (#/3?open=…).
   4) CLIENT-API: count(), current(), goTo(n), next(), prev() an
      `skr.presentation` (`skr.layouts.define`, skr.js); close() erbt sie von der
      Bühne.

   Die Fläche drumherum – Kopfleiste, Schließen, Vollbild, Steuerleiste,
   Fortschrittsbalken – ist die der Bühne (stage.js, stage.css); dieses Skript
   füllt Zähler und Balken und blendet die Steuerleiste ein.

   Ohne dieses Skript bleibt die Seite ein normales, scrollbares Dokument – die
   CSS-Regeln für die Folien hängen an `data-ready`, das erst hier gesetzt wird.
   Bis dahin hält die Lademarke am <html> (Vorlage des Layouts) die Fläche leer;
   `ready()` nimmt sie ab, sobald die erste Folie steht.

   Zwei Teile in dieser Reihenfolge (`scripts` am Layout in skriptorium.extension.yml):
   diese Datei mit Aufteilen, Anzeige, Knöpfen und Tasten, danach presentation-swipe.js mit
   dem Wischen über Trackpad und Touch. Was das braucht, legt diese Datei unter
   `skr._core.share("presentation")` ab.
   ============================================================================= */
(function () {
  "use strict";

  function ready() {
    document.documentElement.removeAttribute("data-skr-present-loading");
    document.documentElement.removeAttribute("aria-busy");
  }

  var root = document.querySelector("[data-skr-present]");
  var deck = document.querySelector("[data-skr-deck]");

  /* --- 4) Client-API ----------------------------------------------------------
     ANGEMELDET VOR JEDEM FRÜHEN AUSSTIEG: Die Anmeldung gilt nur, solange das Skript lädt
     (skr.js); ohne Folien zählt count() 0. Gezählt wird ab 1, wie in der Adresse. Jede
     Steuerung nimmt den Weg der Oberfläche – Blättern über die Knöpfe, Springen über die
     Folienadresse `#/n` –, durch die Schranke `client_api`. */
  var slides = [];
  function current() {
    var m = /^#\/(\d+)(?:\?|$)/.exec(location.hash || "");
    return m ? parseInt(m[1], 10) : 1;
  }
  function press(selector) {
    var k = document.querySelector(selector);
    if (k && !k.disabled) k.click();
  }
  var g = window.skr._guard;
  window.skr.layouts.define("skriptorium.presentation", {
    count: function () { return slides.length; },
    current: current,
    goTo: g("presentation.goTo", function (n) {
      var number = Math.round(Number(n));
      if (!isFinite(number)) throw new TypeError("skr.presentation.goTo: Foliennummer erwartet");
      /* Der Zustand der Seite ab `?` bleibt stehen. */
      var rest = (location.hash || "").replace(/^[^?]*/, "");
      location.hash = "#/" + Math.max(1, Math.min(slides.length || 1, number)) + rest;
    }),
    next: g("presentation.next", function () { press("[data-skr-present-next]"); }),
    prev: g("presentation.prev", function () { press("[data-skr-present-prev]"); })
  });

  if (!root || !deck) { ready(); return; }

  /* --- 1) Folien aus dem Markdown bauen ------------------------------------ */
  var track = document.createElement("div");
  track.className = "skr-deck__track";

  var inner = null; // Inhaltsspalte der aktuell befüllten Folie

  function addSlide(modifier) {
    var section = document.createElement("section");
    section.className = "skr-slide" + (modifier ? " " + modifier : "");
    var box = document.createElement("div");
    box.className = "skr-slide__inner";
    section.appendChild(box);
    track.appendChild(section);
    inner = box;
    return section;
  }

  var nodes = Array.prototype.slice.call(deck.childNodes);
  nodes.forEach(function (node) {
    // Reine Zeilenumbrüche zwischen den Blöcken und Kommentare tragen nichts bei –
    // sie dürfen vor allem nicht versehentlich eine Titelfolie auslösen.
    if (node.nodeType === 3 && !node.textContent.trim()) return;
    if (node.nodeType === 8) return;

    if (node.nodeType === 1 && node.tagName === "H2") {
      addSlide();
    } else if (!inner) {
      addSlide("skr-slide--title");
    }
    inner.appendChild(node);
  });

  // Beginnt der Inhalt direkt mit einem h2, fehlt die Titelfolie – dann wird sie
  // aus dem Präsentationstitel erzeugt und vorangestellt.
  var title = root.getAttribute("data-skr-present-title");
  var firstSlide = track.firstElementChild;
  if (firstSlide && !firstSlide.classList.contains("skr-slide--title") && title) {
    var lead = addSlide("skr-slide--title");
    var h1 = document.createElement("h1");
    h1.textContent = title;
    lead.querySelector(".skr-slide__inner").appendChild(h1);
    track.insertBefore(lead, track.firstElementChild);
  }
  // Titelfolie ohne eigene Überschrift (z. B. nur ein Untertitel): Titel ergänzen.
  firstSlide = track.firstElementChild;
  if (firstSlide && firstSlide.classList.contains("skr-slide--title") && title) {
    var box = firstSlide.querySelector(".skr-slide__inner");
    if (!box.querySelector("h1")) {
      var heading = document.createElement("h1");
      heading.textContent = title;
      box.insertBefore(heading, box.firstChild);
    }
  }

  deck.textContent = "";
  deck.appendChild(track);
  deck.setAttribute("data-ready", "");
  root.setAttribute("data-ready", "");

  slides = Array.prototype.slice.call(track.children);
  if (!slides.length) { ready(); return; }

  /* --- 2) Zustand + Anzeige ------------------------------------------------- */
  var prevBtn = document.querySelector("[data-skr-present-prev]");
  var nextBtn = document.querySelector("[data-skr-present-next]");
  var index = 0;

  /* Die Gruppe zum Blättern (am Einschub stage.controls) steht ohne Skript verborgen. */
  var nav = document.querySelector("[data-skr-present-nav]");
  if (nav && slides.length > 1) nav.removeAttribute("hidden");

  function render() {
    track.style.transform = "translateX(-" + index * 100 + "%)";
    slides.forEach(function (s, i) {
      /* NICHT NUR VERSTECKEN, SONDERN STILLLEGEN. Eine Folie, die nur
         `aria-hidden` trägt, ist für eine Vorlesehilfe weg - ihre Links
         bleiben aber in der Tabulatorreihenfolge: Der Fokus wandert in etwas,
         das niemand sieht und niemand angesagt bekommt. `inert` nimmt beides
         zusammen; Browser, die es nicht kennen, verhalten sich wie bisher. */
      if (i === index) { s.removeAttribute("aria-hidden"); s.removeAttribute("inert"); }
      else { s.setAttribute("aria-hidden", "true"); s.setAttribute("inert", ""); }
    });
    reachable();
    /* Zähler und Balken setzt die Bühne (stage.js) – dieselbe Anzeige wie bei jedem Erbe. */
    window.skr._stageProgress(index + 1, slides.length);
    if (prevBtn) prevBtn.disabled = index === 0;
    if (nextBtn) nextBtn.disabled = index === slides.length - 1;
    if (slides[index].classList.contains("skr-slide--title")) {
      root.setAttribute("data-at-title", "");
    } else {
      root.removeAttribute("data-at-title");
    }
    /* Die Adresse schreibt `skr.state`: Es setzt die Folie und den Zustand der
       Bausteine zusammen und meldet den Wechsel mit `skr-urlchange` – darauf hört
       der QR-Code, der auf die Folie zeigen soll, die gerade an der Wand steht. */
    window.skr.state.update();
  }

  /* EINE FOLIE, DIE ROLLT, BEKOMMT DEN FOKUS. Ist ihr Inhalt höher oder breiter
     als die Fläche – auf einem schmalen Bildschirm oft –, rollt sie mit der
     Tastatur nur, wenn sie den Fokus hat; ohne Link oder Knopf darin bekäme sie
     ihn nie. Deshalb trägt die aktuelle Folie `tabindex="0"`, solange sie rollt –
     neu bestimmt bei jedem Wechsel, beim Laden der Bilder und bei jeder
     Größenänderung. ↑ und ↓ rollen dann, die Folientasten wechseln weiter. */
  function reachable() {
    slides.forEach(function (s, i) {
      var scrolls = i === index && (s.scrollHeight > s.clientHeight || s.scrollWidth > s.clientWidth);
      if (scrolls) s.setAttribute("tabindex", "0");
      else s.removeAttribute("tabindex");
    });
  }
  window.addEventListener("resize", reachable);
  window.addEventListener("load", reachable);

  function go(to) {
    var next = Math.max(0, Math.min(slides.length - 1, to));
    // Auch wenn sich nichts ändert (erste/letzte Folie): rendern. Nach einer
    // Wischgeste steht die Schiene sonst verschoben stehen, statt zurückzurasten.
    if (next === index) { render(); return; }
    // Hatte die alte Folie den Fokus, geht er auf die neue über, wenn sie rollt –
    // sonst fiele er mit `inert` aufs Dokument, und ↑ ↓ rollten erst nach `Tab`.
    // Ein Fokus außerhalb der Folien (etwa auf `›`) bleibt, wo er ist.
    var had = document.activeElement === slides[index];
    index = next;
    slides[index].scrollTop = 0;
    render();
    if (had && slides[index].hasAttribute("tabindex")) slides[index].focus({ preventScroll: true });
  }

  /* Die Folie aus der Adresse: Den Teil `3` aus `#/3?…` reicht `skr.state` herein –
     gleich beim Anmelden, beim Aufbau der Seite und bei jedem `hashchange`. */
  function fromPath(path) {
    if (!/^\d+$/.test(path)) return;
    var n = Math.max(0, Math.min(slides.length - 1, parseInt(path, 10) - 1));
    if (n !== index) { index = n; render(); }
  }

  window.skr.state.layout({
    read: function () { return String(index + 1); },
    apply: fromPath
  });
  render();
  ready();

  /* --- 3) Bedienung --------------------------------------------------------- */
  if (prevBtn) prevBtn.addEventListener("click", function () { go(index - 1); });
  if (nextBtn) nextBtn.addEventListener("click", function () { go(index + 1); });

  var printBtn = document.querySelector("[data-skr-present-print]");
  if (printBtn) printBtn.addEventListener("click", function () { window.print(); });

  /* Vollbild: der Knopf der Bühne (stage.js); ohne ihn schaltet F selbst. */
  function toggleFullscreen() {
    var full = document.querySelector("[data-skr-stage-full]");
    if (full) { full.click(); return; }
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
  }

  document.addEventListener("keydown", function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    // In der Suche (Feld, Treffer) gehören die Tasten ihr.
    if (t && t.closest && t.closest(".skr-search")) return;
    // Ein offenes Panel (`skr-reveal`) liegt über der Folie: Die Tasten gehören
    // ihm, die Folie dahinter bleibt stehen.
    if (deck.querySelector("details.skr-reveal[open]")) return;

    switch (e.key) {
      case "ArrowRight":
      case "PageDown":
      case " ":
        go(index + 1); e.preventDefault(); break;
      case "ArrowLeft":
      case "PageUp":
        go(index - 1); e.preventDefault(); break;
      case "Home":
        go(0); e.preventDefault(); break;
      case "End":
        go(slides.length - 1); e.preventDefault(); break;
      case "f":
      case "F":
        toggleFullscreen(); e.preventDefault(); break;
      default:
        break;
    }
  });

  /* Für das Wischen (presentation-swipe.js): Fläche, Schiene, Folien und der Weg zum Blättern. */
  var core = window.skr._core;
  if (core) {
    core.share("presentation", {
      deck: deck, track: track, slides: slides, go: go, render: render,
      index: function () { return index; }
    });
  }
})();
