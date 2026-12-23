/* =============================================================================
   Skriptorium – der Namensraum `skr` (gleichbedeutend `skriptorium`)
   -----------------------------------------------------------------------------
   Das erste Skript jeder Seite, ohne `defer`: Es legt den Namensraum an, an den
   sich der Kern (core.js bis client.js) und die Extensions hängen – gleich, in welcher
   Reihenfolge sie laden. Ein Skript in einer Seite darf ihn sofort nutzen.

     skr.storage                          Speicher im Browser je Unterlage (hier, siehe unten)
     skr.state, skr.dialog                Helfer für Seiten und Extensions (state.js, dialog.js)
     skr.buildInfo, skr.colorScheme() …   Client-API: Bauauskunft und Steuerung (client.js)
     skr.ext.«name»                       die Teile einer Extension
     skr.ext.register(name, function (ctx) { return { … }; })
     skr.layouts.define(name, { … })      Methoden eines Layouts; skr.layout, skr.stage,
                                          skr.presentation, skr.layouts.get(name) (client.js)
     skr.componentData(element)          die Daten eines Bausteins in YAML (`forms` am Baustein)
                                          oder seine Teile (`inserts` am Baustein)

   `ctx` je Extension: `readonly`, `with`, `guard(part, fn)`, `conditions` – die Bedingungen
   der Navigation, die sie meldet (`get(name)`, `set(name, on)`, siehe unten) –, `sidebarCard(id, options)`
   – eine Karte in der Seitenleiste der Seite (siehe unten) –, `text(key, values)`
   – ein Text des Pakets in der Sprache der Seite – und `page.fields` – die Felder, die
   die Extension für das Layout der Seite erklärt und für den Browser freigibt, mit ihren
   Werten; `page.field(name)` – der Wert eines davon –, `onContentReplaced(fn)` – richtet
   ausgetauschten Inhalt der Vorschau ein und sagt das zu (siehe unten).

   REIHENFOLGE: Skripte mit `defer` laufen nach dem Lesen des Dokuments, in der Reihenfolge
   ihrer Einbindung – der Kern (core.js bis client.js), dann Layout, Bausteine und Extensions –, und
   erst danach kommt `DOMContentLoaded`. Was Kern und Extensions dann tun, ordnet
   `skr.ready(fn)`: Beim `DOMContentLoaded` läuft zuerst der Kern (Rahmen, Verzeichnis,
   Bausteine, Zustand), dann jede mit `skr.ready` angemeldete Funktion in der Reihenfolge der
   Anmeldung, zuletzt geht das Ereignis `skr-ready` an das Dokument – darauf rechnen Karten
   wie der Fortschritt nach, was Extensions geändert haben. Wer später anmeldet, läuft
   sofort. Ein Fehler in einer Funktion hält die übrigen nicht auf.

   SCHALTER `client_api` (skriptorium.yml, im Seitenblock): `full` – alles; `readonly`
   – Steuerndes wirft mit Verweis auf die Einstellung; `off` – keine Bauauskunft und
   keine Steuerung. Die HELFER für Seiten bleiben immer: Ohne sie brächen die Seiten.

   SPEICHER JE UNTERLAGE (`skr.storage`, #487): Jeder Schlüssel steht hinter dem Bereich der
   Unterlage (`«bereich»:«schlüssel»`, <meta name="skr-scope">, Vorgabe ihr Name) – Unterlagen
   unter derselben Adresse, lokal etwa localhost:1313, teilen so nichts.

     skr.storage.get(key) → Wert | null      skr.storage.set(key, value)   Werte als JSON
     skr.storage.remove(key)                  skr.storage.keys(prefix?)     ohne den Bereich
     skr.storage.clear(prefix?)               skr.storage.available        dauerhaft gespeichert?
     skr.storage.scope                        skr.storage.session           dasselbe je Tab
     skr.storage.adopt(from, to) → Wert | null    fremden Schlüssel ohne Bereich übernehmen

   Ohne Speicher (privates Fenster, gesperrte Website-Daten) wirft er nicht: Die Werte gelten
   dann für die Seite. Ein Wert unter dem bisherigen Schlüssel ohne Bereich (`skr-…`) zieht beim
   ersten Lesen in den Bereich um; einen anderen Schlüssel ohne Bereich übernimmt `adopt`. Der
   Kern speichert selbst nur darüber.

   VOR DEM ERSTEN MALEN setzt diese Datei, was sonst ein Skript im Dokument täte – die
   Seiten tragen keins (Content Security Policy ohne `unsafe-inline`):
     - das gewählte Farbschema (`data-skr-scheme`, gespeichert im Browser unter `skr-scheme`);
     - das gewählte Theme (`data-skr-theme`, gespeichert unter `skr-theme`), wenn die Unterlage
       mehrere anbietet (`<meta name="skr-themes">`); eine Wahl, die sie nicht anbietet,
       verschwindet – ohne Attribut gilt das erste;
     - die Rolle der Navigation (`data-skr-role`) aus dem Datenblock `skr-roles`, der vor
       dieser Datei steht: die gespeicherte Wahl je Site, sonst die erste Rolle; steht die
       Seite nur in der Navigation anderer Rollen, deren erste – ohne die Wahl zu ändern;
     - die gemeldeten Bedingungen der Navigation (`data-skr-conditions`, gespeichert unter
       `skr-conditions`, skriptorium#517) – conditions.css blendet Einträge aus, deren
       Bedingung dort fehlt;
     - die Lademarke einer Präsentation (`data-skr-present-loading`, angefordert mit
       `data-skr-present-mark` am <html>), samt Frist, falls presentation.js ausbleibt.

   TEILE: Eine Datei, damit vor dem ersten Malen nur ein Skript lädt, darin drei Hüllen, die
   nacheinander laufen – Speicher und Stand vor dem ersten Malen; Anmeldung der Extensions mit
   ihrem `ctx`; Wurzel, Abkündigung, Daten der Bausteine, Start, Layouts und der Namensraum
   selbst. Was eine Hülle der nächsten gibt, liegt kurz an `window` (`__skrStorage`,
   `__skrConditions`, `__skrExtensions`, nicht aufzählbar) und wird dort wieder entfernt.
   ========================================================================== */
