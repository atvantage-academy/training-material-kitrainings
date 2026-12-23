/* =============================================================================
   Skriptorium – gemeinsame Helfer des Seitenskripts
   -----------------------------------------------------------------------------
   Lädt auf jeder Seite nach skr.js und vor allen übrigen Teilen des Seitenskripts. Was sie
   und die Skripte der Bausteine (tabs.js, accordion.js …, eingebaute Extension) teilen,
   steht an `skr._core` – intern, nicht aufzählbar, kein Teil der Client-API. Jeder Teil hängt
   dort an, was ein anderer braucht; client.js lädt als letzter, friert es ein und startet.

   Die Teile in der Reihenfolge, in der head.html sie einbindet:
     core.js            diese Helfer
     state-address.js   Form des Zustands in der Adresse: zerlegen, kodieren, schreiben
     state-open.js      Bausteine, die auf- und zugehen, und ihr Schlüssel `open`
     state.js           Zustand der Seite in der Adresse (`skr.state`)
     state-language.js  Sprachwechsel mit Stelle und Zustand
     display.js         Farbschema, Themes zur Wahl
     zoom.js            Bilder vergrößern
     scroll-areas.js    waagerecht scrollende Bereiche
     dialog.js          Auswahldialog (`skr.dialog`)
     consent.js         Einwilligung (`skr.consent`)
     contents.js        Inhaltsverzeichnis, Seitenleiste, Aufgabenlisten
     navigation.js      Kopfzeile: Burger, Untermenüs
     nav-roles.js       Rollen der Navigation
     nav-wrap.js        Umbruch der Leiste
     nav-menu-fit.js    Lage, Höhe und Lauf der Aufklappmenüs
     nav-menus.js       Fokus, Pfeiltasten und Übernahme der Aufklappmenüs
     tools.js           Kopieren, Adresse kopieren, Zurück
     qr-code.js         QR-Code der Seitenadresse
     print.js           Drucken samt Aufklappen
     client-pages.js    Seiten, Sprachen und Navigation der Client-API
     client-api.js      Client-API
     client.js          Start

   Klassische Skripte mit `defer`, keine ES-Module: Eine Site, die von `file://` geöffnet wird,
   lädt keine Module. `defer` hält die Reihenfolge.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr;
  if (!skr) return;

  /* SYMBOLE DER BEDIENELEMENTE als SVG, nicht als Schriftzeichen – wie in den Vorlagen
     (skriptorium/glyph.html): Ohne passende Schrift des Systems stünde sonst ein leeres
     Kästchen da. Farbe des Textes, Größe der Schrift, für Hilfsmittel verborgen. */
  var GLYPHS = {
    menu: [["path", { d: "M4 6h16M4 12h16M4 18h16" }]],
    close: [["path", { d: "M6 6l12 12M18 6 6 18" }]],
    check: [["path", { d: "M20 6 9 17l-5-5" }]],
    "caret-up": [["path", { d: "M5 16h14l-7-9z", fill: "currentColor", stroke: "none" }]],
    "caret-down": [["path", { d: "M5 8h14l-7 9z", fill: "currentColor", stroke: "none" }]],
    "chevron-left": [["path", { d: "M15 18l-6-6 6-6" }]],
    "chevron-right": [["path", { d: "M9 18l6-6-6-6" }]]
  };
  function glyph(name) {
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    var attrs = { viewBox: "0 0 24 24", width: "1em", height: "1em", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", focusable: "false" };
    Object.keys(attrs).forEach(function (k) { svg.setAttribute(k, attrs[k]); });
    (GLYPHS[name] || []).forEach(function (part) {
      var el = document.createElementNS(ns, part[0]);
      Object.keys(part[1]).forEach(function (k) { el.setAttribute(k, part[1][k]); });
      svg.appendChild(el);
    });
    return svg;
  }

  function toSkr(name, value) {
    if (window.skr && !(name in window.skr)) Object.defineProperty(window.skr, name, { value: value, enumerable: true });
  }

  /* Die Beschriftungen eines Teils, die erst im Browser entstehen – je Sprache; gelesen wird
     `<html lang>`. Die meisten Texte setzen die Vorlagen beim Bauen (Wörterbücher unter
     `texts/`). Eine unbekannte Sprache fällt auf Deutsch zurück, wie im Wörterbuch des Layouts. */
  function texts(all) {
    return all[(document.documentElement.getAttribute("lang") || "de").split("-")[0].toLowerCase()] || all.de;
  }

  /* --- Lesbare IDs und die Abmeldung vom Zustand --------------------------
     WAS IN DER ADRESSE STEHT, LIEST JEMAND. `#/?open=musterloesung` ist ein
     brauchbares Lesezeichen, `#/?open=skr-fold-3` nicht - deshalb kommt der Name
     aus der Beschriftung, und nur wenn die nichts hergibt (oder der Name schon
     vergeben ist), aus dem Zähler. Eine vorhandene ID bleibt unangetastet: Sie
     steht womöglich schon in einem Verweis.

     `data-skr-state="off"` meldet einen Baustein (oder alles darunter)
     vom Zustand ab. Gedacht für Fälle, in denen das Aufklappen niemanden
     interessiert - eine Legende im Fussbereich, ein Gimmick. Der Baustein bleibt
     voll bedienbar; er trägt nur nichts in die Adresse ein. */
  function assignId(el, text, prefix, index) {
    if (el.id) { return el.id; }
    var wish = (text || "").trim().toLowerCase()
      .replace(/ä/g, "ae").replace(/ö/g, "oe")
      .replace(/ü/g, "ue").replace(/ß/g, "ss")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    if (wish && !document.getElementById(wish)) { el.id = wish; return el.id; }
    /* Der Ersatzname zählt hoch, bis er frei ist – ein eingefügter Baustein bekäme sonst die
       Kennung eines vorhandenen. */
    var n = index;
    while (document.getElementById(prefix + n)) { n += 1; }
    el.id = prefix + n;
    return el.id;
  }

  function withoutState(el) {
    var carrier = el.closest && el.closest("[data-skr-state]");
    return !!(carrier && carrier.getAttribute("data-skr-state") === "off");
  }

  /* --- Vorführungen gehören dem Demo-Skript ----------------------------- */
  /* EINE BUEHNE IST EINE VORSCHAU, KEIN BAUSTEIN. `demo.js` nimmt ihr Markup und
     baut es in einem eigenen Rahmen noch einmal auf - mit demselben Theme und
     demselben Skript. Wer hier vorher zugreift, übergibt eine bereits
     umgebaute Fassung: Der Rahmen setzte dann einen Knopf in den Knopf und eine
     Klappzeile in die Klappzeile. Gemessen: zehn Köpfe, wo fünf hingehören.

     Deshalb lässt dieses Skript alles in Ruhe, was unter
     `[data-skr-demo]` steht. Ohne `demo.js` bleibt die Bühne damit das
     rohe Markup - und genau das ist sie dann auch. */
  function inPresentation(el) {
    return !!(el.closest && el.closest("[data-skr-demo]"));
  }

  /* AUSGETAUSCHTER INHALT (`skr-content-replaced`, skr.js): Die Einrichtung eines Bausteins
     läuft beim Laden über das ganze Dokument (`root` fehlt) und danach für jedes Element, das
     die Vorschau austauscht, nur darin. Gezählt wird immer über das ganze Dokument – so bekommt
     ein Baustein dieselbe Kennung wie beim Laden –, und jedes Element wird nur einmal
     eingerichtet. `skip` nimmt Elemente schon vor dem Zählen heraus. */
  var setUpOnce = {};
  function each(selector, root, kind, fn, skip) {
    var seen = setUpOnce[kind] || (setUpOnce[kind] = new WeakSet());
    Array.prototype.filter.call(document.querySelectorAll(selector), function (el) {
      return !skip || !skip(el);
    }).forEach(function (el, index) {
      if (seen.has(el) || (root && root !== el && !root.contains(el))) return;
      seen.add(el);
      fn(el, index);
    });
  }
  /* Ein Hörer an Dokument oder Fenster für einen Baustein: Er fällt weg, sobald der Baustein
     nicht mehr im Dokument steht – ausgetauscht, nicht mehr bedient –, spätestens nach dem
     Austausch (`dropDetached`), sonst beim nächsten Ereignis. */
  var connectedListeners = [];
  function whileConnected(target, type, el, fn) {
    var entry = { target: target, type: type, el: el };
    entry.handler = function (e) {
      if (!el.isConnected) { drop(entry); return; }
      fn(e);
    };
    connectedListeners.push(entry);
    target.addEventListener(type, entry.handler);
  }
  function drop(entry) {
    entry.target.removeEventListener(entry.type, entry.handler);
    var i = connectedListeners.indexOf(entry);
    if (i !== -1) connectedListeners.splice(i, 1);
  }
  function dropDetached() {
    connectedListeners.filter(function (entry) { return !entry.el.isConnected; }).forEach(drop);
  }

  /* Der Datenblock der Seite (`#skr-page-info`): Kennung, Sprache, Layout, Titel, Standardsprache,
     Adresse des Verzeichnisses. */
  function pageBlock() {
    var block = document.getElementById("skr-page-info");
    if (!block) return {};
    try { return JSON.parse(block.textContent) || {}; } catch (e) { return {}; }
  }

  function go(address) { location.assign(address); return true; }

  /* DIE SKRIPTE DER BAUSTEINE (tabs.js, accordion.js …, eingebaute Extension) laden nach denen des
     Kerns und vor dem `DOMContentLoaded`. Sie nutzen die Helfer hier und melden ihre Einrichtung an:
       setUp({ order, afterContents, fn })   `fn(root)` läuft beim Start ohne `root` und nach einem
                                             Austausch mit dem neuen Element. `order` hält die Folge
                                             fest, gleich, wie die Skripte laden: Von ihr hängt ab,
                                             wer eine gemeinsame Kennung bekommt und wie die Adresse
                                             die Bausteine aufzählt. `afterContents`: erst nach dem
                                             Inhaltsverzeichnis – für Bausteine, die den Inhalt umhängen.
       provide(name, fn)                     liefert einen Teil der Client-API, den ein Baustein trägt.
       share(name, parts), shared(name)      Teile eines Skripts in mehreren Dateien (`scripts` als Liste):
                                             Ein früher geladener Teil legt ab, was die späteren brauchen;
                                             `shared` gibt es zurück, sonst `null`. Nötig, weil client.js
                                             `skr._core` einfriert, bevor die Skripte der Bausteine und
                                             Layouts laden.
       onPrint(fn), printing()               vor und nach dem Druck (print.js). */
  var setUps = [], provided = {}, shares = {};

  Object.defineProperty(skr, "_core", { value: {
    glyph: glyph, toSkr: toSkr, texts: texts, assignId: assignId, withoutState: withoutState,
    inPresentation: inPresentation, each: each, whileConnected: whileConnected, dropDetached: dropDetached,
    pageBlock: pageBlock, go: go,
    setUp: function (x) { setUps.push(x); setUps.sort(function (a, b) { return a.order - b.order; }); },
    setUps: function () { return setUps.slice(); },
    provide: function (name, fn) { provided[name] = fn; },
    provided: function (name) { return provided[name] || null; },
    share: function (name, parts) { shares[name] = parts; },
    shared: function (name) { return shares[name] || null; }
  } });
})();
