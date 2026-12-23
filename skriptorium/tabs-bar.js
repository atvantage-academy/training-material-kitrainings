/* =============================================================================
   Skriptorium – Reiter (`skr-tabs`): Reiter und Pfeiltasten
   -----------------------------------------------------------------------------
   Erster Teil des Skripts des Bausteins `tabs` der eingebauten Extension (`scripts` in
   skriptorium.extension.yml: tabs-bar.js, tabs-overflow.js, tabs.js). Baut je Panel einen
   Reiter in die Leiste und bedient sie mit den Pfeiltasten; tabs.js holt beides über
   `skr._core.shared("tabs-bar")`.
   ============================================================================= */
(function () {
  "use strict";

  var core = window.skr && window.skr._core;
  if (!core) return;   /* ohne das Seitenskript bleibt das Markup, wie es ist */

  /* Je Panel ein Reiter in der Leiste; `chosen(panel)` meldet die Wahl. */
  function createButtons(panels, index, bar, chosen) {
    return panels.map(function (panel, i) {
      var summary = panel.querySelector(":scope > summary");
      if (!summary) return null;

      /* EINE LESBARE ID JE PANEL. Sie landet in der Adresse, sobald jemand
         einen Reiter wählt - `#tag-1` ist ein brauchbares Lesezeichen,
         `#skr-tabs-0-3` nicht. Eine vorhandene ID bleibt unangetastet: Sie
         steht womöglich schon in einem Link.

         Kollidiert der Name mit etwas anderem auf der Seite (eine Überschrift
         heißt leicht genauso), gewinnt das Vorhandene und der Reiter bekommt
         den technischen Namen - zwei gleiche IDs wären schlimmer als eine
         hässliche. */
      if (!panel.id) {
        var wish = summary.textContent.toLowerCase()
          .replace(/\u00e4/g, "ae").replace(/\u00f6/g, "oe")
          .replace(/\u00fc/g, "ue").replace(/\u00df/g, "ss")
          .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
        panel.id = (wish && !document.getElementById(wish))
          ? wish : ("skr-tabs-" + index + "-" + i);
      }

      var button = document.createElement("button");
      button.type = "button";
      button.className = "skr-tabs__tab";
      button.setAttribute("role", "tab");
      button.setAttribute("aria-controls", panel.id);
      button.innerHTML = summary.innerHTML;
      button.addEventListener("click", function () {
        panel.open = true;
        chosen(panel);
      });
      bar.appendChild(button);
      return button;
    });
  }

  function followKeys(bar, panels, buttons, sideways, chosen) {
    /* Pfeiltasten in der Leiste - ohne sie ist ein Reiterstreifen mit der
       Tastatur nur über Tab-Sprünge erreichbar, und `tabIndex = -1` an den
       nicht gewählten macht ihn dann ganz unerreichbar. */
    bar.addEventListener("keydown", function (event) {
      var i = buttons.indexOf(document.activeElement);
      if (i === -1) return;
      /* Die Pfeile folgen der Anordnung: senkrecht hoch/runter, waagerecht
         links/rechts. Eine Leiste, die untereinander steht und auf
         `ArrowDown` nicht reagiert, fühlt sich kaputt an - so steht die
         Erwartung auch in den ARIA Authoring Practices. */
      var forward = sideways ? "ArrowDown" : "ArrowRight";
      var back = sideways ? "ArrowUp" : "ArrowLeft";
      var target = null;
      if (event.key === forward) { target = (i + 1) % buttons.length; }
      else if (event.key === back) { target = (i - 1 + buttons.length) % buttons.length; }
      else if (event.key === "Home") { target = 0; }
      else if (event.key === "End") { target = buttons.length - 1; }
      if (target === null) return;
      event.preventDefault();
      panels[target].open = true;
      chosen(panels[target]);
      buttons[target].focus();
    });
  }

  core.share("tabs-bar", { createButtons: createButtons, followKeys: followKeys });
})();
