/* =============================================================================
   Skriptorium – Bilder vergrößern (`skr-zoom`)
   -----------------------------------------------------------------------------
   Ein Teil des Seitenskripts (core.js), nach display.js: macht verkleinerte Bilder im Inhalt
   zum Knopf oder stellt eine Lupe daneben und öffnet sie in voller Größe in einem Popup.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;

  var T = core.texts({
    de: { zoom: "Vergrößern", close: "Schließen" },
    en: { zoom: "Enlarge", close: "Close" }
  });

  /* --- Bilder vergrößern (`skr-zoom`) --------------------------------------
     EIN BILD, DAS DIE SEITE VERKLEINERT ZEIGT, LÄSST SICH GROSS ANSEHEN – in einem
     Popup über der Seite, in voller Größe und bei Bedarf scrollbar. Gilt für jedes
     Bild im Inhalt (`#skr-content`, `#skr-deck`), auch für die Diagramme aus Mermaid:
     Deren zwei Fassungen sind Bilder, und geöffnet wird die sichtbare – die des
     aktuellen Farbschemas.

     VERKLEINERT HEISST: Die Eigengröße ist größer als die Darstellung. Das steht erst
     fest, wenn das Bild geladen ist, und ändert sich mit der Breite der Spalte – ein
     ResizeObserver prüft nach. Ein Bild, das in voller Größe dasteht, bleibt ein
     Bild; der Knopf entsteht nur, wo es etwas zu vergrößern gibt.

     AUSLÖSER IST DAS BILD SELBST: Es wird zum Knopf (`role="button"`, `tabindex`) und
     öffnet per Klick, `Enter` oder Leertaste. Ist es schon ein Verweis, gehört der
     Klick dem Verweis; dann steht eine Lupe daneben – außerhalb des <a>, denn ein
     Knopf im Verweis ist kein gültiges HTML. Den Rahmen um beide (`skr-zoom-frame`)
     legt das Skript an und nimmt ihn wieder weg, wenn das Bild nicht mehr verkleinert ist.

     ABSCHALTEN: `skr-zoom--none` am Bild, am Verweis oder an einem Element darum.
     Ausgenommen sind außerdem das Icon einer Karte und Bilder in einem Bedienelement.

     OHNE SKRIPT bleibt alles, wie es ist: Knöpfe, Lupe und Popup entstehen hier.
     Die Tasten im Popup bleiben im Popup – sonst blätterte die Präsentation dahinter
     (presentation.js hört am Dokument). Gestaltet in site.css (`skr-zoom`). */
  var zoomObserver = window.ResizeObserver ? new ResizeObserver(function (entries) {
    entries.forEach(function (e) { updateZoom(e.target); });
  }) : null;

  function zoomLabel(img) {
    var alt = (img.getAttribute("alt") || "").trim();
    return alt ? T.zoom + ": " + alt : T.zoom;
  }

  /* Knopf oder Bild – je nachdem, ob es gerade verkleinert dasteht. */
  function updateZoom(img) {
    var shown = img.getClientRects().length > 0;
    var scaled = shown && img.complete && (img.naturalWidth > img.clientWidth + 1 || img.naturalHeight > img.clientHeight + 1);
    var link = img.closest("a[href]");
    if (link) {
      var lens = link.parentElement.classList.contains("skr-zoom-frame") && link.parentElement.querySelector(":scope > .skr-zoom-lens");
      /* Nicht mehr verkleinert: Rahmen und Lupe gehen, der Verweis steht wieder an seinem Platz. */
      if (lens && !scaled) {
        var old = link.parentElement;
        old.parentNode.insertBefore(link, old);
        old.remove();
        return;
      }
      if (!lens && scaled) {
        var frame = document.createElement("span");
        frame.className = "skr-zoom-frame";
        link.parentNode.insertBefore(frame, link);
        frame.appendChild(link);
        lens = document.createElement("button");
        lens.type = "button";
        lens.className = "skr-zoom-lens";
        lens.setAttribute("aria-haspopup", "dialog");
        lens.skrZoomImage = img;
        frame.appendChild(lens);
      }
      if (lens) {
        lens.setAttribute("aria-label", zoomLabel(img));
        lens.title = T.zoom;
      }
      return;
    }
    if (scaled) {
      img.classList.add("skr-zoom");
      img.setAttribute("role", "button");
      img.setAttribute("tabindex", "0");
      img.setAttribute("aria-haspopup", "dialog");
      img.setAttribute("aria-label", zoomLabel(img));
    } else if (img.classList.contains("skr-zoom")) {
      img.classList.remove("skr-zoom");
      ["role", "tabindex", "aria-haspopup", "aria-label"].forEach(function (a) { img.removeAttribute(a); });
    }
  }

  function initZoom(root) {
    var scope = root && root.querySelectorAll ? root : document;
    var images = Array.prototype.slice.call(scope.querySelectorAll("#skr-content img, #skr-deck img"));
    if (scope !== document && scope.matches && scope.matches("#skr-content img, #skr-deck img")) images.unshift(scope);
    images.forEach(function (img) {
      /* Das Icon einer Karte (`skr-linkicon`) ist mit Absicht klein – kein Bild zum Vergrößern.
         Ein Bild in einem Bedienelement (`summary`, `label`, `button`) gehört dessen Klick;
         ein Knopf darin wäre ein Knopf im Knopf. */
      if (img.skrZoom || img.closest(".skr-zoom--none, .skr-linkicon, button, summary, label, dialog")) return;
      img.skrZoom = true;
      img.addEventListener("load", function () { updateZoom(img); });
      img.addEventListener("keydown", function (e) {
        if (!img.classList.contains("skr-zoom") || (e.key !== "Enter" && e.key !== " ")) return;
        e.preventDefault();
        e.stopPropagation();
        openZoom(img, img);
      });
      if (zoomObserver) zoomObserver.observe(img);
      updateZoom(img);
    });
  }

  /* Wie beim Kopieren: Inhalt, den ein Baustein erst im Browser einhängt, wird mit erfasst. */
  document.addEventListener("skr-content-added", function (e) { initZoom(e.target); });

  document.addEventListener("click", function (e) {
    var lens = e.target.closest && e.target.closest(".skr-zoom-lens");
    if (lens && lens.skrZoomImage) { openZoom(lens.skrZoomImage, lens); return; }
    var img = e.target.closest && e.target.closest("img.skr-zoom");
    if (img) openZoom(img, img);
  });

  function openZoom(img, trigger) {
    var alt = (img.getAttribute("alt") || "").trim();
    var d = document.createElement("dialog");
    d.className = "skr-zoom-dialog";
    d.setAttribute("aria-label", alt || T.zoom);
    var close = document.createElement("button");
    close.type = "button";
    close.className = "skr-btn skr-btn--ghost skr-zoom-dialog__close";
    close.setAttribute("aria-label", T.close);
    close.title = T.close;
    close.textContent = "×";
    var scroll = document.createElement("div");
    scroll.className = "skr-zoom-dialog__scroll";
    /* Ein Bereich, der scrollt, muss mit der Tastatur erreichbar sein (axe:
       `scrollable-region-focusable`). */
    scroll.tabIndex = 0;
    var big = document.createElement("img");
    big.src = img.currentSrc || img.src;
    big.alt = alt;
    big.width = img.naturalWidth;
    big.height = img.naturalHeight;
    scroll.appendChild(big);
    d.appendChild(close);
    d.appendChild(scroll);
    var done = false;
    function finish() {
      if (done) return;
      done = true;
      if (d.open) d.close();
      d.remove();
      if (trigger && trigger.focus && document.contains(trigger)) trigger.focus();
    }
    close.addEventListener("click", finish);
    d.addEventListener("cancel", function (e) { e.preventDefault(); finish(); });
    d.addEventListener("click", function (e) {
      if (e.target !== d) return;
      var r = d.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) finish();
    });
    ["keydown", "touchstart", "touchmove", "touchend"].forEach(function (type) {
      d.addEventListener(type, function (e) { e.stopPropagation(); });
    });
    document.body.appendChild(d);
    d.showModal();
    close.focus();
  }

  core.initZoom = initZoom;
})();
