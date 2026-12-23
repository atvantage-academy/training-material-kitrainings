/* =============================================================================
   Voraussetzungen einer Übung – Layout `exercise` der Erweiterung Didaktikon (#624)
   -----------------------------------------------------------------------------
   Gehört zu exercise.css; den Stand hält done.js, das vorher lädt. Der Kasten „Baut auf auf“
   (slots/exercise/content.top.mjs) nennt die Übungen der Themen, auf denen das Thema dieser
   Übung aufbaut. Jede davon, die in diesem Browser erledigt ist, bekommt einen grünen Haken;
   das Wort „erledigt“ hört nur ein Screenreader. Ein Eintrag ist erledigt, wenn alle seine
   Übungen es sind – ein Eintrag mit Alternativen einer Wahlgruppe, wenn eine Alternative ganz
   erledigt ist. Sind alle Einträge erledigt, wird der Kasten gedämpft.

   Nur zeigen, nicht setzen, und nichts sperren: Den Stand ändert die Übung selbst (done-mark.js).
   Ändert er sich auf dieser Seite (`skr-didaktikon-donechange`, #748), zieht der Kasten nach.

   OHNE JAVASCRIPT bleibt der Kasten die Liste der Verweise.
   ============================================================================= */
(function () {
  "use strict";

  var ctx = null;
  window.skr.ext.register("didaktikon", function (c) { ctx = c; return { exercisePrerequisites: {} }; });

  var done = window.skr.ext.didaktikon && window.skr.ext.didaktikon.done;
  var kasten = document.querySelector(".skr-didaktikon-prerequisites");
  if (!done || !kasten) { return; }
  var KLASSE = "skr-didaktikon-prerequisites";

  function erledigt(a) {
    var ziel = a.getAttribute("href");
    return !!ziel && done.get(ziel);
  }

  // Jede erledigte Übung: Haken davor, „erledigt“ für Screenreader dahinter.
  function markieren(a) {
    var an = erledigt(a);
    if (an === a.classList.contains(KLASSE + "__link--done")) { return; }
    a.classList.toggle(KLASSE + "__link--done", an);
    if (an) {
      a.parentNode.insertBefore(done.icon("check", KLASSE + "__icon"), a);
      var wort = document.createElement("span");
      wort.setAttribute("class", "skr-visually-hidden " + KLASSE + "__done-word");
      wort.textContent = " (" + ctx.text("exercisePrerequisiteDone") + ")";
      a.appendChild(wort);
    } else {
      var symbol = a.previousSibling;
      if (symbol && symbol.getAttribute && symbol.getAttribute("class") === KLASSE + "__icon") { symbol.remove(); }
      var versteckt = a.querySelector("." + KLASSE + "__done-word");
      if (versteckt) { versteckt.remove(); }
    }
  }

  // Erledigt ist ein Eintrag, wenn alle seine Verweise es sind; mit Alternativen, wenn eine es ist.
  function fertig(li) {
    var unter = li.querySelector("ul");
    if (unter) {
      return Array.prototype.slice.call(unter.children).some(fertig);
    }
    var verweise = Array.prototype.slice.call(li.querySelectorAll("a"));
    return verweise.length > 0 && verweise.every(erledigt);
  }

  var liste = kasten.querySelector("ul");
  var eintraege = liste ? Array.prototype.slice.call(liste.children) : [];

  function zeigen() {
    Array.prototype.slice.call(kasten.querySelectorAll("a")).forEach(markieren);
    kasten.classList.toggle(KLASSE + "--done", eintraege.length > 0 && eintraege.every(fertig));
  }

  zeigen();
  window.addEventListener("skr-didaktikon-donechange", zeigen);
})();
