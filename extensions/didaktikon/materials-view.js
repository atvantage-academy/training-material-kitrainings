/* =============================================================================
   Materialübersicht: die Darstellung – `skr.ext.didaktikon.materialsView`
   -----------------------------------------------------------------------------
   Baut die Bedienung in die Übersicht, die der Bau schreibt, und zeigt, was der Zustand
   (materials-state.js) und done.js sagen. Ändert keinen Zustand. Nur für materials.js.

     materialsView.group(thema)         die Überschrift einer Gruppe wird ein Knopf; liefert
                                        `{ id, topic, button, columns }` oder `null` ohne `<h3>`
     materialsView.showGroup(g, offen)  eine Gruppe auf- oder zuklappen
     materialsView.toolbar(uebersicht, index)   die Leiste über den Gruppen, siehe dort
     materialsView.showSearch(leiste, gruppen, ergebnis)   was die Suche findet
     materialsView.exercise(li, done)   Marke und Knopf hinter einer Übung; `null` ohne Verweis
     materialsView.mark(uebung, erledigt, done)   eine Übung als erledigt oder offen zeigen
     materialsView.progress(leiste, erledigt, gesamt)   „x von y erledigt“ und der Knopf daneben
     materialsView.announce(leiste, schluessel, werte)   eine Ansage nur für Screenreader

   DIE TEXTE KOMMEN AUS DER ERWEITERUNG (texts/«sprache».yml) – über `ctx.text` in der
   Sprache der Seite; ein Theme darf sie ändern.
   ============================================================================= */
(function () {
  "use strict";

  var ctx = null;
  var dom = window.skr.ext.didaktikon.dom;
  function T(schluessel, werte) { return ctx.text(schluessel, werte); }

  var KLASSE = "skr-didaktikon-materials";
  var ZU = KLASSE + "__topic--closed";
  var ERLEDIGT = KLASSE + "__item--done";

  function liste(knoten) { return Array.prototype.slice.call(knoten); }

  /* --- Gruppen ----------------------------------------------------------------------- */

  function group(thema) {
    var kopf = thema.querySelector("h3");
    if (!kopf) { return null; }
    var knopf = dom.button(KLASSE + "__toggle");
    /* Der Text der Überschrift wandert in den Knopf; ein Anker daneben bleibt außerhalb –
       ein Verweis in einem Knopf wäre nicht bedienbar. */
    liste(kopf.childNodes).forEach(function (kind) {
      if (kind.tagName !== "A") { knopf.appendChild(kind); }
    });
    kopf.insertBefore(knopf, kopf.firstChild);
    var spalten = liste(thema.querySelectorAll("." + KLASSE + "__col")).map(function (spalte) {
      return {
        el: spalte,
        exercises: spalte.classList.contains(KLASSE + "__col--exercises"),
        items: liste(spalte.querySelectorAll("li"))
      };
    });
    return { id: kopf.getAttribute("id"), topic: thema, button: knopf, columns: spalten };
  }

  function showGroup(g, offen) {
    g.button.setAttribute("aria-expanded", offen ? "true" : "false");
    g.topic.classList.toggle(ZU, !offen);
  }

  /* --- Die Leiste über den Gruppen ---------------------------------------------------- */

  /* Suchfeld mit Beschriftung, Live-Region für die Treffer, darunter in eigener Zeile der
     Fortschritt – nur, wenn die Übersicht Übungen hat (siehe progress) – und die Ansage.
     Liefert `{ field, status, announce, progress, count, reset }`. */
  function toolbar(uebersicht, index) {
    var leiste = dom.element("div", KLASSE + "__tools");
    var feldId = "skr-didaktikon-materials-search" + (index ? "-" + index : "");
    var beschriftung = dom.element("label", KLASSE + "__search-label", T("materialsSearch"));
    beschriftung.setAttribute("for", feldId);
    var feld = dom.element("input", KLASSE + "__search");
    feld.setAttribute("type", "search");
    feld.setAttribute("id", feldId);
    feld.setAttribute("autocomplete", "off");
    var el = { field: feld, status: liveRegion(KLASSE + "__status"), progress: dom.element("div", KLASSE + "__progress"),
      count: dom.element("span", KLASSE + "__count"), reset: dom.button(KLASSE + "__reset", T("materialsReset")),
      /* Was das Abhaken ändert, hört nur ein Screenreader; zu sehen ist es am Haken und an
         „x von y erledigt“. */
      announce: liveRegion("skr-visually-hidden " + KLASSE + "__announce") };
    el.reset.hidden = true;
    el.progress.hidden = true;
    el.progress.appendChild(el.count);
    el.progress.appendChild(el.reset);
    [beschriftung, feld, el.status, el.progress, el.announce].forEach(function (k) { leiste.appendChild(k); });
    uebersicht.insertBefore(leiste, uebersicht.firstChild);
    return el;
  }

  /* Die Live-Region steht von Anfang an da, sonst liest ein Screenreader die erste Meldung
     nicht vor. */
  function liveRegion(klasse) {
    var p = dom.element("p", klasse);
    p.setAttribute("role", "status");
    return p;
  }

  function showSearch(leiste, gruppen, ergebnis) {
    gruppen.forEach(function (g, i) {
      var r = ergebnis.groups[i];
      g.columns.forEach(function (s, j) {
        s.items.forEach(function (li, k) { li.hidden = !r.columns[j].items[k]; });
        s.el.hidden = r.columns[j].hidden;
      });
      g.topic.hidden = r.hidden;
      showGroup(g, r.open);
    });
    leiste.status.textContent = !ergebnis.term ? "" : ergebnis.hits ? T("materialsHits", { count: ergebnis.hits }) : T("materialsNoHits");
  }

  /* --- Erledigt ---------------------------------------------------------------------- */

  function exercise(li, done) {
    var verweis = li.querySelector("a");
    var ziel = verweis && verweis.getAttribute("href");
    if (!ziel) { return null; }
    var u = { li: li, path: done.path(ziel), title: verweis.textContent.trim() };
    u.badge = dom.element("span", KLASSE + "__badge");
    u.badge.appendChild(done.icon("check", KLASSE + "__icon"));
    u.badge.appendChild(dom.element("span", "skr-visually-hidden", T("materialsDoneBadge")));
    u.button = dom.button(KLASSE + "__mark");
    li.classList.add(KLASSE + "__item");
    li.appendChild(u.badge);
    li.appendChild(u.button);
    return u;
  }

  function mark(u, erledigt, done) {
    u.li.classList.toggle(ERLEDIGT, erledigt);
    u.badge.hidden = !erledigt;
    var text = T(erledigt ? "materialsMarkOpen" : "materialsMarkDone", { title: u.title });
    u.button.setAttribute("aria-label", text);
    u.button.setAttribute("title", text);
    u.button.textContent = "";
    u.button.appendChild(done.icon(erledigt ? "undo" : "check", KLASSE + "__icon"));
  }

  function progress(leiste, erledigt, gesamt) {
    leiste.progress.hidden = !gesamt;
    leiste.count.textContent = T("materialsProgress", { done: erledigt, total: gesamt });
    leiste.reset.hidden = !erledigt;
  }

  function announce(leiste, schluessel, werte) { leiste.announce.textContent = T(schluessel, werte); }

  window.skr.ext.register("didaktikon", function (c) {
    ctx = c;
    return {
      materialsView: Object.freeze({
        group: group, showGroup: showGroup, toolbar: toolbar, showSearch: showSearch,
        exercise: exercise, mark: mark, progress: progress, announce: announce
      })
    };
  });
})();
