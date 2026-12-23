/* =============================================================================
   Katalog der Schulungen – Baustein `skr-didaktikon-training-catalog` (#625), nur in der Vorschau
   -----------------------------------------------------------------------------
   Im Bau setzt die Umwandlung die Karten ins HTML (build/training-catalog.mjs); dort hat
   der Baustein schon seine Liste oder seinen Hinweis, und dieses Skript tut nichts. Die
   Vorschau läuft ohne Umwandlung: Der Rahmen trägt nur die Einträge, die process-pages
   ihm gegeben hat (`skr.componentData`). Daraus baut dieses Skript dasselbe Markup wie
   lib/training-catalog.mjs – Titel als Verweis, Dauer, Teaser, Schlagworte, Aufruf –,
   damit die Vorschau zeigt, was der Bau zeigt.
   ============================================================================= */
(function () {
  "use strict";
  var ctx = null;
  var C = "skr-didaktikon-training-catalog";
  var dom = window.skr.ext.didaktikon.dom;
  function T(schluessel) { return ctx.text(schluessel); }

  window.skr.ext.register("didaktikon", function (c) { ctx = c; return {}; });

  function dauer(tage) {
    var lang = document.documentElement.lang || "de";
    return T(tage === 1 ? "trainingDaysOne" : "trainingDays").replace("{days}", new Intl.NumberFormat(lang).format(tage));
  }

  function absatz(klasse, text) { return dom.element("p", klasse, text); }

  function karte(e) {
    var li = dom.element("li", C + "__card");
    var kopf = dom.element("p", C + "__head");
    var titel = dom.element("span", C + "__title");
    dom.insert(titel, dom.inline(e.link));
    kopf.appendChild(titel);
    if (typeof e.days === "number") {
      kopf.appendChild(document.createTextNode(" "));
      kopf.appendChild(dom.element("span", C + "__duration", dauer(e.days)));
    }
    li.appendChild(kopf);
    if (e.teaser) { li.appendChild(absatz(C + "__teaser", e.teaser)); }
    if (Array.isArray(e.topics) && e.topics.length) {
      var chips = dom.element("ul", C + "__topics");
      e.topics.forEach(function (t) { chips.appendChild(dom.element("li", "", t)); });
      li.appendChild(chips);
    }
    var auf = absatz(C + "__open", T("trainingCatalogOpen") + " →");
    auf.setAttribute("aria-hidden", "true");
    li.appendChild(auf);
    return li;
  }

  function leer(daten, trainer) {
    var themen = Array.isArray(daten.topics) ? daten.topics : [];
    if (themen.length) { return absatz(C + "__empty", T("trainingCatalogNoMatch").replace("{topics}", themen.join(", "))); }
    var kasten = dom.element("div", C + "__empty");
    kasten.appendChild(absatz("", T("trainingCatalogEmpty")));
    if (trainer) { kasten.appendChild(absatz(C + "__hint", T("trainingCatalogEmptyHint"))); }
    return kasten;
  }

  function zeigen(wurzel) {
    if (wurzel.querySelector("." + C + "__list, ." + C + "__empty")) { return; }
    var daten = window.skr.componentData ? window.skr.componentData(wurzel) : null;
    if (!daten || !Array.isArray(daten.trainings)) { return; }
    var zielgruppe = document.body.getAttribute("data-skr-audience");
    var eintraege = daten.trainings.filter(function (e) {
      return !zielgruppe || !Array.isArray(e.audiences) || e.audiences.indexOf(zielgruppe) >= 0;
    });
    if (!eintraege.length) { wurzel.appendChild(leer(daten, zielgruppe === "trainer")); return; }
    var liste = dom.element("ul", C + "__list");
    eintraege.forEach(function (e) { liste.appendChild(karte(e)); });
    wurzel.appendChild(liste);
  }

  document.querySelectorAll("." + C).forEach(zeigen);
})();
