/* =============================================================================
   Skriptorium – Aufdeckbarer Inhalt (`skr-reveal`)
   -----------------------------------------------------------------------------
   Das Skript des Bausteins `reveal` der eingebauten Extension (`scripts` in
   skriptorium.extension.yml): Es lädt nur auf Seiten, die den Baustein tragen, nach dem
   Seitenskript (core.js bis client.js). Dessen Helfer und die Stelle im Ablauf gibt `skr._core`.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;   /* ohne das Seitenskript bleibt das Markup, wie es ist */

  var T = core.texts({ de: { close: "Schließen" }, en: { close: "Close" } });

  /* --- Aufdeckbarer Inhalt (`skr-reveal`) --------------------------
     Die mittige Darstellung macht CSS an `[open]`; hier kommt nur dazu, was
     `<details>` nicht mitbringt:
       - ein Rahmen um den Inhalt (`__body`), damit Panel und Overlay getrennt
         liegen und das Panel eine eigene Fläche bekommt,
       - der Titel im Panel (aus dem `summary`), damit sichtbar bleibt, was
         geöffnet ist,
       - Klick daneben, ESC und ein Schließen-Kreuz.
     Ohne dieses Skript bleibt der Baustein ein gewöhnlicher Aufklapper – der
     Inhalt ist dann erreichbar, nur nicht mittig. Kein Schulungsinhalt hängt
     also am JavaScript. */
  var revealsLifted = [], revealsGlobal = false;
  function initReveals(root) {
    revealsLifted = revealsLifted.filter(function (sync) { return sync.details.isConnected; });
    core.each("details.skr-reveal", root, "reveal", function (details, index) {
      if (core.inPresentation(details)) { return; }
      var summary = details.querySelector(":scope > summary");
      if (!summary) return;

      /* AUFGEDECKT IST EIN ZUSTAND. Wer eine Musterlösung aufschlägt und neu
         lädt, soll sie wieder vor sich haben - und ein Verweis darf genau darauf
         zeigen. NICHT exklusiv: Mehrere dürfen offen sein, die Liste in der
         Adresse ist deshalb vollständig. */
      core.trackDetails(details, "skr-reveal-", index);

      var body = details.querySelector(":scope > .skr-reveal__body");
      if (!body) {
        body = document.createElement("div");
        body.className = "skr-reveal__body";
        // Alles außer dem summary in den Rahmen umhängen (Reihenfolge bleibt).
        var children = [];
        details.childNodes.forEach(function (n) { if (n !== summary) children.push(n); });
        children.forEach(function (n) { body.appendChild(n); });
        details.appendChild(body);
      }

      /* KOPFZEILE: Titel und Kreuz in einer Zeile (`__head`), damit das Kreuz
         an der Titelzeile ausgerichtet steht und beim Scrollen des Panels mit
         ihr oben stehen bleibt (components.css). */
      var head = body.querySelector(":scope > .skr-reveal__head");
      if (!head) {
        head = document.createElement("div");
        head.className = "skr-reveal__head";
        body.insertBefore(head, body.firstChild);
      }

      // Ein schon vorhandener Titel oder ein Kreuz im Rahmen zieht in die Kopfzeile um.
      var title = body.querySelector(":scope > .skr-reveal__title, :scope > .skr-reveal__head > .skr-reveal__title");
      if (!title) {
        title = document.createElement("p");
        title.className = "skr-reveal__title";
        title.textContent = summary.textContent.trim();
      }
      if (title.parentNode !== head) head.insertBefore(title, head.firstChild);

      var button = body.querySelector(":scope > .skr-reveal__close, :scope > .skr-reveal__head > .skr-reveal__close");
      if (!button) {
        button = document.createElement("button");
        button.type = "button";
        button.className = "skr-reveal__close";
        button.setAttribute("aria-label", T.close);
        button.innerHTML = "&times;";
        button.addEventListener("click", function () { details.open = false; });
      }
      if (button.parentNode !== head) head.appendChild(button);

      /* IN DER PRÄSENTATION IN DIE OBERSTE EBENE (#406). Die Schiene der Folien
         trägt `transform` und wird damit zum Bezugsrahmen alles Fixierten darin:
         Panel und Abdunkelung lägen neben der verschobenen Schiene, weit außerhalb
         des Bildes. Eine Ebene (`__layer`) als Popover liegt in der obersten Ebene
         des Browsers, die nur das Fenster kennt; sie dunkelt ab und fängt den
         Klick daneben – der `::backdrop` eines Popovers kann das nicht, er lässt
         Klicks durch. Beim Drucken bleibt sie unten, print.css bettet den Inhalt
         in die Folie ein. */
      if (details.closest(".skr-deck") && "showPopover" in body) {
        var layer = document.createElement("div");
        layer.className = "skr-reveal__layer";
        layer.popover = "manual";
        details.insertBefore(layer, body);
        layer.appendChild(body);
        details.classList.add("skr-reveal--lifted");
        var sync = function () {
          var show = details.open && !core.printing();
          if (show !== layer.matches(":popover-open")) {
            if (show) { layer.showPopover(); } else { layer.hidePopover(); }
          }
        };
        details.addEventListener("toggle", sync);
        sync.details = details;
        revealsLifted.push(sync);
        sync();
      }

      /* Klick NEBEN das Panel schließt. Der Klick auf die Abdunkelung landet am
         `details` selbst (sie ist dessen ::before oder die Ebene darin), Klicks
         im Panel nicht – die fängt der zweite Handler ab. */
      details.addEventListener("click", function (event) {
        if (!details.open) return;
        if (event.target === summary || summary.contains(event.target)) return;
        if (body.contains(event.target)) return;
        details.open = false;
      });
    });

    /* Was folgt, gilt für alle Panels der Seite und entsteht nur einmal. */
    if (revealsGlobal) return;
    revealsGlobal = true;

    /* ESC schließt das oberste offene Panel. `<details>` kennt das nicht. */
    document.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      var open = document.querySelectorAll("details.skr-reveal[open]");
      if (!open.length) return;
      open[open.length - 1].open = false;
    });

    /* Beim Drucken liegt der Inhalt in der Seite, nicht in der obersten Ebene. */
    core.onPrint(function () { revealsLifted.forEach(function (sync) { sync(); }); });
  }

  core.setUp({ order: 40, afterContents: true, fn: initReveals });
})();
