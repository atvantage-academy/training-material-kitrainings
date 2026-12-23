/* =============================================================================
   Skriptorium – Sprachwechsel mit Stelle und Zustand
   -----------------------------------------------------------------------------
   Ein Teil des Seitenskripts (core.js), nach state.js: überträgt die Kennungen der Adresse in
   die andere Sprachfassung, nimmt sie beim Wechsel mit und merkt sich die verlassene Seite.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;

  var State = skr.state, parts = core.stateParts;
  var address = parts.address, decode = parts.decode, encode = parts.encode, counted = parts.counted;
  var each = core.each, pageBlock = core.pageBlock, go = core.go;

  /* --- Sprachwechsel: Kennungen in die andere Fassung übertragen ------------
     DIE KENNUNGEN SIND ÜBERSETZT. Sie kommen aus Überschriften und
     Beschriftungen (`zweites-panel` / `second-panel`); die andere Fassung kennt
     die der aktuellen also meist nicht. Deshalb gestuft:

     1. GLEICHE KENNUNG: Gibt es sie drüben, geht sie unverändert mit – das trifft
        selbst gesetzte IDs (`{#netzplan}`) und Beschriftungen, die in jeder
        Sprache gleich lauten (`windows`).
     2. GLEICHE STELLE: Sonst zählt die Lage – das n-te Element unter den Bausteinen,
        die auf- und zugehen, oder unter den Überschriften mit ID. Aber nur, wenn
        der Aufbau drüben derselbe ist (die Signatur unten); eine Fassung mit einem
        Reiter mehr hätte an derselben Stelle etwas anderes.
     3. SONST ENTFÄLLT SIE – lieber der Ausgangszustand als ein falscher.

     Gezählt werden nur die Bausteine, die bis `ready()` angemeldet sind: Was eine
     Extension später anmeldet, steht beim Ankommen noch nicht fest und geht nur
     über die gleiche Kennung mit. Übersetzt werden die Sprungmarke und die
     Schlüssel, die Kennungen tragen (`ID_KEYS`); der Teil eines Layouts (`#/3`) gilt
     in jeder Sprache und bleibt, wie er ist, ebenso die Werte anderer Schlüssel. */
  var ID_KEYS = ["open", "paused"];

  function headings() {
    return Array.prototype.slice.call(document.querySelectorAll("h1[id],h2[id],h3[id],h4[id],h5[id],h6[id]"));
  }

  /* Der Aufbau der Seite: je Baustein, ob exklusiv (`x`) oder nicht (`o`), je
     Überschrift ihre Ebene. Gleiche Signatur heißt: gleiche Stellen. */
  function signature() {
    return {
      open: counted().map(function (o) { return o.exclusive ? "x" : "o"; }).join(""),
      heads: headings().map(function (h) { return h.tagName.charAt(1); }).join("")
    };
  }

  function place(id) {
    var list = counted();
    for (var i = 0; i < list.length; i += 1) { if (list[i].id === id) { return ["open", i]; } }
    var h = headings().indexOf(document.getElementById(id));
    return h === -1 ? null : ["head", h];
  }

  /* Was die Zielseite braucht, um die Kennungen der Adresse aufzulösen. */
  function carry() {
    var now = address();
    var places = {};
    var ids = now.anchor ? [now.anchor] : [];
    ID_KEYS.forEach(function (k) { if (now.values[k]) { ids = ids.concat(now.values[k].split(",")); } });
    ids.forEach(function (id) { var p = place(id); if (p) { places[id] = p; } });
    return { hash: location.hash || "", layout: parts.hasLayout(), signature: signature(), places: places };
  }

  /* Auf der Zielseite, vor dem ersten `restore()`: die Kennungen der Adresse in
     die eigenen übersetzen. Stimmt die Adresse nicht mehr mit der überein, die
     mitkam, ist der Leser anders hierher gekommen – dann bleibt alles, wie es ist. */
  function arrive(handover) {
    var raw = location.hash || "";
    if (!handover || handover.hash !== raw || !raw) { return; }
    var mine = signature();
    var theirs = handover.signature || {};
    var places = handover.places || {};
    /* Die Kennung eines Bausteins ist die ID seines Elements; steht sie auf der
       Seite, gilt sie – auch für einen, der sich erst später anmeldet. */
    function translate(id) {
      if (!id) { return ""; }
      if (document.getElementById(id) || parts.disclosures().some(function (o) { return o.id === id; })) { return id; }
      var p = places[id];
      var kind = p && (p[0] === "open" ? "open" : "heads");
      if (!kind || mine[kind] !== theirs[kind]) { return ""; }
      return ((kind === "open" ? counted() : headings())[p[1]] || {}).id || "";
    }
    var fresh;
    var scrollTo = "";
    if (raw.slice(0, 2) !== "#/") {
      scrollTo = translate(decode(raw.slice(1)));
      fresh = scrollTo ? "#" + encode(scrollTo) : "";
    } else {
      var rest = raw.slice(2);
      var sep = rest.indexOf("?");
      var head = sep === -1 ? rest : rest.slice(0, sep);
      if (!handover.layout) { head = encode(translate(decode(head))); }
      var pairs = sep === -1 ? [] : rest.slice(sep + 1).split("&").filter(function (pair) {
        return !!pair;
      }).map(function (pair) {
        var i = pair.indexOf("=");
        if (i === -1 || ID_KEYS.indexOf(decode(pair.slice(0, i))) === -1 || !pair.slice(i + 1)) { return pair; }
        var ids = decode(pair.slice(i + 1)).split(",").map(function (id) { return translate(id); })
          .filter(function (id) { return !!id; });
        /* Ist keine Kennung übrig, entfällt der Schlüssel: `open=` hieße „alles zu“. */
        return ids.length ? pair.slice(0, i) + "=" + encode(ids.join(",")) : "";
      }).filter(function (pair) { return !!pair; });
      fresh = !head && !pairs.length ? "" : "#/" + head + (pairs.length ? "?" + pairs.join("&") : "");
    }
    if (fresh === raw || !window.history || !window.history.replaceState) { return; }
    window.history.replaceState(null, "", fresh || (location.pathname + location.search));
    /* Eine gewöhnliche Sprungmarke hat der Browser schon gesucht – vergeblich. */
    var target = scrollTo && document.getElementById(scrollTo);
    if (target) { target.scrollIntoView(); }
  }

  /* INTERN, FÜR DEN SPRACHWECHSEL (`switchLanguage`, Umschalter) – nicht aufzählbar. */
  Object.defineProperty(State, "_carry", { enumerable: false, value: carry });
  Object.defineProperty(State, "_arrive", { enumerable: false, value: arrive });

  /* SPRACHWECHSEL MIT STELLE UND ZUSTAND. Der Umschalter ist ein Link auf die andere
     Fassung, wie sie beim Bauen feststeht – ohne Fragment. Mit Skript nimmt der Wechsel
     das Fragment mit (Folie, Sprungmarke, `open`), und damit die Zielseite die
     übersetzten Kennungen auflösen kann, legt er ihr im `sessionStorage` bei, wo sie
     hier stehen (`skr.state._carry`). Die Zielseite liest das einmal und löscht es: Der
     Zustand gehört zur Bedienung, ein Verweis von woanders bringt keinen mit. */
  var LANG_HANDOVER = "skr-lang-handover";

  function switchTo(href) {
    var url = new URL(href, location.href);
    var handover = State._carry();
    url.hash = "";
    handover.to = url.pathname;
    window.skr.storage.session.set(LANG_HANDOVER, handover);
    return go(url.href + handover.hash);
  }

  function initLangSwitch(root) {
    each("[data-skr-lang-choice]", root, "lang-choice", function (a) {
      a.addEventListener("click", function (e) {
        /* Neuer Tab, neues Fenster: der Link, wie er ist. */
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        switchTo(a.getAttribute("href"));
      });
    });
  }

  /* DIE SEITE, DIE MAN VERLÄSST, für das Schließen der Bühne (stage.js):
     ihre volle Adresse samt Fragment – `document.referrer` kennt keines –, ihre Sprache,
     ihre Fassungen in den anderen Sprachen und, wo ihre Kennungen stehen (`_carry`).
     So führt Schließen auch nach einem Sprachwechsel auf der Bühne an dieselbe Stelle der
     passenden Fassung. */
  var LAST_PAGE = "skr-last-page";

  function initLastPage() {
    window.addEventListener("pagehide", function () {
      var alternates = {};
      document.querySelectorAll('link[rel="alternate"][hreflang]').forEach(function (link) {
        var lang = link.getAttribute("hreflang");
        if (lang && lang !== "x-default") alternates[lang] = new URL(link.getAttribute("href"), location.href).href;
      });
      window.skr.storage.session.set(LAST_PAGE, {
        href: location.href, lang: document.documentElement.lang || "", alternates: alternates, carry: State._carry()
      });
    });
  }

  /* Auf der Zielseite, vor dem ersten Herstellen des Zustands. */
  function takeLangHandover() {
    var handover = window.skr.storage.session.get(LANG_HANDOVER);
    window.skr.storage.session.remove(LANG_HANDOVER);
    if (handover && typeof handover === "object" && handover.to === location.pathname) State._arrive(handover);
  }

  /* Dieselbe Seite in einer anderen Sprache – über die `hreflang`-Verweise im <head>,
     dieselbe Quelle wie der Sprachumschalter, und wie er mit Stelle und Zustand.
     null heißt Standardsprache. */
  function switchLanguage(language) {
    var target = language || pageBlock().defaultLanguage;
    var link = document.querySelector('link[rel="alternate"][hreflang="' + String(target).replace(/"/g, "") + '"]');
    if (!link) return false;
    return switchTo(link.getAttribute("href"));
  }

  Object.assign(core, {
    initLangSwitch: initLangSwitch, initLastPage: initLastPage,
    takeLangHandover: takeLangHandover, switchLanguage: switchLanguage
  });
})();
