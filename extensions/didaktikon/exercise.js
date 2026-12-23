/* =============================================================================
   Übung als erledigt speichern – Layout `exercise` der Erweiterung Didaktikon (#579)
   -----------------------------------------------------------------------------
   Setzt „Diese Übung als erledigt speichern“ ans Ende des Inhalts und die Marke „Erledigt“ in
   den Kopf – beides baut done-mark.js, den Stand hält done.js; beide laden vorher. Dieselbe
   Übung zeigt die Materialübersicht der Startseite als erledigt.
   ============================================================================= */
(function () {
  "use strict";
  var teile = window.skr.ext.didaktikon;
  if (teile && teile.doneMark) { teile.doneMark.mount("exercise"); }
})();
