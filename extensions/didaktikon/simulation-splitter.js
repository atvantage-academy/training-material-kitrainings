/* =============================================================================
   Simulation: der Splitter der Erklärspalte – `skr.ext.didaktikon.simulationSplitter`
   -----------------------------------------------------------------------------
   Zieht die Erklärspalte breiter – mit Maus, Finger oder Pfeiltasten. Schmaler als die Vorgabe
   des Layouts wird sie nicht (`max()` in simulation.css), breiter als drei Fünftel der Fläche
   auch nicht. Nur für simulation.js.

     simulationSplitter.attach(bar)   den Splitter `[data-skr-didaktikon-simulation-splitter]`
                                      bedienbar machen und zeigen

   DIE BREITE GILT FÜR ALLE Simulationen der Unterlage, nicht je Seite: Wer sie einmal passend
   gezogen hat, will sie überall so – über `skr.storage` des Skriptoriums, unter dem Bereich der
   Unterlage. Ohne Speicher (privates Fenster, gesperrt) gilt sie nur bis zum Neuladen. Die
   Breite unter dem früheren Schlüssel übernimmt sie einmal.
   ============================================================================= */
(function () {
  "use strict";

  var KEY = "skr-didaktikon:simulation-aside";
  var KEY_BEFORE = "skr-didaktikon-simulation-aside";
  var STEP = 16;

  function stored(store) {
    var before = store.get(KEY_BEFORE);
    if (before !== null) {
      if (store.get(KEY) === null) store.set(KEY, before);
      store.remove(KEY_BEFORE);
    }
    return Number(store.get(KEY)) || 0;
  }

  /* Die Breite, die der Leser gewählt hat; angewandt wird höchstens, was das Fenster erlaubt.
     Gespeichert wird die Breite, die die Spalte hat – nie weniger als die Mindestbreite. */
  function Splitter(bar, main, aside) {
    this.bar = bar;
    this.main = main;
    this.aside = aside;
    this.store = window.skr.storage;
    this.chosen = stored(this.store);
  }

  Splitter.prototype.widest = function () { return Math.round(this.main.clientWidth * 0.6); };
  Splitter.prototype.current = function () { return Math.round(this.aside.getBoundingClientRect().width); };

  Splitter.prototype.apply = function (w) {
    this.main.style.setProperty("--skr-didaktikon-simulation-aside", Math.max(0, Math.min(Math.round(w), this.widest())) + "px");
    this.bar.setAttribute("aria-valuenow", String(this.current()));
    this.bar.setAttribute("aria-valuemax", String(this.widest()));
  };

  Splitter.prototype.choose = function (w) {
    this.apply(w);
    this.chosen = this.current();
    this.store.set(KEY, this.chosen);
  };

  Splitter.prototype.drag = function () {
    var self = this, bar = this.bar;
    bar.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return;
      e.preventDefault();
      bar.setPointerCapture(e.pointerId);
      bar.setAttribute("data-skr-didaktikon-simulation-dragging", "");
    });
    bar.addEventListener("pointermove", function (e) {
      if (bar.hasPointerCapture(e.pointerId)) self.apply(e.clientX - self.aside.getBoundingClientRect().left);
    });
    function release(e) {
      if (!bar.hasPointerCapture(e.pointerId)) return;
      bar.releasePointerCapture(e.pointerId);
      bar.removeAttribute("data-skr-didaktikon-simulation-dragging");
      self.choose(self.current());
    }
    bar.addEventListener("pointerup", release);
    bar.addEventListener("pointercancel", release);
  };

  // Die Pfeiltasten gehören hier dem Splitter, nicht dem Blättern der Simulation.
  Splitter.prototype.keys = function () {
    var self = this;
    this.bar.addEventListener("keydown", function (e) {
      var to = e.key === "ArrowRight" ? self.current() + STEP
        : e.key === "ArrowLeft" ? self.current() - STEP
        : e.key === "Home" ? 0
        : e.key === "End" ? self.widest() : null;
      if (to === null) return;
      e.preventDefault();
      e.stopPropagation();
      self.choose(to);
    });
  };

  function attach(bar) {
    var main = bar && bar.parentNode;
    var aside = main && main.querySelector(".skr-didaktikon-simulation__aside");
    if (!aside) return;
    var splitter = new Splitter(bar, main, aside);
    splitter.drag();
    splitter.keys();
    // Ein schmaleres Fenster kürzt die Spalte, ohne die Wahl zu vergessen.
    window.addEventListener("resize", function () { splitter.apply(splitter.chosen); });
    splitter.apply(splitter.chosen);
    bar.removeAttribute("hidden");
  }

  window.skr.ext.register("didaktikon", function () {
    return { simulationSplitter: Object.freeze({ attach: attach }) };
  });
})();
