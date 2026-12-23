/* =============================================================================
   Skriptorium – Karussell (`skr-carousel`): Aufbau und Wechsel
   -----------------------------------------------------------------------------
   Erster Teil des Skripts des Bausteins `carousel` der eingebauten Extension (`scripts` in
   skriptorium.extension.yml: carousel-build.js, carousel-run.js, carousel.js). Teilt den
   Kasten an den Überschriften in Panels, baut die Steuerung, wechselt das Panel und bedient
   die Pfeiltasten; carousel.js holt das über `skr._core.shared("carousel-build")`.
   ============================================================================= */
(function () {
  "use strict";

  var core = window.skr && window.skr._core;
  if (!core) return;   /* ohne das Seitenskript bleibt das Markup, wie es ist */

  var T = core.texts({
    de: { carousel: "Karussell", panel: "Folie", of: "von", previous: "Zurück", next: "Weiter",
          autoplay: "Automatisch weiterschalten", show: "Zeige" },
    en: { carousel: "Carousel", panel: "Slide", of: "of", previous: "Previous", next: "Next",
          autoplay: "Advance automatically", show: "Show" }
  });

  /* Die Teile der Panels: je Überschrift sie und was darauf folgt; ohne Überschrift leer. */
  function sectionsOf(box) {
    var children = Array.prototype.slice.call(box.children);
    var level = 0;
    children.forEach(function (el) {
      var matches = /^H([1-6])$/.exec(el.tagName);
      if (!matches) return;
      var n = Number(matches[1]);
      if (!level || n < level) { level = n; }
    });
    if (!level) return [];
    var mark = "H" + level;

    var sections = [];
    var current = null;
    children.forEach(function (el) {
      if (el.tagName === mark) {
        current = [el];
        sections.push(current);
      } else if (current) {
        current.push(el);
      }
    });
    return sections;
  }

  /* Die Spur mit einem Panel je Abschnitt. */
  function createTrack(box, sections, index) {
    var total = sections.length;
    var track = document.createElement("div");
    track.className = "skr-carousel__track";
    track.setAttribute("aria-live", "polite");
    /* Die Spur steht, wo die erste Überschrift stand - die Einleitung davor bleibt. */
    box.insertBefore(track, sections[0][0]);

    var panels = sections.map(function (parts, i) {
      var head = parts[0];
      /* Die ID der Überschrift ist der Anker des Panels - wie beim Akkordeon. */
      core.assignId(head, head.textContent, "skr-carousel-" + index + "-", i);
      var panel = document.createElement("div");
      panel.className = "skr-carousel__panel";
      panel.setAttribute("role", "group");
      panel.setAttribute("aria-roledescription", T.panel);
      panel.setAttribute("aria-label", (i + 1) + " " + T.of + " " + total);
      parts.forEach(function (el) { panel.appendChild(el); });
      track.appendChild(panel);
      return panel;
    });
    return { track: track, panels: panels };
  }

  /* DIE STEUERUNG unter den Panels: zurück, je Panel ein Punkt, weiter und -
     nur wenn es von selbst läuft - der Schalter dafür. */
  function createControls(box, sections, track, autoplay) {
    var total = sections.length;
    var controls = document.createElement("div");
    controls.className = "skr-carousel__controls";
    function control(cls, label) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = cls;
      button.setAttribute("aria-label", label);
      return button;
    }
    var prev = control("skr-carousel__prev", T.previous);
    var next = control("skr-carousel__next", T.next);
    var dots = document.createElement("div");
    dots.className = "skr-carousel__dots";
    var dotButtons = sections.map(function (parts, i) {
      var dot = control("skr-carousel__dot", T.show + " " + (i + 1) + " " + T.of + " " + total + ": " + (parts[0].textContent || "").trim());
      dot.setAttribute("aria-controls", parts[0].id);
      dots.appendChild(dot);
      return dot;
    });
    var play = autoplay ? control("skr-carousel__play", T.autoplay) : null;
    controls.appendChild(prev);
    controls.appendChild(dots);
    controls.appendChild(next);
    if (play) { controls.appendChild(play); }

    track.insertAdjacentElement("afterend", controls);
    box.setAttribute("role", "region");
    box.setAttribute("aria-roledescription", T.carousel);
    if (!box.hasAttribute("aria-label") && !box.hasAttribute("aria-labelledby")) {
      box.setAttribute("aria-label", T.carousel);
    }
    return { bar: controls, prev: prev, next: next, dots: dotButtons, play: play };
  }

  /* DER WECHSEL WISCHT in Richtung des Blätterns: vorwärts verlässt das alte Panel
     die Bühne nach links, das neue kommt von rechts; rückwärts umgekehrt. Die
     Richtung folgt dem angeforderten Index (`active + 1` ist vorwärts, auch wenn es
     am Ende auf das erste springt), `dir` setzt sie ausdrücklich.

     Das neue Panel muss VOR der Bewegung auf seiner Seite stehen. Wechselt die
     Richtung, läge es noch auf der anderen und schöbe sich quer über die Bühne -
     deshalb wird es ohne Übergang hingesetzt (`is-placing`), dann läuft es ein. */
  function createStage(box, panels, controls, loop) {
    var total = panels.length;
    var active = 0;
    function show(i, dir) {
      var target = loop ? (i + total) % total : Math.max(0, Math.min(total - 1, i));
      var old = active;
      if (target !== old || !panels[target].classList.contains("is-active")) {
        box.setAttribute("data-skr-carousel-dir", dir || (i < old ? "prev" : "next"));
        panels.forEach(function (panel) { panel.classList.remove("is-leaving"); });
        var incoming = panels[target];
        incoming.classList.add("is-placing");
        void incoming.offsetWidth;
        incoming.classList.remove("is-placing");
        if (target !== old) { panels[old].classList.add("is-leaving"); }
      }
      active = target;
      if (!loop) {
        controls.prev.setAttribute("aria-disabled", active === 0 ? "true" : "false");
        controls.next.setAttribute("aria-disabled", active === total - 1 ? "true" : "false");
      }
      panels.forEach(function (panel, j) {
        var on = j === active;
        panel.classList.toggle("is-active", on);
        if (on) { panel.removeAttribute("aria-hidden"); panel.removeAttribute("inert"); }
        else { panel.setAttribute("aria-hidden", "true"); panel.setAttribute("inert", ""); }
        controls.dots[j].setAttribute("aria-current", on ? "true" : "false");
      });
    }
    show(0);
    return {
      show: show,
      active: function () { return active; },
      /* Ohne Wiederbeginn am letzten Panel. */
      atEnd: function () { return !loop && active === total - 1; }
    };
  }

  /* PFEILTASTEN AUF DER STEUERUNG. Sie gehören dem Karussell: Auf einer Folie
     blätterte die Präsentation sonst mit - sie hört am Dokument. Leertaste
     und Eingabe lösen den Knopf aus und dürfen deshalb ebenfalls nicht
     weiter nach oben. */
  function followKeys(bar, stage, total, choose) {
    bar.addEventListener("keydown", function (event) {
      var target = null;
      if (event.key === "ArrowRight") { target = stage.active() + 1; }
      else if (event.key === "ArrowLeft") { target = stage.active() - 1; }
      else if (event.key === "Home") { target = 0; }
      else if (event.key === "End") { target = total - 1; }
      else if (event.key === " " || event.key === "Enter") { event.stopPropagation(); return; }
      if (target === null) { return; }
      event.preventDefault();
      event.stopPropagation();
      choose(target);
    });
  }

  core.share("carousel-build", {
    sectionsOf: sectionsOf, createTrack: createTrack, createControls: createControls,
    createStage: createStage, followKeys: followKeys
  });
})();
