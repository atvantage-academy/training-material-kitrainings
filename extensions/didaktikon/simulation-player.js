/* =============================================================================
   Simulation: der Ablauf – `skr.ext.didaktikon.simulationPlayer`
   -----------------------------------------------------------------------------
   Blättern, Springen, Abspielen und Tempo. Ändert den Zustand (simulation-model.js) und lässt
   simulation.js zeichnen; kennt kein Element der Seite. Nur für simulation.js.

     simulationPlayer.create(model, show)   ein Ablauf über `model`; `show` zeichnet:
       show.draw(von, richtung)   die Bühne nach einem Wechsel
       show.playing()             den Knopf Abspielen/Pause
       show.speed(tempo)          die Anzeige des Tempos
   ============================================================================= */
(function () {
  "use strict";

  function Player(model, show) {
    this.model = model;
    this.show = show;
    this.playing = false;
    this.timer = null;
  }

  Player.prototype.go = function (target) {
    var move = this.model.moveTo(target);
    this.show.draw(move.from, move.direction);
  };

  /* Liefert, ob es weiterging; am Ende hält das Abspielen an. */
  Player.prototype.next = function () {
    if (this.model.overview) { this.go(0); return true; }
    if (this.model.atEnd()) { this.pause(); return false; }
    this.go(this.model.index + 1);
    return true;
  };

  Player.prototype.prev = function () { this.go(this.model.index - 1); };

  Player.prototype.last = function () { this.go(this.model.steps().length - 1); };

  // Immer neu zeichnen, auch wenn schon Schritt 1 lief: „Reset“ soll die Bühne sichtbar in den
  // Anfangszustand zurückversetzen, nicht bloß nichts tun.
  Player.prototype.reset = function () {
    this.pause();
    var previous = this.model.reset();
    this.show.draw(previous, previous > 0 ? -1 : 0);
  };

  Player.prototype.schedule = function () {
    var self = this;
    clearTimeout(this.timer);
    if (!this.playing) return;
    this.timer = setTimeout(function () {
      if (!self.playing) return;
      if (self.next()) self.schedule();
    }, this.model.duration());
  };

  Player.prototype.play = function () {
    if (this.model.overview) this.go(0);
    if (!this.model.steps().length) return;
    // Am Ende beginnt „Abspielen“ wieder von vorn – sonst passierte gar nichts.
    if (this.model.atEnd()) this.go(0);
    this.playing = true;
    this.show.playing();
    this.schedule();
  };

  Player.prototype.pause = function () {
    this.playing = false;
    clearTimeout(this.timer);
    this.show.playing();
  };

  Player.prototype.toggle = function () {
    if (this.playing) this.pause();
    else this.play();
  };

  /* Ohne Argument das nächste Tempo (Taste T), mit Argument genau dieses. Ein laufendes
     Abspielen nimmt das neue Tempo sofort. */
  Player.prototype.speed = function (stufe) {
    var value = this.model.speed(stufe);
    this.show.speed(value);
    if (this.playing) this.schedule();
    return value;
  };

  Player.prototype.toScenario = function (i) {
    if (i < 0 || i >= this.model.scenarios.length) return;
    this.pause();
    this.model.toScenario(i);
    this.show.draw(0, 0);
  };

  Player.prototype.toOverview = function () {
    if (!this.model.several()) return;
    this.pause();
    this.model.toOverview();
    this.show.draw(this.model.index, 0);
  };

  window.skr.ext.register("didaktikon", function () {
    return {
      simulationPlayer: Object.freeze({
        create: function (model, show) { return new Player(model, show); }
      })
    };
  });
})();
