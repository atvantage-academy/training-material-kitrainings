/* =============================================================================
   Skriptorium – Karussell (`skr-carousel`): Lauf
   -----------------------------------------------------------------------------
   Zweiter Teil des Skripts des Bausteins `carousel` der eingebauten Extension (`scripts` in
   skriptorium.extension.yml: carousel-build.js, carousel-run.js, carousel.js). Schaltet die
   Panels von selbst weiter, hält an, solange etwas dagegen spricht, und führt den von Hand
   angehaltenen Lauf; carousel.js holt das über `skr._core.shared("carousel-run")`.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;   /* ohne das Seitenskript bleibt das Markup, wie es ist */

  /* DER LAUF. `playing` ist die Wahl (Schalter, reduzierte Bewegung), `held` die
     Gründe, gerade nicht zu laufen (Maus, Fokus, nicht zu sehen, angehaltene
     Bewegung). `data-skr-motion-held` an der Wurzel hält nur die Läufe an, ohne
     die Übergänge wie `freezeMotion()` - so ruht das Karussell, solange die
     Vorschau bearbeitet (skriptorium#706): Unter dem Mauszeiger soll kein Panel
     wechseln. */
  function createRun(box, track, play, stage, autoplay, interval) {
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var playing = autoplay && !reduce;
    var hover = false, focus = false, visible = true;
    var timer = null;
    function held() {
      return hover || focus || !visible || document.hidden ||
        document.documentElement.hasAttribute("data-skr-motion-frozen") ||
        document.documentElement.hasAttribute("data-skr-motion-held") ||
        !!(box.closest && box.closest("[aria-hidden='true']"));
    }
    function tick() {
      /* Ausgetauscht: Der Lauf endet mit dem Karussell. */
      if (!box.isConnected) { window.clearInterval(timer); timer = null; return; }
      if (held()) { return; }
      stage.show(stage.active() + 1);
      /* Ohne Wiederbeginn endet der Lauf mit dem letzten Panel. */
      if (stage.atEnd()) { playing = false; restart(); }
    }
    /* Abspielen am Ende eines Karussells ohne Wiederbeginn fängt vorn an. */
    function start() {
      if (stage.atEnd()) { stage.show(0, "next"); }
      playing = true;
      restart();
    }
    function restart() {
      if (timer) { window.clearInterval(timer); timer = null; }
      if (playing) { timer = window.setInterval(tick, interval * 1000); }
      track.setAttribute("aria-live", playing ? "off" : "polite");
      if (play) { play.setAttribute("aria-pressed", playing ? "true" : "false"); }
    }
    /* ANGEHALTEN VON HAND steht in der Adresse (`paused`), nicht das Ende eines Laufs
       ohne Wiederbeginn und nicht die reduzierte Bewegung: Beides kommt aus dem
       Dokument bzw. vom Leser, nicht aus einer Bedienung. */
    var stopped = false;
    function pause() { stopped = true; playing = false; restart(); skr.state.update(); }
    function resume() { stopped = false; start(); skr.state.update(); }
    if (play) {
      play.addEventListener("click", function () {
        if (playing) { pause(); } else { resume(); }
      });
    }
    /* Maus, Fokus und Sicht gelten immer - auch für einen Lauf, den erst die
       Client-API anstößt. */
    box.addEventListener("mouseenter", function () { hover = true; });
    box.addEventListener("mouseleave", function () { hover = false; });
    box.addEventListener("focusin", function () { focus = true; });
    box.addEventListener("focusout", function (event) {
      if (!box.contains(event.relatedTarget)) { focus = false; }
    });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[entries.length - 1].isIntersecting;
      }).observe(box);
    }
    restart();
    /* Der Stand aus der Adresse (`paused`). */
    function setStopped(on) {
      if (on && !stopped) { stopped = true; playing = false; restart(); }
      else if (!on && stopped) { stopped = false; start(); }
    }
    return {
      playing: function () { return playing; },
      stopped: function () { return stopped; },
      restart: restart, pause: pause, resume: resume, setStopped: setStopped
    };
  }

  core.share("carousel-run", { createRun: createRun });
})();
