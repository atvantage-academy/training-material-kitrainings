/* =============================================================================
   Skriptorium – Karussell (`skr-carousel`)
   -----------------------------------------------------------------------------
   Das Skript des Bausteins `carousel` der eingebauten Extension (`scripts` in
   skriptorium.extension.yml): Es lädt nur auf Seiten, die den Baustein tragen, nach dem
   Seitenskript (core.js bis client.js). Dessen Helfer und die Stelle im Ablauf gibt `skr._core`.
   Drei Teile in dieser Reihenfolge: carousel-build.js (Aufbau, Wechsel, Pfeiltasten),
   carousel-run.js (Lauf) und diese Datei mit Einrichtung, Adresse und Client-API.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;   /* ohne das Seitenskript bleibt das Markup, wie es ist */

  /* Was die Teile davor ablegen (carousel-build.js, carousel-run.js). */
  var buildPart = core.shared("carousel-build"), runPart = core.shared("carousel-run");
  if (!buildPart || !runPart) return;
  var sectionsOf = buildPart.sectionsOf, createTrack = buildPart.createTrack;
  var createControls = buildPart.createControls, createStage = buildPart.createStage;
  var followKeys = buildPart.followKeys, createRun = runPart.createRun;

  /* ==========================================================================
     KARUSSELL – aus Überschriften werden Panels, die durchlaufen
     --------------------------------------------------------------------------
     DIE SEITE FUNKTIONIERT OHNE DIESE FUNKTION, wie beim Akkordeon: Der Autor
     schreibt Überschriften mit Bild und Text darunter in einen Kasten; ohne
     Skript steht da ein gewöhnliches Dokument. Die flachste Überschrift unter
     den direkten Kindern beginnt je ein Panel, was davor steht, bleibt stehen.

     GLEICH GROSS: Alle Panels liegen in DERSELBEN Zelle eines Gitters. Die Zelle
     ist so hoch wie das höchste, und das Karussell springt beim Wechsel nicht.
     Die nicht gezeigten Panels sind unsichtbar (`visibility`), nicht entfernt -
     sonst trugen sie nichts mehr zur Höhe bei.

     VON SELBST, ABER ANHALTBAR (WCAG 2.2.2): `data-skr-carousel-interval` in Sekunden,
     Vorgabe 6; `data-skr-carousel-autoplay="off"` lässt es nur von Hand laufen. Der
     Lauf ruht, solange Maus oder Fokus im Karussell stehen, solange es nicht zu sehen
     ist (außerhalb des Bildes, auf einer verdeckten Folie, im Hintergrund-Tab) und
     solange `skr.freezeMotion()` die Bewegung anhält; er beginnt gar nicht erst, wenn
     der Leser reduzierte Bewegung wünscht. Der Knopf schaltet ihn ab und an.

     AM ENDE WIEDER VON VORN - Vorgabe. `data-skr-carousel-loop="off"` hält am Rand an:
     Zurück und Weiter sind dort als nicht verfügbar markiert (`aria-disabled`, nicht
     `disabled` - ein deaktivierter Knopf verlöre den Fokus), der Lauf bleibt am letzten
     Panel stehen, und wer dort abspielt, beginnt wieder beim ersten.

     EIN ANKER zeigt sein Panel: `#«id der Überschrift»` oder ein Anker auf etwas im
     Panel - wie beim Akkordeon. Die Client-API steuert es über `skr.carousels()`
     (`Carousels` unten, angemeldet mit `skr._core.provide`).

     IN DER ADRESSE STEHT NUR EINE WAHL VON HAND. Der automatische Lauf schreibt
     nichts: Er legte sonst alle paar Sekunden einen neuen Zustand an, und der
     QR-Code an der Wand wechselte mit. Ein von Hand angehaltener Lauf steht unter
     `paused`, mit der ID der ersten Panel-Überschrift als Kennung des Karussells.
     ========================================================================== */
  var Carousels = [];   /* je Karussell der Seite seine Steuerung, für `skr.carousels()` */
  var Paused = [];      /* je Karussell mit Lauf: sein Zustand für den Schlüssel `paused` */

  function setUpCarousel(box, index, root) {
    var sections = sectionsOf(box);
    /* Ein einzelnes Panel hat nichts, wohin es laufen könnte. */
    if (sections.length < 2) return;

    var total = sections.length;
    var built = createTrack(box, sections, index);
    var track = built.track, panels = built.panels;

    var autoplay = box.getAttribute("data-skr-carousel-autoplay") !== "off";
    var loop = box.getAttribute("data-skr-carousel-loop") !== "off";
    var interval = Number(box.getAttribute("data-skr-carousel-interval"));
    if (!(interval > 0)) { interval = 6; }

    var controls = createControls(box, sections, track, autoplay);
    var stage = createStage(box, panels, controls, loop);
    var run = createRun(box, track, controls.play, stage, autoplay, interval);

    /* Eine Wahl von Hand: zeigen, in die Adresse schreiben, den Takt neu beginnen. */
    function choose(i) {
      stage.show(i);
      skr.state.update();
      run.restart();
    }
    controls.prev.addEventListener("click", function () { choose(stage.active() - 1); });
    controls.next.addEventListener("click", function () { choose(stage.active() + 1); });
    controls.dots.forEach(function (dot, i) {
      dot.addEventListener("click", function () { choose(i); });
    });

    panels.forEach(function (panel, i) {
      if (core.withoutState(box)) { return; }
      skr.state.openable({
        id: sections[i][0].id,
        el: panel,
        exclusive: true,
        isOpen: function () { return stage.active() === i; },
        set: function (opened) { if (opened) { stage.show(i); } }
      });
    });
    followKeys(controls.bar, stage, total, choose);

    /* TIEFE VERWEISE: ein Anker auf eine Überschrift oder auf etwas in einem Panel
       zeigt dieses Panel - beim Laden und bei jedem späteren Wechsel. */
    function fromHashValue() {
      var id = skr.state.anchor();
      if (!id) { return; }
      var target = document.getElementById(id);
      if (!target) { return; }
      var found = -1;
      panels.forEach(function (panel, i) { if (panel.contains(target)) { found = i; } });
      if (found === -1) { return; }
      stage.show(found);
      run.restart();
      box.scrollIntoView({ block: "nearest" });
    }
    core.whileConnected(window, "hashchange", box, fromHashValue);
    if (!root) fromHashValue();

    /* Die Steuerung für die Client-API - derselbe Weg wie die Knöpfe. Gezählt
       wird ab 1, wie bei `skr.presentation`. */
    Carousels.push({
      box: box,
      count: function () { return total; },
      current: function () { return stage.active() + 1; },
      goTo: function (n) {
        var number = Math.round(Number(n));
        if (!isFinite(number)) { throw new TypeError("skr.carousels()[…].goTo: Nummer des Panels erwartet"); }
        choose(Math.max(1, Math.min(total, number)) - 1);
      },
      next: function () { choose(stage.active() + 1); },
      prev: function () { choose(stage.active() - 1); },
      playing: run.playing,
      play: function () { run.resume(); },
      pause: function () { run.pause(); }
    });

    /* Für den Schlüssel `paused`: das Karussell heißt dort wie sein erstes Panel. */
    if (autoplay && !core.withoutState(box)) {
      Paused.push({
        box: box,
        id: sections[0][0].id,
        stopped: run.stopped,
        set: run.setStopped
      });
    }

    box.classList.add("skr-carousel--enhanced");
  }

  var pausedKey = false;
  function initCarousel(root) {
    /* Nach einem Austausch: Karussells, die nicht mehr im Dokument stehen, fallen weg. */
    Carousels = Carousels.filter(function (c) { return c.box.isConnected; });
    Paused = Paused.filter(function (c) { return c.box.isConnected; });

    core.each(".skr-carousel", root, "carousel", function (box, index) { setUpCarousel(box, index, root); }, core.inPresentation);

    /* EIN SCHLÜSSEL FÜR ALLE KARUSSELLS der Seite: `paused=a,b` nennt die von Hand
       angehaltenen. Was fehlt, läuft. Angemeldet einmal, sobald es ein solches gibt. */
    if (Paused.length && !pausedKey) {
      pausedKey = true;
      skr.state.register({
        key: "paused",
        read: function () {
          return Paused.filter(function (c) { return c.stopped(); }).map(function (c) { return c.id; }).join(",");
        },
        apply: function (value) {
          var wanted = value ? value.split(",") : [];
          Paused.forEach(function (c) { c.set(wanted.indexOf(c.id) !== -1); });
        }
      });
    }
  }

  core.setUp({ order: 30, fn: initCarousel });

  /* Je Karussell der Seite eine Steuerung; Lesen geht immer, Steuern nur bei `client_api: full`. */
  core.provide("carousels", function () {
    var g = skr._guard;
    return Carousels.map(function (c) {
      return Object.freeze({
        count: c.count, current: c.current, playing: c.playing,
        goTo: g("carousels.goTo", c.goTo), next: g("carousels.next", c.next),
        prev: g("carousels.prev", c.prev), play: g("carousels.play", c.play),
        pause: g("carousels.pause", c.pause)
      });
    });
  });
})();
