/* =============================================================================
   Skriptorium – Navigation der Kopfzeile
   -----------------------------------------------------------------------------
   Ein Teil des Seitenskripts (core.js): Burger ([data-skr-nav-toggle]) und Untermenüs
   ([data-skr-menu]). Die Rollen stehen in nav-roles.js, der Umbruch der Leiste in nav-wrap.js,
   Lage, Höhe und Bedienung der Aufklappmenüs am Schreibtisch in nav-menu-fit.js und nav-menus.js.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;

  /* --- Mobile Navigation --------------------------------------------------
     Der Burger klappt das per CSS (max-width) eingeklappte Nav auf/zu. Auf
     breiten Viewports ist der Burger ausgeblendet und das Nav ohnehin sichtbar;
     das Attribut [data-open] ist dort wirkungslos. */
  function closeAllNavs() {
    document.querySelectorAll("[data-skr-nav-toggle]").forEach(function (btn) {
      var t = document.querySelector(btn.getAttribute("data-skr-nav-toggle"));
      if (t) t.removeAttribute("data-open");
      btn.setAttribute("aria-expanded", "false");
    });
  }

  function initNavToggle() {
    var toggles = document.querySelectorAll("[data-skr-nav-toggle]");
    if (!toggles.length) return;

    toggles.forEach(function (btn) {
      var target = document.querySelector(btn.getAttribute("data-skr-nav-toggle"));
      if (!target) return;
      btn.setAttribute("aria-expanded", "false");
      if (target.id) btn.setAttribute("aria-controls", target.id);

      btn.addEventListener("click", function () {
        var open = target.toggleAttribute("data-open");
        btn.setAttribute("aria-expanded", open ? "true" : "false");
      });

      /* Klick auf einen Link schließt das Menü (Zielseite wird geladen). */
      target.addEventListener("click", function (e) {
        if (e.target.closest("a")) closeAllNavs();
      });
    });

    /* Escape schließt; Klick außerhalb des Headers schließt. */
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeAllNavs();
    });
    document.addEventListener("click", function (e) {
      if (!e.target.closest(".skr-header")) closeAllNavs();
    });
  }

  /* --- Header-Untermenü (Dropdown / im Burger aufklappbar) ----------------- */
  function closeAllMenus(except) {
    document.querySelectorAll(".skr-header__submenu[data-open]").forEach(function (s) {
      if (s === except) return;
      /* EIN ELTERNMENUE BLEIBT OFFEN. Seit es drei Ebenen gibt, liegt das Menü
         der dritten IN dem der zweiten - wer beim Öffnen stumpf alles schließt,
         zieht sich den Boden unter dem eigenen Menü weg. */
      if (except && s.contains(except)) return;
      s.removeAttribute("data-open");
      var t = s.parentNode.querySelector(".skr-header__grouptoggle");
      if (t) t.setAttribute("aria-expanded", "false");
    });
  }
  function initNavDropdown() {
    var groups = document.querySelectorAll("[data-skr-menu]");
    if (!groups.length) return;
    groups.forEach(function (group) {
      /* :scope - sonst griffe eine Gruppe der ersten Ebene nach dem Schalter
         einer verschachtelten und schöbe beide Ebenen mit einem Klick auf. */
      var toggle = group.querySelector(":scope > .skr-header__grouptoggle");
      var submenu = group.querySelector(":scope > .skr-header__submenu");
      if (!toggle || !submenu) return;
      toggle.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        var open = submenu.hasAttribute("data-open");
        closeAllMenus(submenu);
        if (open) {
          submenu.removeAttribute("data-open");
          toggle.setAttribute("aria-expanded", "false");
        } else {
          submenu.setAttribute("data-open", "");
          toggle.setAttribute("aria-expanded", "true");
        }
      });

      /* DER FOKUS OEFFNET DAS MENUE EBENFALLS - das macht das Stylesheet über
         `:focus-within`, damit man sich mit der Tabulatortaste hineinbewegen
         kann, ohne vorher zu klicken. Dann muss `aria-expanded` mitziehen:
         Sonst sagt eine Vorlesehilfe „zugeklappt“ über ein Menü, in dem der
         Fokus gerade steht. Nur wenn nicht ohnehin geklickt wurde - `data-open`
         hat Vorrang, sonst schlösse das Verlassen ein geklicktes Menü. */
      group.addEventListener("focusin", function () {
        if (!submenu.hasAttribute("data-open")) toggle.setAttribute("aria-expanded", "true");
      });
      group.addEventListener("focusout", function (e) {
        if (submenu.hasAttribute("data-open")) return;
        if (e.relatedTarget && group.contains(e.relatedTarget)) return;
        toggle.setAttribute("aria-expanded", "false");
      });
    });
    /* KLICK DANEBEN SCHLIESST - aber nur, was wirklich daneben liegt. Ein Klick
       im Menü der dritten Ebene liegt INNERHALB der Gruppe der ersten; wer hier
       pauschal alles schließt, macht das Untermenü unbedienbar. */
    document.addEventListener("click", function (e) {
      var inside = e.target.closest && e.target.closest("[data-skr-menu]");
      if (!inside) { closeAllMenus(); return; }
      document.querySelectorAll(".skr-header__submenu[data-open]").forEach(function (s) {
        if (s.contains(e.target)) return;
        s.removeAttribute("data-open");
        var t = s.parentNode.querySelector(".skr-header__grouptoggle");
        if (t) t.setAttribute("aria-expanded", "false");
      });
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeAllMenus();
    });
  }

  Object.assign(core, { initNavToggle: initNavToggle, initNavDropdown: initNavDropdown });
})();
