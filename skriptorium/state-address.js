/* =============================================================================
   Skriptorium – Form des Zustands in der Adresse
   -----------------------------------------------------------------------------
   Ein Teil des Seitenskripts (core.js), vor state.js: zerlegt das Fragment in Sprungmarke, Teil
   des Layouts und Werte, kodiert sie und schreibt die Adresse neu (`core.stateAddress`). Wer
   welche Werte führt, verwaltet state.js.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;

  /* ==========================================================================
     DIE FORM DES ZUSTANDS IN DER ADRESSE (`skr.state`, state.js)
     --------------------------------------------------------------------------
         #«anker»                 klassische Sprungmarke - unverändert, wie bisher
         #/?open=a,b              nur Zustand
         #/«anker»?open=a,b       Sprungmarke UND Zustand

     Der führende Schrägstrich ist das Erkennungszeichen: Ohne ihn ist das Fragment
     eine gewöhnliche Sprungmarke, und jeder bestehende Verweis funktioniert weiter.
     Der Preis dieser Form ist, dass der Browser bei `#/…` nicht mehr von selbst
     springt (kein Element hat diese ID) - das übernimmt `jump()` in state.js.

     `open` ist der Schlüssel der Bausteine, die auf- und zugehen. Er führt IDs,
     keine Nummern: `#/?open=windows,hinweis` überlebt das Umsortieren der Seite,
     `#/?open=2,5` nicht.

     GESCHRIEBEN WIRD MIT `replaceState`, nicht über `location.hash`: Letzteres
     SPRINGT zum Ziel (die Seite scrollte bei jedem Klick) und legt je Bedienung
     einen Verlaufseintrag an - wer fünfmal umschaltet, müsste fünfmal zurück, um
     die Seite zu verlassen. `replaceState` löst kein `hashchange` aus; deshalb
     geht zusätzlich `skr-urlchange` hinaus, auf das der QR-Code hört.
     ========================================================================== */

  function foreignFragment() {
    var block = document.getElementById("skr-page-info");
    if (!block) return false;
    try { return ((JSON.parse(block.textContent) || {}).runtimeFragments || []).length > 0; } catch (e) { return false; }
  }

  /* Aus dem Fragment werden Sprungmarke und Werte. Alles, was nicht mit `/`
     beginnt, ist eine gewöhnliche Sprungmarke und hat keine Werte. Hat sich ein
     Layout angemeldet (`withOwner`), ist der Teil vor `?` seiner (`path`) und keine
     Sprungmarke. */
  function parse(withOwner) {
    var raw = location.hash || "";
    if (raw.charAt(0) === "#") { raw = raw.slice(1); }
    if (raw.charAt(0) !== "/") { return { anchor: withOwner ? "" : decode(raw), path: "", values: {}, raw: {} }; }
    raw = raw.slice(1);
    var sep = raw.indexOf("?");
    var anchor = decode(sep === -1 ? raw : raw.slice(0, sep));
    var values = {};
    var undecoded = {};   /* je Schlüssel der Wert, wie er dasteht - für Listen */
    if (sep !== -1) {
      raw.slice(sep + 1).split("&").forEach(function (pair) {
        if (!pair) { return; }
        var i = pair.indexOf("=");
        var k = decode(i === -1 ? pair : pair.slice(0, i));
        undecoded[k] = i === -1 ? "" : pair.slice(i + 1);
        values[k] = decode(undecoded[k]);
      });
    }
    return withOwner ? { anchor: "", path: anchor, values: values, raw: undecoded } : { anchor: anchor, path: "", values: values, raw: undecoded };
  }

  /* LISTEN: Jedes Element ist für sich kodiert, das trennende Komma steht nackt da.
     Ein Komma IM Element wird so `%2C` und bleibt von dem trennenden unterscheidbar.
     Leere Elemente entfallen - `[]` und `[""]` sähen sonst gleich aus. */
  function listWire(value) {
    return [].concat(value).map(function (v) {
      return (v === null || v === undefined) ? "" : String(v);
    }).filter(function (v) { return v !== ""; }).map(encodeURIComponent).join(",");
  }

  function listOf(raw) {
    return raw ? raw.split(",").map(decode).filter(function (v) { return v !== ""; }) : [];
  }

  /* Der Wert so, wie er in der Adresse steht; `null`, wenn `read` keinen liefert. */
  function wire(t, value) {
    if (value === null || value === undefined) { return null; }
    return t.list ? listWire(value) : encode(String(value));
  }

  /* Was `apply` bekommt: eine Zeichenkette, bei Listen ein Array. */
  function given(t, now) {
    return t.list ? listOf(now.raw[t.key]) : now.values[t.key];
  }

  /* Eine von Hand getippte Adresse darf kaputt sein - sie führt dann in den
     Ausgangszustand und nicht in eine Ausnahme. */
  function decode(text) {
    try { return decodeURIComponent(text); } catch (e) { return text; }
  }

  function encode(text) {
    /* Kommas bleiben lesbar: `open=a,b` ist eine Liste, keine Kodierung. */
    return encodeURIComponent(text).replace(/%2C/g, ",");
  }

  /* Der Teil des Layouts behält seine Schrägstriche: `schritte/2` steht so in der
     Adresse, wie das Layout es unter `fragments` anmeldet. */
  function encodePath(text) {
    return encode(text).replace(/%2F/g, "/");
  }

  /* Das neue Fragment: Mit Layout steht vorn sein Teil, sonst die Sprungmarke (`head`, schon
     kodiert); dahinter je Schlüssel, der vom Ausgangszustand abweicht, sein Wert. */
  function compose(head, values, withOwner) {
    var key = Object.keys(values);
    if (!key.length) {
      return !head ? "" : withOwner ? "#/" + head : "#" + head;
    }
    return "#/" + head + "?" + key.map(function (k) {
      return encode(k) + "=" + values[k];
    }).join("&");
  }

  /* NUR DER TEIL DES LAYOUTS ist neu (`head`, unkodiert), der Rest ab `?` bleibt, wie er
     dasteht. */
  function ownerHash(head) {
    var raw = location.hash || "";
    var rest = raw.charAt(1) === "/" ? raw.replace(/^[^?]*/, "") : "";
    return head || rest ? "#/" + encodePath(head) + rest : "";
  }

  /* Die Adresse neu schreiben, wenn sich das Fragment ändert – mit `replaceState` und
     `skr-urlchange` (siehe oben). */
  function replace(fresh) {
    if (fresh === (location.hash || "")) { return; }
    if (!window.history || !window.history.replaceState) { return; }
    /* Ohne Fragment bleibt die Adresse ohne `#` stehen - ein nacktes `#` wäre
       ein sichtbarer Rest von etwas, das nicht mehr da ist. */
    window.history.replaceState(null, "", fresh || (location.pathname + location.search));
    window.dispatchEvent(new CustomEvent("skr-urlchange"));
  }

  core.stateAddress = {
    parse: parse, decode: decode, encode: encode, encodePath: encodePath, wire: wire, given: given,
    foreignFragment: foreignFragment, compose: compose, ownerHash: ownerHash, replace: replace
  };
})();
