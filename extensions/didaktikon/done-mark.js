/* =============================================================================
   Als erledigt speichern – `skr.ext.didaktikon.doneMark` (#579, #643)
   -----------------------------------------------------------------------------
   Für die Übung (exercise.js) und die Themenseite (subject.js); gehört zu `done.css`. Den Stand
   hält done.js (`skr.ext.didaktikon.done`), das vorher lädt.

     doneMark.mount(art)   setzt beides auf die Seite; `art` ist `exercise` oder `subject` und
                           wählt die Texte (`exerciseDone…`, `subjectDone…`)

   - AM ENDE DES INHALTS steht „Diese Übung/dieses Thema als erledigt speichern“. Ist die Seite
     erledigt, steht dort, dass sie es ist, und „Wieder als offen markieren“.
   - IM KOPF neben dem Titel steht dann die Marke „Erledigt“ mit grünem Haken (`skr-badge`, in
     der Überschrift von `skr-guide-hero` – beides stabile Namen des Skriptoriums). Beim
     Überfahren oder mit dem Fokus darin erscheint in ihr ein Knopf „Rückgängig“ (Pfeil zurück).
   Was sich ändert, geht an Screenreader (Live-Region).

   Setzt ein anderes Skript den Stand dieser Seite, zieht beides nach (`skr-didaktikon-donechange`,
   #748) – ohne Ansage, die gilt nur dem eigenen Klick. Den Stand liest es nach jeder Änderung neu,
   statt das Ereignis zu deuten: Es kann eine andere Sprachfassung derselben Seite nennen (#787).
   Die Kennung der Seite kennt done.js erst ab `skr.ready` (#776) – dann liest es noch einmal.

   OHNE JAVASCRIPT gibt es beides nicht: Gemerkt wird nur im Browser.

   ZWEIMAL GELADEN, EINMAL ANGEMELDET – wie payload.js.
   ============================================================================= */
(function () {
  "use strict";
  var ext = window.skr && window.skr.ext;
  if (!ext || (ext.didaktikon && "doneMark" in ext.didaktikon)) { return; }

  var ctx = null;
  var KLASSE = "skr-didaktikon-done";

  function element(tag, klasse, text) {
    var el = document.createElement(tag);
    if (klasse) { el.setAttribute("class", klasse); }
    if (text !== undefined) { el.textContent = String(text); }
    return el;
  }

  function mount(art) {
    function T(schluessel) { return ctx.text(art + schluessel); }
    var done = ext.didaktikon && ext.didaktikon.done;
    var inhalt = document.querySelector(".skr-guide-main");
    if (!done || !inhalt) { return; }

    var pfad = done.path();

    /* --- Am Ende des Inhalts -------------------------------------------------------- */

    var bereich = element("section", KLASSE);
    bereich.setAttribute("aria-label", T("DoneSection"));
    var hinweis = element("p", KLASSE + "__note");
    hinweis.appendChild(done.icon("check", KLASSE + "__icon"));
    hinweis.appendChild(element("span", null, T("DoneNote")));
    var speichern = element("button", "skr-btn skr-btn--primary " + KLASSE + "__save");
    speichern.setAttribute("type", "button");
    speichern.appendChild(done.icon("check", KLASSE + "__icon"));
    speichern.appendChild(element("span", null, T("DoneSave")));
    var oeffnen = element("button", "skr-btn skr-btn--ghost " + KLASSE + "__reopen");
    oeffnen.setAttribute("type", "button");
    oeffnen.appendChild(done.icon("undo", KLASSE + "__icon"));
    oeffnen.appendChild(element("span", null, T("DoneReopen")));
    var status = element("p", "skr-visually-hidden");
    status.setAttribute("role", "status");
    bereich.appendChild(hinweis);
    bereich.appendChild(speichern);
    bereich.appendChild(oeffnen);
    bereich.appendChild(status);
    inhalt.appendChild(bereich);

    /* --- Die Marke im Kopf ---------------------------------------------------------- */

    var marke = element("span", "skr-badge " + KLASSE + "-tag");
    marke.appendChild(done.icon("check", KLASSE + "-tag__icon"));
    marke.appendChild(element("span", KLASSE + "-tag__label", T("DoneTag")));
    var zurueck = element("button", KLASSE + "-tag__undo");
    zurueck.setAttribute("type", "button");
    zurueck.setAttribute("aria-label", T("DoneUndo"));
    zurueck.setAttribute("title", T("DoneUndo"));
    zurueck.appendChild(done.icon("undo", KLASSE + "-tag__icon"));
    marke.appendChild(zurueck);
    var kopf = document.querySelector(".skr-guide-hero");
    var titel = kopf && kopf.querySelector("h1");
    if (titel) { titel.appendChild(marke); }

    /* --- Stand ---------------------------------------------------------------------- */

    function zeigen(erledigt) {
      bereich.classList.toggle(KLASSE + "--done", erledigt);
      hinweis.hidden = !erledigt;
      speichern.hidden = erledigt;
      oeffnen.hidden = !erledigt;
      marke.hidden = !erledigt;
    }

    function setzen(erledigt, fokus) {
      done.set(pfad, erledigt);
      zeigen(erledigt);
      status.textContent = T(erledigt ? "DoneSaved" : "DoneReopened");
      if (fokus) { fokus.focus({ preventScroll: true }); }
    }

    speichern.addEventListener("click", function () { setzen(true, oeffnen); });
    oeffnen.addEventListener("click", function () { setzen(false, speichern); });
    zurueck.addEventListener("click", function () { setzen(false, speichern); });

    function lesen() { zeigen(done.get(pfad)); }
    window.addEventListener("skr-didaktikon-donechange", lesen);

    lesen();
    if (typeof window.skr.ready === "function") { window.skr.ready(lesen); }
  }

  ext.register("didaktikon", function (c) {
    ctx = c;
    return { doneMark: Object.freeze({ mount: mount }) };
  });
})();