(function () {
  "use strict";
  var h = document.documentElement;
  var scopeMeta = document.querySelector('meta[name="skr-scope"]');
  var scope = (scopeMeta && scopeMeta.getAttribute("content")) || "";

  /* Ein Speicher (`localStorage` oder `sessionStorage`) mit dem Bereich vor jedem Schlüssel. */
  function area(name) {
    var s = null, mem = {};
    try { s = window[name]; s.setItem("skr-probe", "1"); s.removeItem("skr-probe"); } catch (e) { s = null; }
    var prefix = scope ? scope + ":" : "";
    function raw(full) {
      try { if (s) return s.getItem(full); } catch (e) { /* weiter ohne Speicher */ }
      return Object.prototype.hasOwnProperty.call(mem, full) ? mem[full] : null;
    }
    function put(full, v) { try { if (s) { s.setItem(full, v); return; } } catch (e) { /* voll oder gesperrt */ } mem[full] = v; }
    function drop(full) { try { if (s) s.removeItem(full); } catch (e) { /* gesperrt */ } delete mem[full]; }
    // Werte als JSON; was davor ohne JSON gespeichert wurde, gilt als Text.
    function decode(v) { try { return JSON.parse(v); } catch (e) { return v; } }
    function check(key) { if (typeof key !== "string" || !key) throw new TypeError("skr.storage: a key is a non-empty string"); }
    function all() {
      var out = Object.keys(mem);
      try { if (s) for (var i = 0; i < s.length; i++) out.push(s.key(i)); } catch (e) { /* gesperrt */ }
      return out;
    }
    var a = {
      get: function (key) {
        check(key);
        var v = raw(prefix + key);
        // ÜBERNAHME: ein Wert des Kerns oder einer Extension unter dem bisherigen Schlüssel ohne
        // Bereich zieht einmal um.
        if (v === null && prefix && key.indexOf("skr-") === 0) {
          var old = raw(key);
          if (old !== null) { v = decode(old); a.set(key, v); drop(key); return v; }
        }
        return v === null ? null : decode(v);
      },
      set: function (key, value) {
        check(key);
        if (value === undefined || value === null) drop(prefix + key);
        else put(prefix + key, JSON.stringify(value));
      },
      remove: function (key) { check(key); drop(prefix + key); },
      keys: function (start) {
        var p = prefix + (start || ""), seen = {};
        return all().filter(function (k) { if (seen[k] || k.indexOf(p) !== 0) return false; seen[k] = true; return true; })
          .map(function (k) { return k.slice(prefix.length); });
      },
      clear: function (start) { a.keys(start).forEach(function (k) { drop(prefix + k); }); },
      // ÜBERNAHME FREMDER SCHLÜSSEL: ein Eintrag ohne Bereich (etwa einer Anwendung vor dem
      // Skriptorium) zieht einmal unter `to` um – ein Wert dort bleibt –, der alte verschwindet.
      adopt: function (from, to) {
        check(from);
        check(to);
        var old = prefix + to === from ? null : raw(from);
        if (old !== null) {
          if (a.get(to) === null) a.set(to, decode(old));
          drop(from);
        }
        return a.get(to);
      }
    };
    Object.defineProperty(a, "available", { value: !!s, enumerable: true });
    Object.defineProperty(a, "scope", { value: scope, enumerable: true });
    return a;
  }
  var storage = area("localStorage");
  Object.defineProperty(storage, "session", { value: area("sessionStorage"), enumerable: true });
  /* Übergabe an den Namensraum (unten) – nicht aufzählbar, danach entfernt. */
  Object.defineProperty(window, "__skrStorage", { value: storage, configurable: true });

  var t = storage.get("skr-scheme");
  /* Bis 1.x hieß der Eintrag `skr-theme`; heute trägt er das Theme. Ein Farbschema dort
     zieht einmal um. */
  var former = storage.get("skr-theme");
  if (!t && (former === "dark" || former === "light")) {
    t = former;
    storage.set("skr-scheme", t);
    storage.remove("skr-theme");
  }
  if (t === "dark" || t === "light") h.setAttribute("data-skr-scheme", t);
  var offered = document.querySelector('meta[name="skr-themes"]');
  if (offered) {
    var theme = storage.get("skr-theme");
    if (theme && (" " + offered.getAttribute("content") + " ").indexOf(" " + theme + " ") >= 0) h.setAttribute("data-skr-theme", theme);
    else if (theme) storage.remove("skr-theme");
  }
  addEventListener("unhandledrejection", function (e) {
    var r = e.reason;
    if (r && r.name === "InvalidStateError" && /ViewTransition opt-in disabled/.test(r.message || "")) e.preventDefault();
  });
  var roles = document.getElementById("skr-roles");
  if (roles) {
    try {
      var data = JSON.parse(roles.textContent) || {};
      var ids = data.ids || [], page = data.page || [], r = null;
      var m = document.querySelector('meta[name="skr-root"]');
      try { r = storage.get("skr-role:" + new URL((m && m.getAttribute("content")) || "/", location.href).pathname); } catch (e) { /* keine Rolle gespeichert */ }
      if (ids.indexOf(r) < 0) r = ids[0];
      if (page.length && page.indexOf(r) < 0) r = page[0];
      if (r) h.setAttribute("data-skr-role", r);
    } catch (e) { /* Rolle bleibt die aus dem Markup */ }
  }
  /* BEDINGUNGEN DER NAVIGATION (`when`, skriptorium#517): die Bedingungen, die Extensions über
     `ctx.conditions` als erfüllt gemeldet haben, mit vollem Namen («extension».«bedingung») im
     Speicher der Unterlage – vor dem ersten Malen am <html>, damit kein Eintrag aufblitzt. */
  function conditionsOn() {
    var v = null;
    try { v = storage.get("skr-conditions"); } catch (e) { /* nichts gemeldet */ }
    return Array.isArray(v) ? v.filter(function (x) { return typeof x === "string"; }) : [];
  }
  function showConditions(list) {
    if (list.length) h.setAttribute("data-skr-conditions", list.join(" "));
    else h.removeAttribute("data-skr-conditions");
  }
  if (conditionsOn().length) showConditions(conditionsOn());
  /* Die Bedingungen einer Extension: `get(name)` und `set(name, on)` mit dem kurzen Namen aus
     ihrer extension.yml; den Namen der Extension setzt der Kern davor. Eine Änderung gilt
     sofort, bleibt gespeichert und geht als `skr-conditionschange` an `window`. */
  function conditions(extensionName) {
    function full(name) {
      if (typeof name !== "string" || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name)) {
        throw new TypeError("ctx.conditions: a condition is the short name from conditions in extension.yml, such as \"kpi\"");
      }
      return extensionName + "." + name;
    }
    return Object.freeze({
      get: function (name) { return conditionsOn().indexOf(full(name)) >= 0; },
      set: function (name, on) {
        var id = full(name);
        if (typeof on !== "boolean") throw new TypeError("ctx.conditions.set(name, on): on is true or false");
        var list = conditionsOn().filter(function (x) { return x !== id; });
        var before = list.length !== conditionsOn().length;
        if (on) list.push(id);
        list.sort();
        try { storage.set("skr-conditions", list.length ? list : null); } catch (e) { /* gilt dann für die Seite */ }
        showConditions(list);
        if (before !== on) window.dispatchEvent(new CustomEvent("skr-conditionschange"));
        return on;
      }
    });
  }
  Object.defineProperty(window, "__skrConditions", { value: conditions, configurable: true });
  if (h.hasAttribute("data-skr-present-mark")) {
    h.setAttribute("data-skr-present-loading", "");
    h.setAttribute("aria-busy", "true");
    setTimeout(function () { h.removeAttribute("data-skr-present-loading"); h.removeAttribute("aria-busy"); }, 3000);
  }
})();
(function () {
  "use strict";
  var conditions = window.__skrConditions;
  delete window.__skrConditions;
  if (window.skriptorium) return;

  /* Die Einstellung lesen, wenn sie gebraucht wird – der Seitenblock kann beim Laden
     dieser Datei noch fehlen. */
  function mode() {
    var block = document.getElementById("skr-page-info");
    if (!block) return "full";
    try { return (JSON.parse(block.textContent) || {}).clientApi || "full"; } catch (e) { return "full"; }
  }

  /* Steuerndes durch die Einstellung führen: Bei `readonly` und `off` wirft es, statt
     still nichts zu tun. */
  function guard(name, fn) {
    return function () {
      var m = mode();
      if (m !== "full") {
        throw new Error("skr." + name + ": nicht verfügbar – die Site setzt client_api: " + m + ".");
      }
      return fn.apply(this, arguments);
    };
  }

  /* KARTEN IN DER SEITENLEISTE: Eine Extension legt eine Karte an, wo die Vorlage
     ihren Ort vorsieht (`<template data-skr-sidebar-cards>`, nach dem
     Inhaltsverzeichnis). Gibt es keine Seitenleiste, liefert sie `null` – die
     Extension zeigt dann nichts. Dieselbe Kennung liefert dieselbe Karte.

       var k = ctx.sidebarCard("progress", { label: "Fortschritt", hidden: true });
       k.body.append(…); k.show(true);

     Die Karte trägt Form und Beschriftung der Karten des Kerns; ihr Inhalt gehört der
     Extension. Jede Änderung der Sichtbarkeit meldet `skr-sidebar-changed` – der
     Kern stellt daraufhin das Raster um, wenn die Seitenleiste leer wird oder nicht
     mehr leer ist. */
  function card(slug, o) {
    var place = document.querySelector("template[data-skr-sidebar-cards]");
    if (!place) return null;
    var announce = function () { document.dispatchEvent(new CustomEvent("skr-sidebar-changed")); };
    var el = place.parentNode.querySelector('[data-skr-card="' + slug + '"]');
    if (!el) {
      el = document.createElement("section");
      el.className = "skr-guide-side skr-guide-side--bordered";
      el.setAttribute("data-skr-card", slug);
      var label = document.createElement("div");
      label.className = "skr-guide-side__label";
      label.id = "skr-card-" + slug.replace(/[^a-z0-9-]/gi, "-");
      label.textContent = o.label || "";
      el.setAttribute("aria-labelledby", label.id);
      var body = document.createElement("div");
      body.className = "skr-guide-side__body";
      el.appendChild(label);
      el.appendChild(body);
      el.hidden = o.hidden === true;
      place.parentNode.insertBefore(el, place);
      announce();
    }
    return Object.freeze({
      element: el,
      label: el.querySelector(".skr-guide-side__label"),
      body: el.querySelector(".skr-guide-side__body"),
      show: function (on) { el.hidden = on === false; announce(); }
    });
  }

  /* DATENBLÖCKE der Seite (build-info.html): einmal gelesen, bei Fehlern leer. */
  var blocks = {};
  function block(id) {
    if (!(id in blocks)) {
      var el = document.getElementById(id);
      try { blocks[id] = (el && JSON.parse(el.textContent)) || {}; } catch (e) { blocks[id] = {}; }
    }
    return blocks[id];
  }

  function freeze(o) {
    if (o && typeof o === "object" && !Object.isFrozen(o)) {
      Object.keys(o).forEach(function (k) { freeze(o[k]); });
      Object.freeze(o);
    }
    return o;
  }

  /* TEXTE eines Pakets in der Sprache der Seite – der Bau legt die Texte aller
     Extensions dieser Sprache in den Block `skr-texts`, samt den Änderungen des Themes
     und dem Rückfall auf die Standardsprache. Platzhalter `{name}` füllt `werte`; Zahlen
     erscheinen im Zahlformat der Seite. Ein unbekannter Schlüssel liefert seinen vollen
     Namen – sichtbar, statt still zu fehlen. */
  function text(pkg, key, values) {
    var full = pkg + "." + key;
    var t = block("skr-texts")[full];
    if (typeof t !== "string") return full;
    if (!values) return t;
    var language = document.documentElement.getAttribute("lang") || undefined;
    return t.replace(/\{([A-Za-z0-9_]+)\}/g, function (whole, k) {
      if (!Object.prototype.hasOwnProperty.call(values, k)) return whole;
      var w = values[k];
      if (typeof w === "number") { try { return new Intl.NumberFormat(language).format(w); } catch (e) { return String(w); } }
      return String(w);
    });
  }

  /* AUSGETAUSCHTER INHALT (`skr-content-replaced`): Die Vorschau ersetzt ein Element durch seine
     neue Fassung aus dem Bau und sendet das Ereignis an ihm. Ein Hörer am Dokument richtet es
     ein – zuerst der Kern (client.js, über `_contentReplaced`), dann jede Funktion aus
     `ctx.onContentReplaced` in der Reihenfolge der Anmeldung. Ein Fehler in einer Funktion hält
     die übrigen nicht auf. Wer `ctx.onContentReplaced` aufruft, sagt zu, dass die Extension
     ausgetauschten Inhalt selbst einrichtet (`promised`, abgefragt über `_replaceable`). */
  var coreReplaced = [], extensionReplaced = [], promised = {};
  /* Eine Funktion laufen lassen; ein Fehler geht an die Konsole und hält die übrigen nicht auf. */
  function run(fn) { try { fn(); } catch (e) { if (window.console && console.error) console.error(e); } }
  document.addEventListener("skr-content-replaced", function (e) {
    var el = e.target;
    if (!el || el.nodeType !== 1) return;
    delete blocks["skr-page-info"];
    coreReplaced.concat(extensionReplaced).forEach(function (fn) { run(function () { fn(el); }); });
  });
  /* Darf die Vorschau Elemente austauschen, statt neu zu laden? Nicht auf der Bühne und in der
     Präsentation – sie bauen die Seite als Ganzes um –, und nicht, wenn eine der genannten
     Extensions (Namen aus extension.yml) nicht zugesagt hat. */
  var WHOLE = ["skriptorium.stage", "skriptorium.presentation"];
  function replaceable(names) {
    var chain = ((document.body && document.body.getAttribute("data-skr-layouts")) || "").split(/\s+/);
    if (WHOLE.some(function (n) { return chain.indexOf(n) >= 0; })) return false;
    return [].concat(names || []).every(function (n) { return promised[n] === true; });
  }

  var ext = {};
  /* Eine Extension meldet ihre Teile an. Mehrere Anmeldungen unter einem Namen werden
     zusammengeführt; derselbe Eintrag zweimal ist ein Fehler.
     DER NAME IST EIN BEZEICHNER: der Name aus extension.yml in camelCase (`skr-test` →
     `skrTest`), damit die Teile als skr.ext.skrTest erreichbar sind. Texte, Felder der Seite
     und Karten gehören weiter zum Namen aus extension.yml – aus dem Bezeichner eindeutig
     zurückgewonnen, denn Namen haben nur Kleinbuchstaben. */
  Object.defineProperty(ext, "register", {
    value: function (name, api) {
      if (typeof name !== "string" || typeof api !== "function") {
        throw new TypeError("skr.ext.register(name, function (ctx) { … }) erwartet");
      }
      if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name)) {
        var suggestion = name.replace(/-([a-z0-9])/g, function (all, c) { return c.toUpperCase(); });
        throw new TypeError('skr.ext.register: "' + name + '" is no valid identifier – register the extension ' + name + ' as "' + suggestion + '"');
      }
      var extensionName = name.replace(/[A-Z]/g, function (c) { return "-" + c.toLowerCase(); });
      var ctx = Object.freeze({
        get readonly() { return mode() !== "full"; },
        guard: function (part, fn) { return guard("ext." + name + "." + part, fn); },
        sidebarCard: function (id, o) { return card(extensionName + "." + id, o || {}); },
        text: function (key, values) { return text(extensionName, key, values); },
        conditions: conditions(extensionName),
        /* Ausgetauschten Inhalt einrichten: `fn(element)` läuft für jedes Element, das die
           Vorschau austauscht, nachdem der Kern es eingerichtet hat. Immer erlaubt, auch bei
           `client_api: off`; der Aufruf ist zugleich die Zusage der Extension. */
        onContentReplaced: function (fn) {
          if (typeof fn !== "function") throw new TypeError("ctx.onContentReplaced(function (element) { … }) expected");
          promised[extensionName] = true;
          extensionReplaced.push(fn);
        },
        /* Die Einstellungen der ganzen Extension (`with` am Eintrag, Vorgaben aus ihrem Schema,
           skriptorium#490), eingefroren; ohne Einstellungen ein leeres Objekt. */
        get with() { return freeze(JSON.parse(JSON.stringify(block("skr-extension-with")[extensionName] || {}))); },
        /* Die Felder der Extension für das Layout der Seite, die für den Browser freigegeben
           sind (`x-skr-browser`) – `field(name)` liefert den Wert eines Feldes, ohne Wert oder
           ohne Freigabe `undefined`. */
        get page() {
          var fields = freeze(JSON.parse(JSON.stringify((block("skr-page-info").fields || {})[extensionName] || {})));
          return Object.freeze({
            fields: fields,
            field: function (name) { return Object.prototype.hasOwnProperty.call(fields, name) ? fields[name] : undefined; }
          });
        }
      });
      var parts = api(ctx) || {};
      var target = ext[name] || (ext[name] = {});
      Object.keys(parts).forEach(function (k) {
        if (k in target) throw new Error("skr.ext." + name + "." + k + " ist schon angemeldet");
        Object.defineProperty(target, k, { value: parts[k], enumerable: true });
      });
      return target;
    }
  });

  /* Übergabe an den Namensraum (unten) – nicht aufzählbar, danach entfernt. */
  Object.defineProperty(window, "__skrExtensions", {
    configurable: true,
    value: {
      ext: ext, mode: mode, guard: guard, run: run, replaceable: replaceable,
      contentReplaced: function (fn) { coreReplaced.push(fn); }
    }
  });
})();
(function () {
  "use strict";
  var given = window.__skrExtensions;
  delete window.__skrExtensions;
  if (window.skriptorium || !given) return;
  var ext = given.ext, mode = given.mode, guard = given.guard, run = given.run;

  /* DIE WURZEL DER SITE, absolut: Die Site kennt ihre Adresse nicht, der Browser schon.
     `<meta name="skr-root">` zeigt relativ zur Seite auf die Wurzel (`../../`); aufgelöst
     gegen die Adresse der Seite ergibt das die Wurzel, unter der die Site gerade läuft. */
  function root() {
    var m = document.querySelector('meta[name="skr-root"]');
    try { return new URL((m && m.getAttribute("content")) || "/", location.href).href; } catch (e) { return location.href; }
  }

  /* ABGEKÜNDIGTES der Client-API: Ein Teil, den der nächste Major entfernt, bleibt
     nutzbar und meldet bei der ersten Nutzung einmal je Seite eine Warnung in der Konsole,
     die seinen Ersatz nennt. Der Kern hüllt ihn so ein:
       skr._deprecated("altName", "neuerName", fn)   eine Funktion
     Gemeldet wird je Name nur einmal. */
  var reported = {};
  function deprecatedNames(name, replacementNote, fn) {
    return function () {
      if (!reported[name]) {
        reported[name] = true;
        if (window.console && console.warn) {
          console.warn("skr." + name + " is deprecated" + (replacementNote ? " – use skr." + replacementNote : "") +
            "; it is removed with the next major version of the Skriptorium.");
        }
      }
      return fn.apply(this, arguments);
    };
  }

  /* DATEN EINES BAUSTEINS (`forms.yaml` am Baustein): Schreibt der Autor ihn als Codeblock,
     trägt das Element die Daten als JSON (`data-skr-data`) und je Markdown-Feld ein verborgenes
     Kind, das die Engine gerendert hat (`data-skr-field`, ein JSON-Pointer). componentData gibt
     die Daten mit diesen Feldern als HTML zurück – inline ohne <p> –, wie `element.data` beim
     Umwandeln; ohne Daten null. Ein Helfer, keine Steuerung: immer verfügbar.
     TEILE (`inserts` am Baustein): Trägt das Element `data-skr-parts` (die Beschreibung seiner
     Teile), gibt componentData die Teile zurück wie `element.data` beim Umwandeln
     (componentData in authored.mjs) – je erklärtem Teil ein Schlüssel, mit `multiple` eine
     Liste, sonst der Teil oder null; ein Teil { form: "yaml", data } oder { form: "markdown",
     html, inserts } – `html` sein Inneres ohne die Teile darin, so, wie es jetzt im Dokument
     steht. Ein Teil gehört dem innersten Teil oder Baustein, der ihn umschließt. */
  function componentData(el) {
    if (el && el.hasAttribute("data-skr-parts")) {
      var description;
      try { description = JSON.parse(el.getAttribute("data-skr-parts")); } catch (e) { return null; }
      return partsOf(el, description);
    }
    return yamlData(el);
  }
  /* Die Teile, die `container` selbst gehören – nicht einem Teil oder Baustein darin. */
  function ownParts(container) {
    return Array.prototype.filter.call(container.querySelectorAll("[data-skr-part]"), function (p) {
      return p.parentElement.closest("[data-skr-part], [data-skr-parts]") === container;
    });
  }
  function partsOf(container, description) {
    var own = ownParts(container), out = {};
    Object.keys(description || {}).forEach(function (name) {
      var d = description[name] || {};
      var parts = own.filter(function (p) { return p.getAttribute("data-skr-part") === name; }).map(function (p) {
        if (p.getAttribute("data-skr-form") === "yaml") return { form: "yaml", data: yamlData(p) };
        var copy = p.cloneNode(true);
        ownParts(copy).forEach(function (x) { x.remove(); });
        return { form: "markdown", html: copy.innerHTML.trim(), inserts: partsOf(p, d.inserts) };
      });
      out[name] = d.multiple ? parts : (parts.length ? parts[0] : null);
    });
    return out;
  }
  function yamlData(el) {
    if (!el || el.getAttribute("data-skr-form") !== "yaml") return null;
    var data;
    try { data = JSON.parse(el.getAttribute("data-skr-data")); } catch (e) { return null; }
    Array.prototype.forEach.call(el.children, function (f) {
      var pointer = f.getAttribute("data-skr-field");
      if (pointer === null) return;
      var html = f.innerHTML.trim();
      if (f.getAttribute("data-skr-field-kind") === "inline") html = html.replace(/^<p>([\s\S]*)<\/p>$/, "$1");
      var keys = pointer.split("/").slice(1).map(function (k) { return k.replace(/~1/g, "/").replace(/~0/g, "~"); });
      var target = data;
      for (var i = 0; i < keys.length - 1 && target; i++) target = target[keys[i]];
      if (target && typeof target === "object" && keys.length) target[keys[keys.length - 1]] = html;
    });
    return data;
  }

  /* BEREIT: erst der Kern, dann die übrigen Anmeldungen, zuletzt `skr-ready`. */
  var done = false, core = [], others = [];
  function ready(fn, isCore) {
    if (typeof fn !== "function") throw new TypeError("skr.ready(function () { … }) erwartet");
    if (done) { run(fn); return; }
    (isCore ? core : others).push(fn);
  }
  function start() {
    if (done) return;
    while (core.length) run(core.shift());
    while (others.length) run(others.shift());
    done = true;
    document.dispatchEvent(new CustomEvent("skr-ready"));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else setTimeout(start, 0);

  /* LAYOUTS (experimentell): Das Skript eines Layouts meldet seine Methoden an, während es lädt –
     skr.layouts.define("«paket».«layout»", { close: function () { … } }). Daraus baut der Kern
     beim `DOMContentLoaded` je Layout der Kette am <body> (`data-skr-layouts`, das eigene zuerst)
     ein Objekt, dessen Prototyp das des Layouts ist, von dem es erbt (client.js, `layoutChain`):
     So hat ein Erbe von skriptorium.stage deren close(), ohne es nachzubauen, und darf eine
     Methode des Vorfahren überschreiben. Die Skripte laden mit `defer` vor dem Ereignis – darum
     steht `define` hier, im ersten Skript, und der Kern versiegelt die Anmeldungen, sobald er
     die Objekte baut (`_layouts`): Wer später anmeldet, käme in keinem Objekt mehr an und
     bekommt einen Fehler statt einer Methode, die nie erscheint. Je Layout darf ein Name nur
     einmal vorkommen; `name`, `chain` und `is` trägt der Kern selbst. Ohne Client-API
     (`client_api: off`) baut der Kern nichts, `define` bleibt aber – die Skripte brechen
     nicht. */
  var layoutDefs = {}, layoutsSealed = false, RESERVED = ["name", "chain", "is"];
  var layouts = {};
  Object.defineProperty(layouts, "define", {
    enumerable: true,
    value: function (name, methods) {
      if (typeof name !== "string" || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*\.[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name)) {
        throw new TypeError("skr.layouts.define: long name «package».«layout» expected, such as \"probe.simulation\"");
      }
      if (!methods || typeof methods !== "object") throw new TypeError("skr.layouts.define(name, { … }) expected");
      if (layoutsSealed) throw new Error('skr.layouts.define("' + name + '"): too late – define while the script loads, not in skr.ready');
      var target = layoutDefs[name] || (layoutDefs[name] = {});
      Object.keys(methods).forEach(function (k) {
        if (RESERVED.indexOf(k) >= 0 || Object.prototype.hasOwnProperty.call(target, k)) throw new Error("skr.layouts.define: " + name + "." + k + " is reserved or defined already");
        target[k] = methods[k];
      });
    }
  });

  var skr = {};
  Object.defineProperty(skr, "storage", { value: window.__skrStorage, enumerable: true });
  delete window.__skrStorage;
  Object.defineProperty(skr, "ext", { value: ext, enumerable: true });
  Object.defineProperty(skr, "layouts", { value: layouts, enumerable: true });
  Object.defineProperty(skr, "ready", { value: function (fn) { ready(fn, false); }, enumerable: true });
  Object.defineProperty(skr, "componentData", { value: componentData, enumerable: true });
  /* Für den Kern: Einstellung, Schranke und Wurzel der Site – nicht Teil der öffentlichen API. */
  Object.defineProperty(skr, "_mode", { value: mode });
  Object.defineProperty(skr, "_guard", { value: guard });
  Object.defineProperty(skr, "_root", { value: root });
  Object.defineProperty(skr, "_deprecated", { value: deprecatedNames });
  Object.defineProperty(skr, "_ready", { value: function (fn) { ready(fn, true); } });
  /* Ausgetauschter Inhalt: die Einrichtung des Kerns anmelden (client.js) und fragen, ob die
     Vorschau austauschen darf (Vorschau, replace.js). */
  Object.defineProperty(skr, "_contentReplaced", { value: given.contentReplaced });
  Object.defineProperty(skr, "_replaceable", { value: given.replaceable });
  /* Die angemeldeten Methoden je Layout – und ab jetzt keine weiteren (client.js). */
  Object.defineProperty(skr, "_layouts", { value: function () { layoutsSealed = true; return layoutDefs; } });

  window.skriptorium = window.skr = skr;
})();
