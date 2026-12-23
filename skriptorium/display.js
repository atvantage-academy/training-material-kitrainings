/* =============================================================================
   Skriptorium – Darstellung
   -----------------------------------------------------------------------------
   Ein Teil des Seitenskripts (core.js): Farbschema ([data-skr-scheme-toggle]) und Themes zur
   Wahl ([data-skr-themes]). Bilder vergrößern steht in zoom.js, scrollende Bereiche in
   scroll-areas.js.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;

  var each = core.each, whileConnected = core.whileConnected;

  /* --- Farbschema ----------------------------------------------------------
     GILT IST, WAS MAN SIEHT: die ausdrückliche Wahl am <html>, sonst die
     Systemeinstellung. Nur das Attribut zu lesen hieß bei dunklem System ohne
     Wahl: Der erste Klick setzte `dark` – also das, was ohnehin galt – und der
     Umschalter tat sichtbar nichts.

     DER ZUSTAND STEHT AM KNOPF (`aria-pressed` = dunkel gilt), nicht nur in der
     Farbe der Seite. Er folgt auch einem Wechsel der Systemeinstellung, solange
     keine Wahl gespeichert ist.

     Die gespeicherte Wahl setzt bereits ein Inline-Skript im <head>
     (skriptorium/layouts/_partials/skriptorium/head.html), bevor die Seite gemalt wird. Hier wird
     sie trotzdem noch einmal gelesen: für Seiten ohne dieses Include, etwa die
     eigenständigen Vorlagen. */
  /* Der Weg, den Schalter UND Client-API nehmen: `choose("dark" | "light" | null)`,
     null heißt Systemeinstellung. Gesetzt von `initSchemeToggle`. */
  var ColorScheme = { choose: null };

  /* Einmal je Seite das Schema und sein Weg (`ColorScheme.choose`), je Knopf – auch einem
     ausgetauschten (`scope`) – der Klick. */
  var schemeSystem = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  function currentScheme() {
    var chosen = document.documentElement.getAttribute("data-skr-scheme");
    if (chosen === "dark" || chosen === "light") return chosen;
    return schemeSystem && schemeSystem.matches ? "dark" : "light";
  }
  function syncScheme() {
    var dark = currentScheme() === "dark" ? "true" : "false";
    document.querySelectorAll("[data-skr-scheme-toggle]").forEach(function (btn) { btn.setAttribute("aria-pressed", dark); });
  }
  function initSchemeToggle(scope) {
    var root = document.documentElement;
    if (!scope) {
      var saved = window.skr.storage.get("skr-scheme");
      if (saved === "dark" || saved === "light") root.setAttribute("data-skr-scheme", saved);
      ColorScheme.choose = function (choice) {
        if (choice) root.setAttribute("data-skr-scheme", choice);
        else root.removeAttribute("data-skr-scheme");
        window.skr.storage.set("skr-scheme", choice || null);
        syncScheme();
      };
      if (schemeSystem && schemeSystem.addEventListener) schemeSystem.addEventListener("change", syncScheme);
    }
    each("[data-skr-scheme-toggle]", scope, "scheme", function (btn) {
      btn.addEventListener("click", function () {
        ColorScheme.choose(currentScheme() === "dark" ? "light" : "dark");
      });
    });
    syncScheme();
  }

  /* --- Themes zur Wahl -----------------------------------------------------
     Bietet die Unterlage mehrere Themes an, nennt sie `<meta name="skr-themes">` (das erste
     ist der Standard). Das gewählte steht als `data-skr-theme` am <html> – ohne Attribut gilt
     das erste – und im Browser unter `skr-theme`; skr.js setzt es vor dem ersten Malen. Die
     Stylesheets jedes Themes gelten nur unter ihm, die Teile seiner Marke blendet themes.css
     ein und aus – umgeschaltet wird allein am Attribut.

     DER WEG, den Menü UND Client-API nehmen: `ThemeChoice.choose(name)`. Ein Wechsel meldet
     sich mit `skr-themechange` am window; das Theme liest `skr.theme()`. */
  var ThemeChoice = { choose: null };

  function themeNames() {
    var m = document.querySelector('meta[name="skr-themes"]');
    return m ? (m.getAttribute("content") || "").split(/\s+/).filter(Boolean) : [];
  }

  function currentTheme() {
    var names = themeNames();
    var set = document.documentElement.getAttribute("data-skr-theme");
    return names.indexOf(set) >= 0 ? set : names[0];
  }

  /* FARBFELDER: Akzent und Grund jedes Themes in beiden Farbschemata, gemessen an einer
     unsichtbaren Probe – das Attribut wechselt nur für die Messung, in derselben Aufgabe, und
     ist danach wie zuvor; gemalt wird dazwischen nicht. */
  function measureSwatches(menu) {
    var root = document.documentElement;
    var theme = root.getAttribute("data-skr-theme");
    var scheme = root.getAttribute("data-skr-scheme");
    var probe = document.createElement("span");
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;visibility:hidden;transition:none;" +
      "color:var(--skr-color-accent);background-color:var(--skr-color-bg)";
    document.body.appendChild(probe);
    try {
      menu.querySelectorAll("[data-skr-theme-choice]").forEach(function (item) {
        root.setAttribute("data-skr-theme", item.getAttribute("data-skr-theme-choice"));
        item.querySelectorAll("[data-skr-swatch]").forEach(function (swatch) {
          root.setAttribute("data-skr-scheme", swatch.getAttribute("data-skr-swatch"));
          var c = getComputedStyle(probe);
          swatch.style.backgroundColor = c.color;
          swatch.style.setProperty("--skr-swatch-ground", c.backgroundColor);
        });
      });
    } finally {
      if (theme === null) root.removeAttribute("data-skr-theme"); else root.setAttribute("data-skr-theme", theme);
      if (scheme === null) root.removeAttribute("data-skr-scheme"); else root.setAttribute("data-skr-scheme", scheme);
      probe.remove();
    }
  }

  function initThemeChoice(scope) {
    var names = themeNames();
    if (names.length < 2) return;
    var root = document.documentElement;
    function sync() {
      var current = currentTheme();
      document.querySelectorAll("[data-skr-theme-choice]").forEach(function (item) {
        item.setAttribute("aria-checked", item.getAttribute("data-skr-theme-choice") === current ? "true" : "false");
      });
    }
    ThemeChoice.choose = function (name) {
      if (name === currentTheme()) return;
      root.setAttribute("data-skr-theme", name);
      window.skr.storage.set("skr-theme", name);
      sync();
      window.dispatchEvent(new CustomEvent("skr-themechange"));
    };
    each("[data-skr-themes]", scope, "themes", function (menu) {
      var button = menu.querySelector(".skr-tool--themes");
      var list = menu.querySelector(".skr-themes__list");
      var items = Array.prototype.slice.call(list.querySelectorAll("[data-skr-theme-choice]"));
      var measured = false;
      function close(focus) {
        if (list.hidden) return;
        list.hidden = true;
        button.setAttribute("aria-expanded", "false");
        if (focus) button.focus();
      }
      function open() {
        if (!measured) { measureSwatches(list); measured = true; }
        list.hidden = false;
        button.setAttribute("aria-expanded", "true");
        var checked = list.querySelector('[aria-checked="true"]') || items[0];
        if (checked) checked.focus();
      }
      button.addEventListener("click", function () { if (list.hidden) open(); else close(true); });
      items.forEach(function (item) {
        item.addEventListener("click", function () {
          ThemeChoice.choose(item.getAttribute("data-skr-theme-choice"));
          close(true);
        });
      });
      list.addEventListener("keydown", function (e) {
        var i = items.indexOf(document.activeElement);
        if (e.key === "Escape") { e.preventDefault(); close(true); }
        else if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length].focus(); }
        else if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
        else if (e.key === "Home") { e.preventDefault(); items[0].focus(); }
        else if (e.key === "End") { e.preventDefault(); items[items.length - 1].focus(); }
        else if (e.key === "Tab") close(false);
      });
      whileConnected(document, "click", menu, function (e) { if (!menu.contains(e.target)) close(false); });
    });
    sync();
  }

  Object.assign(core, {
    ColorScheme: ColorScheme, ThemeChoice: ThemeChoice, themeNames: themeNames, currentTheme: currentTheme,
    initSchemeToggle: initSchemeToggle, initThemeChoice: initThemeChoice
  });
})();
