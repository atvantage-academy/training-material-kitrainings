/* =============================================================================
   Skriptorium – Bedienung der Aufklappmenüs der Kopfzeile
   -----------------------------------------------------------------------------
   Ein Teil des Seitenskripts (core.js), nach nav-menu-fit.js: Fokus, Pfeiltasten und die
   Übernahme durch ein anderes Menü am Schreibtisch; gemessen wird mit `core.menuFit`.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;

  var fit = core.menuFit;
  var desktop = fit.desktop, reset = fit.reset, rowsOf = fit.rowsOf, placeArrows = fit.placeArrows;
  var followSides = fit.followSides, chooseSide = fit.chooseSide, measureLevelTwo = fit.measureLevelTwo;
  var intoView = fit.intoView;
  var header = null, nav = null;   /* gesetzt von `initNavMenus` */
  var pointerDown = false;         /* der Zeiger drückt gerade, siehe `followFocus` */

  function targets(menu) {
    return Array.prototype.filter.call(rowsOf(menu), function (z) {
      return z.tagName === "A" || z.tagName === "BUTTON";
    });
  }

  /* DER FOKUS HIELT EIN GEKLICKTES MENUE OFFEN. Gemeldet und nachgestellt: Wer am
     Schreibtisch „Design-System" aufklappt, darin „Grundlagen" ANKLICKT und dann auf
     „Referenz" fährt, hatte drei Menüs gleichzeitig offen. Die Übernahme räumte
     zwar `data-open` - aber der Klick hatte den Schalter FOKUSSIERT, und
     `…__group:focus-within > …__submenu` hält es weiter auf. Gemessen:
     `data-open=false`, `:hover=false`, `:focus-within=true`.

     Deshalb nimmt eine Übernahme per ZEIGER den Fokus aus der verlassenen Gruppe.
     Nur per Zeiger: Wer mit der Tabulatortaste hineingeht, soll nichts davon merken,
     und im schmalen Layout gibt es keine Übernahme (siehe die Schwellen unten). */
  function releaseFocus(group) {
    var active = document.activeElement;
    if (!active || active === document.body) return;
    if (!header.contains(active)) return;
    if (group && group.contains(active)) return;
    active.blur();
  }

  function followScroll() {
    header.querySelectorAll(".skr-header__submenu").forEach(function (menu) {
      menu.addEventListener("scroll", function () {
        placeArrows(menu);
        followSides(menu);
      }, { passive: true });
    });
  }

  function followFocus() {
    /* EIN ZEIGER, DER IN EIN OFFENES MENUE DRUECKT, BEWEGT ES NICHT. Der Druck fokussiert
       den Eintrag, und `focusin` maß das Menü neu und setzte es an den Anfang zurück –
       zwischen Drücken und Loslassen. Der Klick traf danach etwas anderes, erst der
       zweite öffnete die Seite (gemeldet in der Architekturdoku). Was unter dem Zeiger
       liegt, ist ohnehin zu sehen; Messen und Ins-Bild-Rücken bleiben der Tastatur. */
    header.addEventListener("pointerdown", function () {
      pointerDown = true;
      window.setTimeout(function () { pointerDown = false; }, 0);
    }, true);

    header.addEventListener("focusin", function (e) {
      if (!desktop()) return;
      if (pointerDown) return;
      var t = e.target;
      intoView(t);
      window.requestAnimationFrame(function () { if (document.activeElement === t) intoView(t); });
    });
  }

  function followArrowKeys() {
    /* PFEILTASTEN. Tab bleibt, wie es ist; Pfeil runter/rauf wandern zusätzlich durch
       die Einträge eines offenen Menüs – vom Schalter der ersten Ebene hinein, am Rand
       scrollt das Menü weiter. Nur am Schreibtisch. */
    header.addEventListener("keydown", function (e) {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      if (!desktop()) return;
      var active = document.activeElement;
      if (!active || !header.contains(active)) return;
      var group = active.parentNode;
      if (active.classList.contains("skr-header__grouptoggle") && group.parentNode === nav) {
        if (e.key !== "ArrowDown") return;
        var own = group.querySelector(":scope > .skr-header__submenu");
        var first = own && targets(own)[0];
        if (first) { e.preventDefault(); first.focus(); }
        return;
      }
      var menu = active.closest(".skr-header__submenu");
      if (!menu) return;
      var list = targets(menu);
      var i = list.indexOf(active);
      if (i < 0) return;
      e.preventDefault();
      var nextItem = list[i + (e.key === "ArrowDown" ? 1 : -1)];
      if (nextItem) nextItem.focus();
    });
  }

  function resetOnResize() {
    /* Ein anderes Format (Burger, schmales Fenster) kennt keine kurzen Menüs. */
    window.addEventListener("resize", function () {
      if (desktop()) return;
      header.querySelectorAll(".skr-header__submenu").forEach(reset);
    });
  }

  function closeSidesOnEntries() {
    /* Und beim Betreten eines gewöhnlichen Eintrags derselben Ebene: Wer von
       „Referenz" auf „Überblick" fährt, will das Untermenü nicht weiter sehen. */
    header.querySelectorAll(".skr-header__submenu > a").forEach(function (a) {
      a.addEventListener("mouseenter", function () {
        if (header.classList.contains("skr-header--compact")) return;
        if (window.matchMedia && window.matchMedia("(max-width: 600px)").matches) return;
        document.querySelectorAll(".skr-header__submenu--side[data-open]").forEach(function (open) {
          if (open.contains(a)) return;
          open.removeAttribute("data-open");
          var t = open.parentNode.querySelector(":scope > .skr-header__grouptoggle");
          if (t) t.setAttribute("aria-expanded", "false");
        });
      });
    });
  }

  function takeOverMenus() {
    /* UEBERNAHME AUF JEDER EBENE. Bisher gab es sie nur für die seitlichen Menüs der
       dritten Ebene; auf der ersten blieb ein geklicktes Menü neben dem überfahrenen
       stehen (gemessen: „Funktionsumfang" und „Design-System" gleichzeitig offen). */
    header.querySelectorAll("[data-skr-menu]").forEach(function (group) {
      var own = group.querySelector(":scope > .skr-header__submenu");
      if (!own) return;
      group.addEventListener("mouseenter", function () {
        if (header.classList.contains("skr-header--compact")) return;
        if (window.matchMedia && window.matchMedia("(max-width: 600px)").matches) return;
        document.querySelectorAll(".skr-header__submenu[data-open]").forEach(function (open) {
          if (open === own || open.contains(group)) return;
          open.removeAttribute("data-open");
          var t = open.parentNode.querySelector(":scope > .skr-header__grouptoggle");
          if (t) t.setAttribute("aria-expanded", "false");
        });
        releaseFocus(group);
        if (group.parentNode === nav) measureLevelTwo(own);
      });
      /* Per Tastatur oder Klick geöffnet: ebenso messen – aber nur beim Hineingehen,
         nicht bei jedem Fokuswechsel im Menü (das setzte den Lauf zurück). */
      if (group.parentNode === nav) {
        group.addEventListener("focusin", function (e) {
          if (e.relatedTarget && group.contains(e.relatedTarget)) return;
          if (pointerDown) return;
          measureLevelTwo(own);
        });
        var switches = group.querySelector(":scope > .skr-header__grouptoggle");
        if (switches) switches.addEventListener("click", function () {
          window.requestAnimationFrame(function () { measureLevelTwo(own); });
        });
      }
    });
  }

  function takeOverSides() {
    header.querySelectorAll(".skr-header__group--sub").forEach(function (g) {
      var menu = g.querySelector(".skr-header__submenu--side");
      if (!menu) return;
      /* EIN ANDERES MENUE UEBERNIMMT. Am Schreibtisch öffnet der Hover per CSS,
         ein Klick setzt zusätzlich `data-open` - und das bliebe stehen, während
         nebenan schon das nächste aufgeht. Beim Betreten einer Gruppe schließt
         deshalb alles, was weder sie selbst noch ein Vorfahr von ihr ist. */
      function takeOver() {
        /* NUR AM SCHREIBTISCH. Im Burger öffnet und schließt allein der Klick -
           dort ist die Maus kein Zeigegerät über einem Streifen, sondern fährt
           beim Scrollen über alles hinweg. Gemeldet: Ein Klick auf „Grundlagen"
           öffnete, das bloße Überfahren von „Referenz" schloss es wieder. */
        if (header.classList.contains("skr-header--compact")) return;
        if (window.matchMedia && window.matchMedia("(max-width: 600px)").matches) return;
        chooseSide(menu, g);
        document.querySelectorAll(".skr-header__submenu[data-open]").forEach(function (open) {
          if (open === menu || open.contains(g)) return;
          open.removeAttribute("data-open");
          var t = open.parentNode.querySelector(":scope > .skr-header__grouptoggle");
          if (t) t.setAttribute("aria-expanded", "false");
        });
        releaseFocus(g);
      }
      g.addEventListener("mouseenter", takeOver);
      /* PER FOKUS NUR BEIM HINEINGEHEN, NIE BEIM ZEIGERDRUCK. `chooseSide` misst das
         Menü neu und setzt es an den Anfang. Lief das seitliche Menü (Kapitel 8 der
         Architekturdoku), fokussierte der Mausdruck den Eintrag, und das Menü sprang
         zurück – zwischen Drücken und Loslassen; der Klick traf nichts. Dasselbe wie in
         der zweiten Ebene (siehe `pointerDown`). Ein Fokuswechsel innerhalb der Gruppe
         misst ebenfalls nicht neu, sonst setzte jeder Tab den Lauf zurück. */
      g.addEventListener("focusin", function (e) {
        if (pointerDown) return;
        if (e.relatedTarget && g.contains(e.relatedTarget)) return;
        takeOver();
      });
    });
  }

  function initNavMenus() {
    header = document.querySelector("[data-skr-header]");
    fit.attach(header);
    nav = header && header.querySelector(".skr-header__nav");
    if (!nav) return;
    followScroll();
    followFocus();
    followArrowKeys();
    resetOnResize();
    closeSidesOnEntries();
    takeOverMenus();
    takeOverSides();
  }

  core.initNavMenus = initNavMenus;
})();
