/* =============================================================================
   Skriptorium – Reiter (`skr-tabs`): zu schmale Leiste
   -----------------------------------------------------------------------------
   Zweiter Teil des Skripts des Bausteins `tabs` der eingebauten Extension (`scripts` in
   skriptorium.extension.yml: tabs-bar.js, tabs-overflow.js, tabs.js). Reicht die Breite
   nicht, rollt die Leiste mit Pfeilen links und rechts oder klappt hinter einen Burger
   (`skr-tabs--menu`); tabs.js holt das über `skr._core.shared("tabs-overflow")`.
   ============================================================================= */
(function () {
  "use strict";

  var core = window.skr && window.skr._core;
  if (!core) return;   /* ohne das Seitenskript bleibt das Markup, wie es ist */

  var T = core.texts({
    de: { more: "Weitere Reiter", back: "Vorige Reiter zeigen", forward: "Weitere Reiter zeigen" },
    en: { more: "More tabs", back: "Show previous tabs", forward: "Show more tabs" }
  });

  function createArrows(bar, index) {
    /* PFEILE LINKS UND RECHTS, nur solange in ihre Richtung etwas verdeckt
       ist. Eine waagerechte Rollleiste allein wird übersehen; der Pfeil
       sagt, dass es weitergeht, und schiebt auf Klick um fast eine Breite.
       Auch auf Touch-Geräten - Wischen geht zusätzlich, aber dass man
       wischen kann, sieht man der Leiste nicht an.
       AUS DER TAB-REIHENFOLGE: Mit der Tastatur wählen die Pfeiltasten in
       der Leiste, und der gewählte Reiter rollt von selbst in den Blick;
       zwei Tab-Stopps mehr je Streifen brächten nichts. */
    var arrow = function (where, variant, name, label) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "skr-tool skr-tabs__scroll " + variant;
      button.tabIndex = -1;
      button.hidden = true;
      button.setAttribute("aria-label", label);
      button.setAttribute("aria-controls", bar.id || (bar.id = "skr-tabs-bar-" + index));
      button.appendChild(core.glyph(name));
      button.addEventListener("click", function () {
        var step = Math.max(bar.clientWidth * 0.8, 40) * (where === "back" ? -1 : 1);
        var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        bar.scrollBy({ left: step, behavior: calm ? "auto" : "smooth" });
      });
      return button;
    };
    return {
      back: arrow("back", "skr-tabs__scroll--back", "chevron-left", T.back),
      forward: arrow("forward", "skr-tabs__scroll--forward", "chevron-right", T.forward)
    };
  }

  function createMore(bar, index) {
    var more = document.createElement("button");
    more.type = "button";
    more.className = "skr-tool skr-tabs__more";
    more.setAttribute("aria-expanded", "false");
    more.setAttribute("aria-controls", bar.id || (bar.id = "skr-tabs-bar-" + index));
    more.setAttribute("aria-label", T.more);
    more.appendChild(core.glyph("menu"));
    return more;
  }

  /* --- `--menu` zu schmal? Dann nur der gewählte Reiter ---------------
     GEMESSEN, NICHT GERATEN: Wie viel Platz die Leiste braucht, hängt an
     Anzahl UND Länge der Beschriftungen; eine feste Pixelgrenze wäre bei
     zwei kurzen Reitern zu früh und bei sechs langen zu spät.

     Gemessen wird im NICHT zusammengeklappten Zustand - sonst misst man das
     Ergebnis der eigenen Entscheidung und bleibt für immer kompakt. */
  function foldIntoMenu(box, bar, more, panels, buttons) {
    function closeMenu() {
      box.classList.remove("skr-tabs--menu-open");
      more.setAttribute("aria-expanded", "false");
    }

    function measure() {
      var wasOpen = box.classList.contains("skr-tabs--menu-open");
      box.classList.remove("skr-tabs--compact", "skr-tabs--menu-open");
      var tooNarrow = bar.scrollWidth > bar.clientWidth + 1;
      if (tooNarrow) {
        box.classList.add("skr-tabs--compact");
        if (wasOpen) { box.classList.add("skr-tabs--menu-open"); }
      } else {
        closeMenu();
      }
    }

    more.addEventListener("click", function () {
      var open = box.classList.toggle("skr-tabs--menu-open");
      more.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) {
        var selected = buttons[panels.findIndex(function (p) { return p.open; })];
        if (selected) { selected.focus(); }
      }
    });
    /* Eine Wahl beendet das Menü - sonst bliebe die Liste über dem
       Inhalt stehen, den sie gerade gewechselt hat. */
    bar.addEventListener("click", closeMenu);
    /* Escape schließt, wie jedes Aufklappmenü. Der Fokus geht zurück auf
       den Knopf, der es geöffnet hat - sonst steht er im Nichts. */
    box.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      if (!box.classList.contains("skr-tabs--menu-open")) return;
      closeMenu();
      more.focus();
    });
    if (window.ResizeObserver) {
      var scheduled = false;
      new ResizeObserver(function () {
        if (scheduled) return;
        scheduled = true;
        requestAnimationFrame(function () { scheduled = false; measure(); });
      }).observe(box);
    } else {
      core.whileConnected(window, "resize", box, measure);
    }
    return measure;
  }

  function rollTabs(box, bar, frame, scrolls, panels, buttons) {
    /* --- Rollende Leiste: Pfeile nachführen, Wahl in den Blick -------------
       Ob ein Pfeil gebraucht wird, sagt die Lage der Leiste, nicht die
       Fensterbreite: neu gemessen nach jedem Rollen und jeder Größenänderung.
       PLATZ FUER BEIDE PFEILE, SOLANGE DIE LEISTE UEBERLAEUFT (`--overflow`):
       Der Pfeil ohne Richtung ist nur unsichtbar. Nahme er keinen Platz, änderte
       jedes Rollen bis an ein Ende die Breite der Leiste - und mit ihr, was zu
       sehen ist. Ob sie überläuft, misst der Inhalt gegen den Rahmen, nicht
       gegen die Leiste: Die wird erst durch die Pfeile schmaler. */
    function arrows() {
      box.classList.toggle("skr-tabs--overflow", bar.scrollWidth > frame.clientWidth + 1);
      var max = bar.scrollWidth - bar.clientWidth;
      scrolls.back.hidden = !(bar.scrollLeft > 1);
      scrolls.forward.hidden = !(bar.scrollLeft < max - 1);
    }

    /* DER GEWAEHLTE REITER STEHT IM BLICK - beim Laden und bei jedem Wechsel,
       ob per Klick, Pfeiltaste, Gruppe oder tiefem Verweis. Gerollt wird nur
       die Leiste, nicht die Seite: `scrollIntoView` schöbe auch senkrecht.
       Der Innenabstand der Leiste zählt mit - sonst stünde der erste Reiter
       um ihn eingerückt, und der Pfeil zurück zeigte auf nichts. Ist ein
       Reiter breiter als die Leiste, zählt sein Anfang. */
    function reveal() {
      var i = panels.findIndex(function (p) { return p.open; });
      if (i === -1 || !buttons[i]) return;
      arrows();   /* erst die Pfeile setzen: sie bestimmen, wie breit die Leiste ist */
      var style = getComputedStyle(bar);
      var edge = bar.getBoundingClientRect();
      var start = edge.left + (parseFloat(style.paddingLeft) || 0);
      var end = edge.right - (parseFloat(style.paddingRight) || 0);
      var tab = buttons[i].getBoundingClientRect();
      /* Erster und letzter Reiter: genau an den Rand. Gerechnet über die Kanten
         landete die Leiste je nach Schrift Bruchteile eines Pixels davor - und
         der Pfeil in diese Richtung bliebe stehen, obwohl nichts mehr kommt. */
      if (i === 0) { bar.scrollLeft = 0; }
      else if (i === buttons.length - 1) { bar.scrollLeft = bar.scrollWidth; }
      else if (tab.left < start || tab.width > end - start) { bar.scrollLeft -= start - tab.left; }
      else if (tab.right > end) { bar.scrollLeft += tab.right - end; }
      arrows();
    }

    bar.addEventListener("scroll", arrows, { passive: true });
    /* Beobachtet werden der Rahmen und die Reiter, nicht die Leiste. Der
       Rahmen ändert seine Breite nur von außen - Fenster, ein Pop-up, das
       aufgeht -, die Reiter ihre, wenn eine Schrift nachlädt. Die Leiste
       dagegen wird auch durch die Pfeile schmaler; sie zu beobachten,
       ließe jedes Rollen an ein Ende zur Wahl zurückspringen. */
    if (window.ResizeObserver) {
      var pending = false;
      var watch = new ResizeObserver(function () {
        if (pending) return;
        pending = true;
        requestAnimationFrame(function () { pending = false; reveal(); });
      });
      watch.observe(frame);
      buttons.forEach(function (button) { watch.observe(button); });
    } else {
      core.whileConnected(window, "resize", box, reveal);
    }
    return reveal;
  }

  core.share("tabs-overflow", {
    createArrows: createArrows, createMore: createMore, foldIntoMenu: foldIntoMenu, rollTabs: rollTabs
  });
})();
