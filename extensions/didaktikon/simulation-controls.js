/* =============================================================================
   Simulation: die Bedienung – `skr.ext.didaktikon.simulationControls`
   -----------------------------------------------------------------------------
   Tasten und Tempo-Menü. Nimmt Eingaben an und gibt sie an die Steuerung weiter; was sie
   bewirken, entscheidet simulation.js. Nur für simulation.js.

     controls.menu(el, steuerung)   das Tempo-Menü bedienbar machen
     controls.keys(steuerung)       die Tasten der Simulation auf der ganzen Seite

   `steuerung` ist das Objekt, das simulation.js dafür bereitstellt: menuOpen, showMenu,
   closeMenu, chooseSpeed, next, prev, last, toggle, reset, capture, overview, letterT, escape,
   scenario.
   ============================================================================= */
(function () {
  "use strict";

  var SPEED = "[data-skr-didaktikon-simulation-speed-value]";

  function entryKeys(entries, i, c) {
    return function (e) {
      var target = null;
      if (e.key === "ArrowDown") target = entries[(i + 1) % entries.length];
      else if (e.key === "ArrowUp") target = entries[(i - 1 + entries.length) % entries.length];
      else if (e.key === "Home") target = entries[0];
      else if (e.key === "End") target = entries[entries.length - 1];
      else if (e.key === "Escape") { c.closeMenu(true); e.preventDefault(); return; }
      else return;
      if (target) { target.focus(); e.preventDefault(); }
    };
  }

  /* --- Tempo-Menü ------------------------------------------------------------
     Es schließt bei Auswahl, bei Escape, beim Klick daneben und beim Verlassen per Tabulator –
     ein Menü, das offen stehen bleibt, verdeckt die Bühne. */
  function menu(el, c) {
    if (!el.speed || !el.tempoMenu) return;
    var entries = Array.prototype.slice.call(el.tempoMenu.querySelectorAll(SPEED));
    el.speed.addEventListener("click", function (e) {
      e.stopPropagation();
      c.showMenu(!c.menuOpen());
    });
    entries.forEach(function (b, i) {
      b.addEventListener("click", function () { c.chooseSpeed(b.getAttribute("data-skr-didaktikon-simulation-speed-value")); });
      b.addEventListener("keydown", entryKeys(entries, i, c));
    });
    function outside(e) {
      if (!c.menuOpen()) return;
      if (el.playGroup && el.playGroup.contains(e.target)) return;
      c.closeMenu(false);
    }
    document.addEventListener("click", outside);
    document.addEventListener("focusin", outside);
  }

  function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
  }

  /* Tasten, die immer wirken; die übrigen hängen am Zustand (`press`). */
  function plain(c) {
    return {
      ArrowRight: c.next, PageDown: c.next,
      ArrowLeft: c.prev, PageUp: c.prev,
      " ": c.toggle, Home: c.reset, End: c.last,
      r: c.reset, R: c.reset,
      c: c.capture, C: c.capture,
      // T gehört im Capture-Modus der Einblendung, sonst dem Tempo-Menü (simulation.js).
      t: c.letterT, T: c.letterT,
      f: fullscreen, F: fullscreen
    };
  }

  /* `0` zur Übersicht und Escape aus dem Capture-Modus nur, wo es sie gibt; Ziffern 1–9 springen
     in das jeweilige Szenario – wie in der eigenständigen Vorlage, damit der Griff derselbe
     bleibt. Liefert, ob die Taste etwas getan hat. */
  function press(c, key) {
    if (key === "0") return c.overview();
    if (key === "Escape") return c.escape();
    if (/^[1-9]$/.test(key)) return c.scenario(Number(key) - 1);
    return false;
  }

  function typing(t) {
    return !!(t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)));
  }

  function keys(c) {
    var map = plain(c);
    document.addEventListener("keydown", function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
      // Solange das Tempo-Menü offen ist, gehören die Tasten ihm (Pfeile, Enter, Escape). Sonst
      // blätterte ein Pfeiltastendruck die Simulation weiter, während der Blick im Menü liegt.
      if (c.menuOpen()) {
        if (e.key === "Escape") { c.closeMenu(true); e.preventDefault(); }
        return;
      }
      if (Object.prototype.hasOwnProperty.call(map, e.key)) { map[e.key](); e.preventDefault(); return; }
      if (press(c, e.key)) e.preventDefault();
    });
  }

  window.skr.ext.register("didaktikon", function () {
    return { simulationControls: Object.freeze({ menu: menu, keys: keys }) };
  });
})();
