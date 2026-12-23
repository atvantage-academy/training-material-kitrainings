/* =============================================================================
   Skriptorium – Klappbarer Abschnitt (`skr-fold`)
   -----------------------------------------------------------------------------
   Das Skript des Bausteins `fold` der eingebauten Extension (`scripts` in
   skriptorium.extension.yml): Es lädt nur auf Seiten, die den Baustein tragen, nach dem
   Seitenskript (core.js bis client.js). Dessen Helfer und die Stelle im Ablauf gibt `skr._core`.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;   /* ohne das Seitenskript bleibt das Markup, wie es ist */

  /* --- Klappbarer Abschnitt (`skr-fold`) ---------------------------
     Das Auf und Zu macht der Browser: Der Baustein ist ein gewöhnliches
     `<details>`, und das bleibt er auch ohne dieses Skript. Hier kommt allein der
     ZUSTAND IN DER ADRESSE dazu - sonst ist ein aufgeklappter Abschnitt nach dem
     Neuladen wieder zu, und ein Verweis kann nicht auf ihn zeigen. */
  function initFolds(root) {
    core.each("details.skr-fold", root, "fold", function (details, index) {
      if (!core.inPresentation(details)) { core.trackDetails(details, "skr-fold-", index); }
    });
  }

  core.setUp({ order: 50, afterContents: true, fn: initFolds });
})();
