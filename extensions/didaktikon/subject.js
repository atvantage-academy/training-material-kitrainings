/* =============================================================================
   Thema als erledigt speichern – Layout `subject` der Erweiterung Didaktikon (#643)
   -----------------------------------------------------------------------------
   Wie bei der Übung: „Dieses Thema als erledigt speichern“ am Ende des Inhalts, die Marke
   „Erledigt“ im Kopf – beides baut done-mark.js, den Stand hält done.js, je Themenseite; beide
   laden vorher. Die Startseite der Schulung zeigt das Thema dann als erledigt, und Wissens-Check
   und Kreuzworträtsel aus dem Pool ziehen aus ihm (pool-selection.js).
   ============================================================================= */
(function () {
  "use strict";
  var teile = window.skr.ext.didaktikon;
  if (teile && teile.doneMark) { teile.doneMark.mount("subject"); }
})();
