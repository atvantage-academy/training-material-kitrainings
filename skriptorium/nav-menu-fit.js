/* =============================================================================
   Skriptorium – Lage, Höhe und Lauf der Aufklappmenüs
   -----------------------------------------------------------------------------
   Ein Teil des Seitenskripts (core.js), nach nav-wrap.js: misst ein Aufklappmenü der Kopfzeile
   am Schreibtisch – Seite, Breite, Höhe –, begrenzt es auf seine Zeilen und lässt es über die
   Dreiecke laufen. Wann gemessen wird, bestimmt nav-menus.js (`core.menuFit`).
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;

  var glyph = core.glyph;
  var header = null;   /* gesetzt von `initNavMenus` (nav-menus.js) über `attach` */

  /* Seite des seitlichen Menüs. Beim Öffnen und beim Überfahren prüfen, ob
     rechts noch Platz ist; sonst nach links. */
  /* WELCHE SEITE. Nicht "rechts, außer es passt nicht" - sondern die Seite mit
     mehr Platz, falls rechts nicht reicht. Der Unterschied zeigt sich erst im
     Grenzfall: Ein Menü, das rechts um zehn Pixel überläuft, lief nach dem
     bloßen Umkippen links um zweihundert über (gemessen). */
  /* UND WENN ES AUF KEINER SEITE PASST, bricht es um. Lange Titel (etwa die der
     Architekturentscheidungen) machen ein Menü gut 700 px breit; bei 1000 px Fenster
     ragte es dann auf der Seite mit mehr Platz trotzdem heraus (gemessen: 250 px links).
     Dann bekommt es genau die Breite der größeren Seite, und die Einträge umbrechen. */
  function chooseSide(menu, group) {
    reset(menu);
    var needed = menu.offsetWidth;
    var g = group.getBoundingClientRect();
    var spaceRight = window.innerWidth - g.right - 8;
    var spaceLeft = g.left - 8;
    var links = needed > spaceRight && spaceLeft > spaceRight;
    if (links) menu.classList.add("skr-header__submenu--flip");
    var space = links ? spaceLeft : spaceRight;
    if (needed > space && space > 0) {
      menu.style.width = space + "px";
      menu.style.setProperty("--skr-submenu-wrap", "normal");
    }
    pin(menu, group, links);
    clamp(menu);
    chooseHeight(menu);
  }
  /* UND NACH UNTEN. Ein langes Menü (Kapitel 5 der Architekturdoku) ragte bei 900 px
     Fensterhöhe unten heraus; die letzten Einträge waren nicht zu erreichen. Erst
     rückt es nach oben, soweit Platz ist; reicht das nicht, läuft es wie ein Menü
     mit zu vielen Zeilen – mit Dreiecken, ohne Scrollbalken (`begrenzen`). */
  function chooseHeight(menu) {
    var bottom = window.innerHeight - 8;
    var r = menu.getBoundingClientRect();
    if (r.bottom <= bottom) return;
    var tall = Math.min(r.bottom - bottom, r.top - 8);
    if (tall > 0) {
      menu.style.marginTop = (parseFloat(getComputedStyle(menu).marginTop) - tall) + "px";
      r = menu.getBoundingClientRect();
    }
    if (r.bottom > bottom) clamp(menu, bottom - r.top);
  }

  /* --- Kurze Menüs ---------------------------------------------------------
     Ein Aufklappmenü zeigt höchstens so viele Zeilen, wie `--skr-menu-rows` des
     Themes oder `nav.menu.rows` der Unterlage (an der Kopfzeile `data-skr-menu-visible`)
     sagt. Jedes Ziel ist eine Zeile, die Überschrift eines eingebetteten Menüs ebenso;
     Trennstriche zählen nicht.
     Hat es mehr – oder passt es nicht ins Fenster –, wird es auf genau diese Höhe
     begrenzt, GEMESSEN an der ersten Zeile, die nicht mehr hineingehört, und bekommt
     oben und unten ein Dreieck. Zeigen auf ein Dreieck lässt es laufen; am Rand ist
     das Dreieck deaktiviert. Kein Scrollbalken: Die Dreiecke sagen, dass mehr da ist,
     und wo.

     EINE STELLE FUER BEIDE GRENZEN: die Zahl der Zeilen und das Fenster
     (`chooseHeight`) – `begrenzen` nimmt die kleinere. */
  var BASE_SPEED = 156; /* px/s bei `speed: 1.0` – eine Zeile (gut 40 px) in rund 0,26 s */
  var ROWS = ":scope > a, :scope > .skr-header__group > .skr-header__grouptoggle," +
               " :scope > .skr-header__set > .skr-header__setlabel, :scope > .skr-header__set > a";

  function desktop() {
    if (header.classList.contains("skr-header--compact")) return false;
    return !(window.matchMedia && window.matchMedia("(max-width: 600px)").matches);
  }
  /* Der Wert der Unterlage (`nav.menu`, an der Kopfzeile) geht vor, sonst gilt das Token des
     Themes (`--skr-menu-rows`, `--skr-menu-speed`) – gelesen bei jedem Öffnen, damit es dem
     gewählten Theme folgt. Er gilt, wie er dasteht: Das Schema verlangt ab 1, der Bau
     bricht sonst ab – das Skript setzt keine eigene Untergrenze. */
  function setting(attribute, token) {
    var own = header.getAttribute(attribute);
    return own !== null ? own : getComputedStyle(header).getPropertyValue(token).trim();
  }
  function visibleRows() {
    var n = parseInt(setting("data-skr-menu-visible", "--skr-menu-rows"), 10);
    return n > 0 ? n : 7;
  }
  function pace() {
    var t = parseFloat(setting("data-skr-menu-speed", "--skr-menu-speed"));
    return t > 0 ? t : 1;
  }
  function rowsOf(menu) { return menu.querySelectorAll(ROWS); }

  function arrow(menu, direction) {
    return menu.querySelector(":scope > .skr-header__scroll--" + direction);
  }

  /* Was die vorige Messung gesetzt hat, fällt weg – Seite, Breite, Höhe, Anheften. */
  function reset(menu) {
    menu.classList.remove("skr-header__submenu--flip");
    ["width", "--skr-submenu-wrap", "margin-top", "margin-left", "margin-right",
     "position", "top", "left", "right"].forEach(function (p) { menu.style.removeProperty(p); });
    runEnd(menu);
  }

  /* Kein Lauf mehr: Klasse, Höhe und Dreiecke weg. */
  function runEnd(menu) {
    halt(menu);
    menu.classList.remove("skr-header__submenu--scroll");
    menu.style.removeProperty("max-height");
    ["up", "down"].forEach(function (r) { var p = arrow(menu, r); if (p) p.remove(); });
    var group = menu.parentNode;
    if (group && group.classList) group.classList.remove("skr-header__group--scrollt");
  }

  function clamp(menu, viewport) {
    runEnd(menu);
    if (!desktop()) return;
    var lines = rowsOf(menu);
    var n = visibleRows();
    var upperBound = typeof viewport === "number" ? viewport : Infinity;
    if (lines.length <= n && menu.offsetHeight <= upperBound) return;

    var opened = document.createElement("span");
    var fromRoot = document.createElement("span");
    [[opened, "up"], [fromRoot, "down"]].forEach(function (x) {
      x[0].className = "skr-header__scroll skr-header__scroll--" + x[1];
      x[0].setAttribute("aria-hidden", "true");
      x[0].appendChild(glyph("caret-" + x[1]));
    });
    menu.classList.add("skr-header__submenu--scroll");
    menu.insertBefore(opened, menu.firstChild);
    menu.appendChild(fromRoot);
    /* Die Hover-Brücke des Menüs schneidet `overflow` ab; der Schalter übernimmt. */
    if (menu.parentNode && menu.parentNode.classList) menu.parentNode.classList.add("skr-header__group--scrollt");

    var height = Infinity;
    if (lines.length > n) {
      var top = menu.getBoundingClientRect().top;
      var border = parseFloat(getComputedStyle(menu).borderBottomWidth) || 0;
      height = lines[n].getBoundingClientRect().top - top + fromRoot.offsetHeight + border;
    }
    height = Math.min(height, upperBound);
    menu.style.maxHeight = Math.max(height, 0) + "px";
    menu.scrollTop = 0;
    if (menu.scrollHeight <= menu.clientHeight + 1) { runEnd(menu); return; }
    placeArrows(menu);

    [opened, fromRoot].forEach(function (p) {
      var direction = p === opened ? -1 : 1;
      p.addEventListener("mouseenter", function () { running(menu, direction); });
      p.addEventListener("mouseleave", function () { halt(menu); });
    });
  }

  function placeArrows(menu) {
    var opened = arrow(menu, "up"), fromRoot = arrow(menu, "down");
    if (!opened || !fromRoot) return;
    var max = menu.scrollHeight - menu.clientHeight;
    opened.setAttribute("aria-disabled", menu.scrollTop <= 0.5 ? "true" : "false");
    fromRoot.setAttribute("aria-disabled", menu.scrollTop >= max - 0.5 ? "true" : "false");
  }

  /* LAUFEN, solange der Zeiger auf dem Dreieck liegt. Ohne Bewegung
     (`prefers-reduced-motion`) springt es stattdessen zeilenweise im selben Takt. */
  function running(menu, direction) {
    halt(menu);
    var reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var lines = rowsOf(menu);
    var line = lines.length > 1 ? lines[1].getBoundingClientRect().top - lines[0].getBoundingClientRect().top : 40;
    if (reducedMotion) {
      var step = function () { menu.scrollTop += direction * line; placeArrows(menu); };
      step();
      menu._avdRun = { beat: window.setInterval(step, (line / BASE_SPEED) * 1000 / pace()) };
      return;
    }
    var run = { pos: menu.scrollTop, last: null };
    menu._avdRun = run;
    var frame = function (now) {
      if (menu._avdRun !== run) return;
      if (run.last !== null) {
        run.pos += direction * BASE_SPEED * pace() * (now - run.last) / 1000;
        var max = menu.scrollHeight - menu.clientHeight;
        run.pos = Math.max(0, Math.min(max, run.pos));
        menu.scrollTop = run.pos;
        placeArrows(menu);
        if (run.pos <= 0 || run.pos >= max) { halt(menu); return; }
      }
      run.last = now;
      run.frame = window.requestAnimationFrame(frame);
    };
    run.frame = window.requestAnimationFrame(frame);
  }
  function halt(menu) {
    var run = menu._avdRun;
    if (!run) return;
    if (run.frame) window.cancelAnimationFrame(run.frame);
    if (run.beat) window.clearInterval(run.beat);
    menu._avdRun = null;
  }

  /* SEITLICHE MENUES EINES SCROLLENDEN MENUES. Ein Menü mit `overflow` schneidet alles
     ab, dessen Bezugsrahmen in ihm liegt – auch das seitliche Menü der dritten Ebene,
     das neben ihm stehen soll. Deshalb hängt es dann am Fenster (`position: fixed`)
     und wird an seiner Gruppe ausgerichtet; läuft das Menü, läuft es mit. Ein
     offenes Menü der zweiten Ebene hat keinen `transform` (siehe die Einblendung) –
     sonst wäre es selbst der Bezugsrahmen und schnitte wieder ab. */
  function pin(menu, group, links) {
    var parent = group.parentNode;
    if (!parent || !parent.classList.contains("skr-header__submenu--scroll")) return;
    var g = group.getBoundingClientRect();
    menu.style.position = "fixed";
    menu.style.top = g.top + "px";
    if (links) {
      menu.style.left = "auto";
      menu.style.right = (window.innerWidth - g.left) + "px";
    } else {
      menu.style.left = g.right + "px";
      menu.style.right = "auto";
    }
  }
  function followSides(menu) {
    menu.querySelectorAll(":scope > .skr-header__group--sub").forEach(function (g) {
      var page = g.querySelector(":scope > .skr-header__submenu--side");
      if (page && getComputedStyle(page).display !== "none") chooseSide(page, g);
    });
  }

  /* Menü der zweiten Ebene: beim Öffnen messen. */
  function measureLevelTwo(menu) {
    runEnd(menu);
    menu.style.removeProperty("margin-left");
    if (!desktop()) return;
    if (getComputedStyle(menu).display === "none") return;
    /* NICHT UEBER DEN RECHTEN RAND. Das Menü steht bündig unter seiner Gruppe; die
       Gruppe ganz rechts in der Leiste schob es bei 960 px rund 12 px aus dem Fenster
       (gemessen). Dann rückt es nach links, höchstens bis an den linken Rand. */
    var r = menu.getBoundingClientRect();
    var over = r.right - (window.innerWidth - 8);
    if (over > 0) menu.style.marginLeft = -Math.min(over, Math.max(r.left - 8, 0)) + "px";
    clamp(menu, window.innerHeight - 8 - menu.getBoundingClientRect().top);
  }

  /* EIN FOKUSSIERTER EINTRAG STEHT IMMER ZWISCHEN DEN DREIECKEN – ob er per Tab oder
     per Pfeiltaste dorthin kam. Gerechnet statt `scrollIntoView`: Das kennt die
     klebenden Dreiecke nicht und schöbe den Eintrag darunter. */
  function intoView(el) {
    var menu = el.closest && el.closest(".skr-header__submenu--scroll");
    if (!menu) return;
    var opened = arrow(menu, "up"), fromRoot = arrow(menu, "down");
    if (!opened || !fromRoot) return;
    var a = el.getBoundingClientRect();
    var top = opened.getBoundingClientRect().bottom, bottom = fromRoot.getBoundingClientRect().top;
    if (a.top < top) menu.scrollTop -= top - a.top;
    else if (a.bottom > bottom) menu.scrollTop += a.bottom - bottom;
    placeArrows(menu);
  }

  core.menuFit = {
    attach: function (h) { header = h; },
    desktop: desktop, reset: reset, rowsOf: rowsOf, placeArrows: placeArrows, followSides: followSides,
    chooseSide: chooseSide, measureLevelTwo: measureLevelTwo, intoView: intoView
  };
})();
