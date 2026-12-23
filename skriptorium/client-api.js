/* =============================================================================
   Skriptorium – Client-API `skr` (= `skriptorium`)
   -----------------------------------------------------------------------------
   Ein Teil des Seitenskripts (core.js), nach client-pages.js: Bauauskunft und Steuerung –
   Farbschema, Theme, Suche, QR-Code, ruhiger Zustand, die Layouts der Seite. `init` in
   client.js hängt sie an `skr` (`core.initClientApi`).
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;

  var pageBlock = core.pageBlock, pages = core.pages, freeze = pages.freeze;
  var pageInfo = pages.pageInfo, navigation = pages.navigation, goTo = pages.goTo, currentPage = pages.currentPage;

  /* --- Client-API `skr` (= `skriptorium`) ------------------------------------
     Für die Fehleranalyse am Endprodukt und für schmale Steuerung von außen
     (Konsole, Automatisierung, Screenshots). EXPERIMENTELL bis auf `buildInfo` und
     Kennung, Sprache und Adresse aus `currentPage` und `findPage` (skriptorium#984):
     Die Steuerung darf sich mit einer Minor ändern. Der Namensraum, das Register der
     Extensions (`skr.ext`) und die Schranke für `client_api` stehen in skr.js.

     JEDE STEUERUNG NIMMT DEN WEG DER OBERFLAECHE. Das Farbschema geht über
     denselben Weg wie der Schalter, die Suche über ihren Schalter und ihr Feld,
     die Präsentation über die Folienadresse `#/n` und ihre Knöpfe. Sonst
     steuerte die API etwas anderes, als ein Mensch erlebt.

     `buildInfo` liest den Datenblock, den der Bau in den <head> schreibt
     (build-info.html), dazu die Effekte der Seite vom <html>. Nur lesbar. */
  function buildInfo() {
    var data = {};
    var block = document.getElementById("skr-build-info");
    if (block) { try { data = JSON.parse(block.textContent) || {}; } catch (e) { data = {}; } }
    var fx = document.documentElement.getAttribute("data-skr-effects") || "";
    return freeze({
      skriptorium: data.skriptorium || null,
      theme: data.theme || null,
      audience: data.audience === undefined ? null : data.audience,
      languages: data.languages || [],
      themes: data.themes || [],
      themeOptions: data.themeOptions || (data.theme ? [data.theme] : []),
      extensions: data.extensions || [],
      internal: data.internal === true,
      effects: fx.split(/\s+/).filter(Boolean)
    });
  }

  /* Die Themes der Unterlage – mit einer Auswahl die angebotenen, das erste ist der Standard;
     sonst das eine. Je Aufruf eine neue Liste. */
  function themes() {
    var names = core.themeNames();
    return names.length ? names : buildInfo().themeOptions.slice();
  }

  /* Das Theme lesen oder setzen – beim Namen, wie `themes()` es nennt. Ein Name, den die
     Unterlage nicht anbietet, ändert nichts und wirft. */
  function theme(name) {
    var names = themes();
    if (arguments.length === 0) return core.currentTheme() || names[0] || null;
    if (names.indexOf(name) < 0) {
      throw new RangeError('skr.theme: "' + name + '" wird nicht angeboten – angeboten: ' + names.join(", "));
    }
    if (core.ThemeChoice.choose) core.ThemeChoice.choose(name);
    return name;
  }

  function colorScheme(choice) {
    var root = document.documentElement;
    if (arguments.length === 0) {
      var set = root.getAttribute("data-skr-scheme");
      return set === "dark" || set === "light" ? set : "auto";
    }
    if (choice !== "dark" && choice !== "light" && choice !== "auto") {
      throw new TypeError('skr.colorScheme: "dark", "light" oder "auto" erwartet');
    }
    if (core.ColorScheme.choose) core.ColorScheme.choose(choice === "auto" ? null : choice);
    return choice;
  }

  /* Öffnet die Suche (wie ihr Schalter) und setzt den Begriff (wie Tippen).
     false, wenn die Seite keine Suche hat. */
  function search(term) {
    var root = document.querySelector("[data-skr-search]");
    var dialog = root && root.querySelector("dialog");
    var switches = root && root.querySelector("[data-skr-search-toggle]");
    if (!dialog || !switches) return false;
    if (!dialog.open) switches.click();
    var field = dialog.querySelector("input");
    if (field && term !== undefined && term !== null) {
      field.value = String(term);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    }
    return true;
  }

  /* DIE LAYOUTS DER SEITE ALS OBJEKTE (experimentell): je Layout der Kette am <body>
     (`data-skr-layouts`, das eigene zuerst) ein Objekt mit den Methoden, die sein Skript mit
     `skr.layouts.define` angemeldet hat (skr.js); sein Prototyp ist das Objekt des Layouts, von
     dem es erbt, das entfernteste erbt von Object.prototype. So steht close() der Bühne an der
     Präsentation wie am Layout einer Extension, das von ihr erbt, und ein Erbe überschreibt eine
     Methode, indem er sie selbst anmeldet. Das eigene Layout (`leaf`) trägt dazu seinen Namen,
     die Kette und `is(name)`. Alle Objekte sind eingefroren; ein Layout ohne Anmeldung ist ein
     leeres Glied der Kette. */
  function layoutChain() {
    var chain = (document.body.getAttribute("data-skr-layouts") || "").split(/\s+/).filter(Boolean);
    var defs = window.skr._layouts(), objects = {}, proto = Object.prototype;
    chain.slice().reverse().forEach(function (n) {
      var o = Object.create(proto);
      Object.keys(defs[n] || {}).forEach(function (k) { Object.defineProperty(o, k, { value: defs[n][k], enumerable: true }); });
      objects[n] = proto = o;
    });
    var leaf = chain.length ? objects[chain[0]] : null;
    if (leaf) {
      Object.defineProperties(leaf, {
        name: { value: chain[0], enumerable: true },
        chain: { value: Object.freeze(chain.slice()), enumerable: true },
        is: { value: function (n) { return chain.indexOf(n) >= 0; } }
      });
    }
    Object.keys(objects).forEach(function (n) { Object.freeze(objects[n]); });
    return {
      leaf: leaf,
      has: function (n) { return chain.indexOf(n) >= 0; },
      get: function (n) { return Object.prototype.hasOwnProperty.call(objects, n) ? objects[n] : null; }
    };
  }

  /* RUHIGER ZUSTAND für Screenshots: keine Animationen und Übergänge
     (components.css, `[data-skr-motion-frozen]`), danach warten, bis Schriften und
     Bilder da sind und zwei Bilder gemalt wurden. `freezeMotion(false)` gibt frei. */
  function freezeMotion(on) {
    var root = document.documentElement;
    if (on === false) { root.removeAttribute("data-skr-motion-frozen"); return Promise.resolve(); }
    root.setAttribute("data-skr-motion-frozen", "");
    var fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    var images = Array.prototype.map.call(document.images, function (img) {
      return img.decode ? img.decode().catch(function () {}) : Promise.resolve();
    });
    return Promise.all([fonts].concat(images)).then(function () {
      return new Promise(function (finished) {
        window.requestAnimationFrame(function () { window.requestAnimationFrame(function () { finished(); }); });
      });
    });
  }

  /* Öffnet das Popup des QR-Codes wie ein Klick auf den Knopf; `qrCode(false)`
     schließt es. false, wenn die Seite keinen QR-Code hat (oder er noch nicht
     fertig ist). */
  function qrCode(on) {
    if (on === false) return core.QrPopup.close ? core.QrPopup.close() : false;
    return core.QrPopup.open ? core.QrPopup.open() : false;
  }

  /* SCHALTER `client_api` (skr.js): `off` – keine Bauauskunft, keine Steuerung;
     `readonly` – Steuerndes wirft über `skr._guard`; `full` – alles. */
  function initClientApi() {
    var skr = window.skr;
    if (!skr) return;
    /* STABIL UND IMMER DA (skriptorium#984): die aktuelle Seite und die Auflösung einer
       Kennung in ihre Adresse – unabhängig vom Schalter. Der Kern liest die aktuelle Seite neu,
       nachdem die Vorschau Inhalt ausgetauscht hat – Titel, Beschreibung, Dauer und Themen
       dürfen sich dabei ändern. */
    if (!("currentPage" in skr)) {
      Object.defineProperty(skr, "findPage", { value: pageInfo, enumerable: true });
      Object.defineProperty(skr, "currentPage", { get: currentPage, enumerable: true });
    }
    if (!document.getElementById("skr-build-info") || skr._mode() === "off" || "buildInfo" in skr) return;
    var g = skr._guard;
    /* Die Layouts: `skr.layout` ist das eigene, `skr.stage` und `skr.presentation` dasselbe
       Objekt, wenn die Kette die Bühne bzw. die Folien enthält, sonst null. Die Methoden führen
       ihre Layouts selbst durch die Schranke (stage.js, presentation.js). */
    var layouts = layoutChain();
    var api = {
      buildInfo: buildInfo(),
      /* Lesen geht immer, Setzen nur bei `full`. */
      colorScheme: function () {
        if (arguments.length) return g("colorScheme", colorScheme).apply(null, arguments);
        return colorScheme();
      },
      theme: function () {
        if (arguments.length) return g("theme", theme).apply(null, arguments);
        return theme();
      },
      themes: themes,
      search: g("search", search),
      qrCode: g("qrCode", qrCode),
      currentLanguage: (function () { var b = pageBlock(); return b.language && b.language !== b.defaultLanguage ? b.language : null; })(),
      supportedLanguages: freeze((buildInfo().languages || []).slice()),
      defaultLanguage: pageBlock().defaultLanguage || null,
      navItems: navigation,
      goToPage: g("goToPage", goTo),
      switchLanguage: g("switchLanguage", core.switchLanguage),
      layout: layouts.leaf,
      stage: layouts.has("skriptorium.stage") ? layouts.leaf : null,
      presentation: layouts.has("skriptorium.presentation") ? layouts.leaf : null,
      /* Je Karussell der Seite eine Steuerung; Lesen geht immer, Steuern nur bei `full`. */
      carousels: function () {
        var carousels = core.provided("carousels");
        return carousels ? carousels() : [];
      },
      freezeMotion: g("freezeMotion", freezeMotion)
    };
    Object.keys(api).forEach(function (k) { Object.defineProperty(skr, k, { value: api[k], enumerable: true }); });
    Object.defineProperty(skr.layouts, "get", { value: layouts.get, enumerable: true });
    Object.freeze(skr.layouts);
  }

  core.initClientApi = initClientApi;
})();
