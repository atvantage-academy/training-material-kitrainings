/* =============================================================================
   Simulation: die Adresse – `skr.ext.didaktikon.simulationAddress`
   -----------------------------------------------------------------------------
   Der aktuelle Schritt steht im Fragment (#/3) – reload-fest und verlinkbar. Den Teil zwischen
   `#/` und `?` liest und schreibt `skr.state`; die Simulation meldet sich dort als Layout an
   (simulation.js) und rechnet hier um. Dahinter steht der Zustand der Bausteine auf der Bühne
   (#/3?open=loesung). Nur für simulation.js.

     address.path(model)          der Teil für die Adresse: `3`, `«id»/3` oder `overview`
     address.apply(model, teil)   den Teil herstellen; liefert, wie neu zu zeichnen ist, oder null
     address.capture(an)          `?capture` in die Adresse schreiben oder herausnehmen
     address.captureRequested(suche)   ob die Adresse im Capture-Modus öffnet
   ============================================================================= */
(function () {
  "use strict";

  function path(model) {
    if (model.overview) return "overview";
    if (model.several() && model.scenario().id) return model.scenario().id + "/" + (model.index + 1);
    return String(model.index + 1);
  }

  /* Erlaubte Formen: `3` (eine Simulation ohne Szenarien), `«id»/3` und `overview`. Die Kennung
     statt einer Nummer, damit ein Verweis aus dem Regiebuch das Umsortieren der Szenarien
     überlebt. */
  function read(model, p) {
    if (/^overview\/?$/.test(p) && model.several()) { model.overview = true; return; }
    var m = /^([A-Za-z0-9_-]+)\/(\d+)$/.exec(p);
    if (m) {
      var hit = model.find(m[1]);
      if (hit >= 0) {
        model.scIndex = hit;
        model.overview = false;
        model.index = model.limit(parseInt(m[2], 10) - 1);
      }
      return;
    }
    m = /^(\d+)$/.exec(p);
    if (m) {
      model.overview = false;
      model.index = model.limit(parseInt(m[1], 10) - 1);
    }
  }

  /* Ohne Wechsel null. Nur innerhalb desselben Szenarios hat ein Wechsel eine Richtung. */
  function apply(model, p) {
    var previous = model.index, wasOverview = model.overview, wasScenario = model.scIndex;
    read(model, p);
    if (previous === model.index && wasOverview === model.overview && wasScenario === model.scIndex) return null;
    var same = !wasOverview && !model.overview && wasScenario === model.scIndex;
    return same
      ? { from: previous, direction: model.index > previous ? 1 : -1 }
      : { from: model.index, direction: 0 };
  }

  /* `?capture` bleibt in der Adresse stehen, damit ein Neuladen (oder ein Link an die
     Aufzeichnungs-Maschine) im selben Zustand landet. Der Schritt steht weiterhin im Fragment
     (#/3) – beides zusammen beschreibt die Ansicht. */
  function capture(on) {
    var url = new URL(location.href);
    if (on) url.searchParams.set("capture", "");
    else url.searchParams.delete("capture");
    // `URL` hängt an einen wertlosen Parameter ein „=“ – das sieht in der
    // Adresszeile nach Fehler aus und ist beim Vorlesen lästig. Die Bereinigung
    // läuft auf der SUCHE allein: An der zusammengesetzten Adresse folgt auf
    // „capture=“ das Fragment (#/3), also weder „&“ noch das Ende.
    var search = url.search.replace(/([?&])capture=(?=&|$)/, "$1capture");
    history.replaceState(null, "", url.pathname + search + url.hash);
    window.dispatchEvent(new CustomEvent("skr-urlchange"));
  }

  function captureRequested(search) {
    return /[?&]capture(=|&|$)/.test(search || "");
  }

  window.skr.ext.register("didaktikon", function () {
    return { simulationAddress: Object.freeze({ path: path, apply: apply, capture: capture, captureRequested: captureRequested }) };
  });
})();
