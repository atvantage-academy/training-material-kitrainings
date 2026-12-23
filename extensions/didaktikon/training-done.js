/* =============================================================================
   Erledigtes auf der Startseite – Layout `training` der Erweiterung Didaktikon (#643)
   -----------------------------------------------------------------------------
   Gehört zu `done.css`; den Stand hält done.js, das vorher lädt. In der Ansicht „Themen“ der
   Startseite (`#subjects`, slots/training/content.after.mjs) – bei Lernenden die Themen je
   Kategorie, bei Trainer:innen der Tagesplan mit dem Material jedes Themas – steht hinter jedem
   Verweis auf eine erledigte Seite ein grüner Haken: ein Thema, das auf seiner Seite als
   erledigt gespeichert ist, eine Übung ebenso. Das Wort „Erledigt“ hört nur ein Screenreader.

   Nur zeigen, nicht setzen: Den Stand ändert die Seite selbst (done-mark.js), die Übungen auch
   die Materialübersicht (materials.js) – die ihre Haken selbst setzt.

   Ändert sich der Stand auf dieser Seite (`skr-didaktikon-donechange`, #748), kommt der Haken
   hinzu oder geht – ohne Neuladen. Gelesen wird dann jeder Verweis neu: Das Ereignis kann eine
   Seite über eine andere Sprachfassung oder nur über ihre Kennung nennen (#776, #787).

   OHNE JAVASCRIPT gibt es keine Haken: Gemerkt wird nur im Browser.
   ============================================================================= */
(function () {
  "use strict";

  var ctx = null;
  window.skr.ext.register("didaktikon", function (c) { ctx = c; return {}; });

  var done = window.skr.ext.didaktikon && window.skr.ext.didaktikon.done;
  var ansicht = document.getElementById("subjects");
  if (!done || !ansicht) { return; }

  function haken() {
    var marke = document.createElement("span");
    marke.setAttribute("class", "skr-didaktikon-done-mark");
    marke.appendChild(done.icon("check"));
    var wort = document.createElement("span");
    wort.setAttribute("class", "skr-visually-hidden");
    wort.textContent = ctx.text("trainingDoneMark");
    marke.appendChild(wort);
    return marke;
  }

  // Je Verweis auf eine Seite der Unterlage ihr Pfad – kein Sprung in die Seite, keine fremde Adresse.
  var verweise = [];
  Array.prototype.slice.call(ansicht.querySelectorAll("a")).forEach(function (a) {
    var ziel = a.getAttribute("href");
    if (!ziel || ziel.charAt(0) === "#" || /^[a-z][a-z0-9+.-]*:/i.test(ziel)) { return; }
    verweise.push({ a: a, path: done.path(ziel), mark: null });
  });

  function zeigen(v, erledigt) {
    if (erledigt && !v.mark) { v.mark = v.a.parentNode.insertBefore(haken(), v.a.nextSibling); }
    if (!erledigt && v.mark) { v.mark.remove(); v.mark = null; }
  }

  function lesen() { verweise.forEach(function (v) { zeigen(v, done.get(v.path)); }); }

  lesen();
  window.addEventListener("skr-didaktikon-donechange", lesen);
})();
