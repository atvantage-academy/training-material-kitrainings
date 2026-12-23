/* =============================================================================
   Skriptorium – Start des Seitenskripts
   -----------------------------------------------------------------------------
   Der letzte Teil des Seitenskripts; die übrigen und ihre Reihenfolge nennt core.js. Er richtet
   die Seite beim `DOMContentLoaded` ein – in der Folge von `init` unten, samt der Client-API aus
   client-api.js – und nach einem Austausch in der Vorschau das neue Element. Das Verhalten eines
   Bausteins steht in seinem Skript der eingebauten Extension (tabs.js, accordion.js,
   carousel.js, reveal.js, fold.js) und lädt danach.

   Einbindung: head.html, <script src="…/skriptorium/client.js" defer></script>.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;

  var State = skr.state;

  /* AUSGETAUSCHTER INHALT (`skr-content-replaced`, skr.js): Die Vorschau hat `root` durch seine
     neue Fassung aus dem Bau ersetzt, nachdem auch der Kopf der Seite nachgezogen ist. Der Kern
     richtet es ein wie beim Laden – vor den Funktionen aus `ctx.onContentReplaced` –: jeder
     Baustein nur einmal, Anmeldungen ausgetauschter Elemente fallen weg. */
  var tocPending = false;
  function contentReplaced(root) {
    core.pages.forget();
    /* Jede Einrichtung für sich: Ein Fehler in einer hält die übrigen nicht auf. */
    [core.initCopyButtons, core.initZoom, core.initTaskLists].concat(core.setUps().map(function (x) { return x.fn; }), [
      core.initPrintButtons, core.initBackButtons, core.initPageQr, core.initAddressCopy, core.initLangSwitch,
      core.initSchemeToggle, core.initThemeChoice, core.scrollAreasIn]).forEach(function (setUp) {
      try { setUp(root); } catch (e) { if (window.console && console.error) console.error(e); }
    });
    State._prune();
    core.dropDetached();
    if (window.skr.highlight) {
      window.skr.highlight.apply(root).catch(function (e) { if (window.console && console.error) console.error(e); });
    }
    /* Das Verzeichnis einmal je Durchlauf: Die Vorschau sendet die Ereignisse eines Austauschs
       hintereinander, aufgebaut wird danach. */
    if (root.closest(".skr-guide-main") && !tocPending) {
      tocPending = true;
      queueMicrotask(function () { tocPending = false; core.buildToc(false); core.initSidebarEmpty(); });
    }
    core.initSidebarEmpty();
  }

  /* Die angemeldeten Bausteine einrichten (`skr._core.setUp`, core.js). */
  function setUpComponents(afterContents) {
    core.setUps().filter(function (x) { return !!x.afterContents === afterContents; }).forEach(function (x) { x.fn(); });
  }

  function init() {
    core.initConsent();
    core.initBackButtons();
    core.initSchemeToggle();
    core.initThemeChoice();
    core.initCopyButtons();
    core.initZoom();
    core.initNavToggle();
    core.initNavDropdown();
    core.initRoles();
    core.initNavLayout();
    core.initNavMenus();
    core.initPrintButtons();
    setUpComponents(false);
    core.initPageQr();
    core.initAddressCopy();
    core.initTaskLists();
    core.initScrollAreas();
    core.initGuideToc();
    /* NACH dem Verzeichnis - vorher steht nicht fest, ob der rechte Bereich etwas
       zeigt. Legt eine Extension später eine Karte an oder blendet sie um, meldet
       skr.js das mit `skr-sidebar-changed`. */
    core.initSidebarEmpty();
    document.addEventListener("skr-sidebar-changed", core.initSidebarEmpty);
    setUpComponents(true);
    core.initContentsState();
    core.initPrintUnfold();
    core.initClientApi();
    core.initLangSwitch();
    core.initLastPage();
    core.takeLangHandover();
    if (window.skr._contentReplaced) window.skr._contentReplaced(contentReplaced);

    /* ZULETZT, und in dieser Reihenfolge: Erst wenn ALLE Bausteine angemeldet
       sind, steht der Ausgangszustand des Dokuments fest - und erst dann lässt
       sich sagen, was in der Adresse überhaupt eine Abweichung ist. `ready()`
       gibt das Schreiben frei; davor wäre jede Anmeldung ein Schreibanlass. */
    State.restore();
    State.ready();
    window.addEventListener("hashchange", function () { State.restore(); });
  }

  Object.freeze(core);

  /* Beim `DOMContentLoaded`, vor den Funktionen der Extensions (`skr.ready`, skr.js). */
  if (window.skr._ready) {
    window.skr._ready(init);
  } else if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
