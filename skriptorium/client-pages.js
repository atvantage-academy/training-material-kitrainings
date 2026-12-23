/* =============================================================================
   Skriptorium – Seiten, Sprachen und Navigation der Client-API
   -----------------------------------------------------------------------------
   Ein Teil des Seitenskripts (core.js), vor client-api.js: liest die aktuelle Seite aus dem
   Seitenblock und alle übrigen aus dem Seitenverzeichnis, beides als eingefrorene Objekte
   (`core.pages`).
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;

  var pageBlock = core.pageBlock, go = core.go;

  /* Ein Objekt samt allem, was es enthält, unveränderlich – für alles, was die Client-API
     herausgibt. */
  function freeze(o) {
    if (o && typeof o === "object") {
      Object.keys(o).forEach(function (k) { freeze(o[k]); });
      Object.freeze(o);
    }
    return o;
  }

  /* --- Sprachen, Seiten, Navigation (Client-API) ------------------------------
     Die aktuelle Seite nennt sich im <head> (`#skr-page-info`: Kennung,
     Sprache, Layout, Titel, Standardsprache, Adresse des Verzeichnisses). Alles
     Übrige – TopNav, Seiten anderer Kennung oder Sprache – steht im
     Seitenverzeichnis `/skriptorium/site.json` (search-index.html), das erst bei der ersten
     Frage geladen wird. Gezählt und benannt wird mit Sprachcodes (`de`, `en`). */

  /* ADRESSEN AB DER WURZEL DER SITE (`/kapitel/seite.html`, so in Seitenblock und
     Seitenverzeichnis) werden absolut gegen die Wurzel, unter der die Site gerade läuft
     (skr._root). Web-Adressen bleiben, wie sie sind. */
  function absolute(u) {
    if (typeof u !== "string" || !/^\/(?!\/)/.test(u)) return u || null;
    try { return new URL(u.slice(1), window.skr._root()).href; } catch (e) { return u; }
  }
  var directory = null;
  function pageDirectory() {
    if (!directory) {
      var address = absolute(pageBlock().siteIndex);
      directory = address
        ? fetch(address).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
        : Promise.resolve(null);
    }
    return directory;
  }
  function currentLanguage() { return pageBlock().language || null; }

  /* EIN SEITENOBJEKT, EINE FORM: `currentPage` und `findPage()` liefern dasselbe. */
  function pageObject(slug, language, s, languages, more) {
    return freeze(Object.assign({
      pageId: slug || null, language: language || null, url: absolute(s.url),
      title: s.title || null, layout: s.layout || null,
      description: s.description === undefined ? null : s.description,
      duration: s.duration === undefined ? null : s.duration,
      topics: Array.isArray(s.topics) ? s.topics.slice() : [],
      languages: (languages || []).slice(),
      /* Eine unübersetzte Fassung (ADR-0200): die Sprache ihres Inhalts, sonst null. */
      untranslated: s.untranslated || null
    }, more));
  }

  /* Seite nach Kennung und Sprache (Vorgabe: die aktuelle). null, wenn es sie nicht gibt. */
  function findPage(index, slug, language) {
    var per = index && index.pages && index.pages[slug];
    if (!per || !per[language]) return null;
    return pageObject(slug, language, per[language],
      (index.languages || []).filter(function (c) { return !!per[c] && !per[c].untranslated; }));
  }

  function pageInfo(slug, language) {
    var here = pageBlock();
    slug = slug || here.pageId;
    language = language || here.language;
    if (!slug) return Promise.resolve(null);
    return pageDirectory().then(function (index) { return findPage(index, slug, language); });
  }

  /* TopNav als Baum: `title`/`url` in der aktuellen Sprache, `titles`/`urls` je Sprache. */
  function navigation() {
    var language = currentLanguage();
    return pageDirectory().then(function (index) {
      if (!index) return [];
      function nodes(k) {
        var urls = null;
        if (k.urls) {
          urls = {};
          Object.keys(k.urls).forEach(function (l) { urls[l] = absolute(k.urls[l]); });
        }
        var n = { title: k.titles[language] || "", url: urls ? urls[language] || null : null,
                  pageId: k.pageId || null, titles: k.titles, urls: urls };
        if (k.children) n.children = k.children.map(nodes);
        return n;
      }
      return freeze(index.nav.map(nodes));
    });
  }

  /* Zur Seite mit dieser Kennung – in der aktuellen oder der genannten Sprache.
     false, wenn es sie dort nicht gibt; es wird nicht auf eine andere Sprache ausgewichen. */
  function goTo(slug, language) {
    return pageInfo(slug, language || currentLanguage()).then(function (s) {
      return s ? go(s.url) : false;
    });
  }

  /* Die aktuelle Seite trägt dazu ihre Felder je Paket – nur die für den Browser
     freigegebenen (`x-skr-browser`), so wie der Seitenblock sie nennt. Einmal gelesen, nach
     einem Austausch neu. */
  var currentPageObject = null;
  function currentPage() {
    if (!currentPageObject) {
      var b = pageBlock();
      currentPageObject = pageObject(b.pageId, b.language, b, b.languages, { fields: JSON.parse(JSON.stringify(b.fields || {})) });
    }
    return currentPageObject;
  }

  core.pages = {
    freeze: freeze, pageInfo: pageInfo, navigation: navigation, goTo: goTo, currentPage: currentPage,
    /* Nach einem Austausch liest `currentPage` die Seite neu (client.js, `contentReplaced`). */
    forget: function () { currentPageObject = null; }
  };
})();
