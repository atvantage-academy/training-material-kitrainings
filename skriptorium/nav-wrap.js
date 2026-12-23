/* =============================================================================
   Skriptorium – Umbruch der Leiste
   -----------------------------------------------------------------------------
   Ein Teil des Seitenskripts (core.js), nach nav-roles.js: misst, ob die Leiste der Kopfzeile
   in eine Zeile passt, und legt sie in den Balken, in eine eigene Zeile oder in den Burger.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;

  var fitRoleLabels = core.fitRoleLabels;

  /* --- TopNav: Umbruch messen, Seite des Flyouts wählen ------------------ *
     ZWEI DINGE, die CSS nicht kann.

     ERSTENS: Passt die Leiste in eine Zeile? Das allein entscheidet über den
     Burger; lange Beschriftungen und schmale Fenster kennt nur der Browser. Gemessen wird die NATUERLICHE Breite - also die, die
     die Leiste hätte, wenn sie nicht umbrechen dürfte. Das geht nur, wenn man
     den Umbruch kurz abschaltet und wieder herstellt; sonst misst man den bereits
     umgebrochenen Zustand und bekäme nie ein "passt nicht".

     Die Falle dabei: Sobald `--compact` gesetzt ist, liegt die Leiste als Klappfeld
     und wäre immer "schmal genug" - das Ergebnis schwankte bei jeder Messung.
     Deshalb wird für die Messung auch `--compact` kurz abgenommen.

     ZWEITENS: Fährt das Menü der dritten Ebene nach rechts oder nach links aus?
     Das entscheidet der Platz bis zum Fensterrand, und den kennt erst der Browser. */
  var root = document.documentElement;
  var header = null, nav = null;   /* gesetzt von `initNavLayout` */

  /* BRICHT DIE LEISTE UM? Nicht ausgerechnet, sondern abgelesen: Liegt ein
     sichtbarer Eintrag tiefer als der erste, hat die Leiste umgebrochen – gemessen
     im Zustand, der gerade anliegt. Eine Schätzung aus Header-Breite minus
     Wortmarke minus Werkzeuge vergisst Innenabstände und Abstände und sagte bei
     950 px noch „passt“, während die Leiste bereits dreizeilig war (gemessen). */
  function navWraps() {
    /* Nur, was sichtbar ist: Mit Rollen liegen die Einträge der anderen Rollen
       ausgeblendet in der Leiste und haben keine Lage. */
    var children = Array.prototype.filter.call(nav.children, function (k) { return k.offsetParent !== null; });
    if (children.length < 2) return false;
    var top = children[0].offsetTop;
    for (var i = 1; i < children.length; i++) {
      if (children[i].offsetTop > top + 2) return true;
    }
    return false;
  }

  /* DREI ZUSTÄNDE, in dieser Reihenfolge: im Balken, als eigene Zeile darunter
     (`--stacked`), im Burger (`--compact`). Gemessen wird ohne `--compact` – mit der
     Klasse liegt die Leiste als Spalte, und jede Zeile stünde tiefer als die vorige.
     Zwischen Abnehmen und Wiederanlegen liegt kein `await` und kein Ereignis, der
     Browser malt also nichts davon. */
  function layoutState() {
    header.classList.remove("skr-header--compact", "skr-header--stacked");
    if (!navWraps()) return "bar";
    header.classList.add("skr-header--stacked");
    var wraps = navWraps();
    header.classList.remove("skr-header--stacked");
    return wraps ? "compact" : "stacked";
  }

  function apply(state) {
    header.classList.toggle("skr-header--compact", state === "compact");
    header.classList.toggle("skr-header--stacked", state === "stacked");
    if (state === "stacked") root.style.setProperty("--topnav-height", header.offsetHeight + "px");
    else root.style.removeProperty("--topnav-height");
  }

  function remeasure() {
    /* Unter der Media-Query-Schwelle misst niemand: Dort gilt ohnehin der
       Burger, und die Leiste ist ausgeblendet - jede Messung wäre Unsinn. */
    if (window.matchMedia && window.matchMedia("(max-width: 600px)").matches) {
      apply("bar");
      fitRoleLabels();
      return;
    }
    /* Erst die Rollen kürzen, dann messen – und nach dem Wechsel des Zustands noch
       einmal, denn in der eigenen Zeile haben die Rollen mehr Platz. */
    fitRoleLabels();
    apply(layoutState());
    fitRoleLabels();
    /* DAS KLAPPFELD GEHOERT UNTER DEN KNOPF. Wo der steht, weiß nur das
       Layout - CSS kann die Stelle nicht ausrechnen. Deshalb kommt sie als
       Custom Property herein; das Stylesheet setzt sie ein. */
    var burger = header.querySelector(".skr-header__burger");
    if (burger) header.style.setProperty("--skr-nav-left", burger.offsetLeft + "px");
  }

  function initNavLayout() {
    header = document.querySelector("[data-skr-header]");
    nav = header && header.querySelector(".skr-header__nav");
    if (!nav) return;

    /* HÖHE DES BALKENS: `--topnav-height` aus Theme oder Kern, gelesen, bevor dieses
       Skript es am Wurzelelement überschreibt. In der eigenen Zeile trägt es die
       tatsächliche Höhe der Kopfzeile, damit Sprungziele und Seitenleiste ihr folgen. */
    var barHeight = getComputedStyle(root).getPropertyValue("--topnav-height").trim() || "72px";
    header.style.setProperty("--skr-header-bar-height", barHeight);

    remeasure();

    /* NOCH EINMAL, WENN DIE SCHRIFT DA IST. Beim ersten Messen steht oft noch die
       Ersatzschrift; die Beschriftungen sind dann schmaler, die Leiste passt
       scheinbar in eine Zeile, und gleich darauf lädt Outfit nach und sie bricht
       um - ohne dass ein `resize` fällt. Gemessen: Bei 940 px blieb die Leiste
       dreizeilig und der Burger aus. */
    if (document.fonts && document.fonts.ready) {
      /* EIN BILD SPAETER. `fonts.ready` sagt "geladen", nicht "neu umbrochen" -
         der Reflow mit der echten Schrift kommt erst danach. Direkt gemessen
         blieb die Leiste bei 940 px dreizeilig und der Burger aus (gemessen). */
      document.fonts.ready.then(function () { window.requestAnimationFrame(remeasure); });
    }

    var waiting = false;
    function schedule() {
      if (waiting) return;
      waiting = true;
      window.requestAnimationFrame(function () { waiting = false; remeasure(); });
    }
    window.addEventListener("resize", schedule);
    /* Eine gemeldete Bedingung blendet Einträge ein oder aus (skriptorium#517) – die Leiste
       wird breiter oder schmaler, ohne `resize`. */
    window.addEventListener("skr-conditionschange", schedule);

    /* UND WENN DIE WORTMARKE DA IST. Ihre Bilder haben keine feste Breite; lädt eines
       erst nach dem ersten Messen, wird der Balken breiter – ohne `resize`, und
       `fonts.ready` wartet nicht auf Bilder. Die Leiste blieb dann zweizeilig, bis das
       Fenster sich änderte (skriptorium#215); aus dem Cache trat es nicht auf.
       `ResizeObserver` meldet jede Änderung ihrer Breite, auch die Wortmarke eines
       anderen Themes nach dem Wechsel. */
    var brand = header.querySelector(".skr-header__brand");
    if (brand && window.ResizeObserver) new ResizeObserver(schedule).observe(brand);
  }

  core.initNavLayout = initNavLayout;
})();
