/* =============================================================================
   Start der Schulung – Knopf zur Regie auf der Startseite (Layout `training`)
   -----------------------------------------------------------------------------
   Gehört zu `training-start.css`. Die Startseite einer Schulung setzt für Trainer:innen unter
   die Verweise einen Knopf zur Regie (slots/training/content.before.mjs):

     <div class="skr-didaktikon-training-start" data-skr-didaktikon-training="«home»">
       <p><a href="…/trainer-regie.html">Schulung starten</a></p>
     </div>

   Das Skript liest den Stand, den die Regie (direction-state.js) in diesem Browser hält – derselbe
   Schlüssel über `skr.storage` – und beschriftet den Knopf danach: „Schulung starten“ ohne
   Stand, „Schulung fortsetzen · Tag N“ während eines Tages, „Tag N starten“ nach dem Ende
   eines Tages, „Schulung abschließen“, wenn alle Einheiten durch sind. Der Verweis führt
   immer zur Regie; dort steht der gespeicherte Stand. Ohne Skript bleibt „Schulung starten“.

   Gibt es einen Stand, steht darunter „Fortschritt zurücksetzen“: nach einer Rückfrage (skr.dialog) sind
   Stand und Notizen der Regie aus diesem Browser gelöscht, und der Knopf heißt wieder
   „Schulung starten“.
   ============================================================================= */
(function () {
  "use strict";

  var ctx = null;
  window.skr.ext.register("didaktikon", function (c) { ctx = c; return {}; });
  function T(key, values) { return ctx ? ctx.text(key, values) : null; }

  /* Die Beschriftung zum Stand der Regie – oder null, wenn „Schulung starten“ bleibt. */
  function label(state) {
    if (!state || typeof state !== "object" || !state.course || !state.status) return null;
    var done = Object.keys(state.status).length;
    if (state.total && done >= state.total) return T("trainingFinish");
    if (state.dayRunning) return T("trainingResume", { day: state.day });
    var days = Number(state.days) || 1;
    if (state.day >= days) return T("trainingResume", { day: state.day });
    return T("trainingNextDay", { day: (state.day || 0) + 1 });
  }

  /* Die Rückfrage vor dem Zurücksetzen – mit dem Dialog des Skriptoriums, sonst nativ. */
  function ask() {
    var d = window.skr.dialog;
    if (d && typeof d.choose === "function") {
      return d.choose({ title: T("directionResetTitle"), text: T("directionResetLead"), choices: [{ label: T("directionResetConfirm"), value: true, primary: true }] });
    }
    return Promise.resolve(typeof window.confirm === "function" ? window.confirm(T("directionResetTitle")) : false);
  }

  window.skr.ready(function () {
    document.querySelectorAll(".skr-didaktikon-training-start").forEach(function (box) {
      var link = box.querySelector("a");
      var home = box.getAttribute("data-skr-didaktikon-training");
      if (!link || !home) return;
      var key = "skr-didaktikon:direction:" + home;
      var text = label(window.skr.storage.get(key));
      if (!text) return;
      var start = link.textContent;
      link.textContent = text;
      box.setAttribute("data-skr-didaktikon-training-state", "running");

      var reset = document.createElement("button");
      reset.type = "button";
      reset.className = "skr-didaktikon-training-start__reset";
      reset.textContent = T("trainingStartReset");
      reset.addEventListener("click", function () {
        ask().then(function (yes) {
          if (yes !== true) return;
          window.skr.storage.remove(key);
          link.textContent = start;
          box.removeAttribute("data-skr-didaktikon-training-state");
          reset.parentNode.removeChild(reset);
        });
      });
      link.parentNode.appendChild(reset);
    });
  });
})();
