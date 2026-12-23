/* =============================================================================
   Layout „simulation“ – Miniframework (ATVANTAGE Academy)
   -----------------------------------------------------------------------------
   Macht aus einer Seite mit `layout: simulation` einen abspielbaren Ablauf.
   Abhängigkeitsfrei, kein Build, kein CDN.

   GRUNDIDEE: DEKLARATIVE SCHRITTE
   Ein Schritt beschreibt NICHT „was passiert“, sondern „was gilt danach“. Das
   Framework baut den Zustand bei jedem Wechsel von vorn auf:

       Zustand = Ausgangslage;  für i = 0..aktuell:  schritt[i].apply(Zustand)

   Danach zeichnet EINE Funktion – `render(state, ctx)` – die Bühne. Weil der
   Zustand jedes Mal neu entsteht, funktionieren Vor, Zurück, Springen und Reset
   ohne Zutun: Es gibt keine Rückwärts-Logik, die man vergessen könnte.

   Preis: `apply` darf NUR den Zustand verändern (keine DOM-Zugriffe, keine
   Timer) – es läuft beim Zurückspringen erneut. Alles Sichtbare gehört in
   `render`.

   BENUTZUNG (Inline-<script> am Ende des Bühnenbilds):

       skr.ext.didaktikon.simulation.setup({
         state:  () => ({ kisten: [] }),          // Ausgangslage (Funktion oder Objekt)
         render: (s, ctx) => { … }                // zeichnet die Bühne
       });

       skr.ext.didaktikon.simulation.registerStep({
         title: "Erste Kiste",                    // Überschrift der Erklärspalte
         text:  "Die Kiste entsteht auf dem …",   // HTML oder Funktion (s) => HTML
         apply: (s) => { s.kisten.push({ id: "k1" }); },
         duration: 3000                           // optional: eigene Standzeit (ms)
       });

   FELDNAMEN SIND ENGLISCH – ausnahmslos. Bis 2.0 nahm dieses Skript jeden
   Schlüssel auch deutsch (`titel`, `dauer`, `ident`, `schritte`, `zustand`,
   `zeichne`), damit „gemischte Bestände nicht an einer Vokabel scheitern“. Genau
   das war das Problem: Zwei Namen für dasselbe Feld sind zwei Wartungsorte, und
   niemand konnte sagen, welcher der richtige ist.

   HELFER (mit `var sim = skr.ext.didaktikon.simulation;`)
     sim.list(container, items, {key, create, update})
         Gleicht eine Liste von Elementen mit dem DOM ab (Schlüssel statt
         innerHTML). Nur so können neue Kästen einfliegen und alte ausblenden –
         mit innerHTML entstünde bei jedem Schritt alles neu und nichts bewegte
         sich.
     sim.pulse(el)       kurzes Hervorheben (Klasse `is-pulse`)
     sim.on(name, fn)    "step" nach jedem Wechsel

   OHNE DIESES SKRIPT bleibt die Kulisse als statische Seite stehen.
   ============================================================================= */
(function () {
  "use strict";

  /* --- Die Teile ---------------------------------------------------------------
     Die Skripte davor (extension.yml, `scripts`) haben ihre Teile schon angemeldet: Helfer,
     Zustand, Ablauf, Adresse, Darstellung, Splitter und Bedienung. Dieses Skript verbindet sie, spielt ab
     und meldet die Schnittstelle für Seiten an. */
  var parts = window.skr.ext.didaktikon;
  var tools = parts.simulationTools;
  var field = parts.simulationModel.field;
  var model = parts.simulationModel.create();
  var address = parts.simulationAddress;
  var view = parts.simulationView;
  var controls = parts.simulationControls;
  var player = parts.simulationPlayer.create(model, {
    draw: draw,
    playing: function () { view.playButton(el, player.playing, model.index); },
    speed: function (value) { view.speed(el, value); }
  });

  /* `ctx` setzt die Anmeldung am Ende dieser Datei; gebraucht wird es erst, wenn die Simulation
     startet – also danach. */
  var CTX = null;
  var started = false;
  var shown = false;
  var capture = false;
  var caption = false;
  var listeners = {};
  var el = {};   // gecachte Bedienelemente, gefüllt in start()

  /* Die Einstellungen der Seite (`simulation:` im Front Matter), wie die Erweiterung sie
     für das Layout erklärt – über `ctx.page.fields`. Ohne Angabe ein leeres Objekt. */
  function settings() {
    var f = CTX && CTX.page && CTX.page.fields;
    return (f && f.simulation) || {};
  }

  function emit(name, daten) {
    (listeners[name] || []).forEach(function (fn) { fn(daten); });
  }

  /* Die Adresse schreibt `skr.state` (simulation-address.js rechnet um). Es sendet danach
     `skr-urlchange` – darauf hört der QR-Code, damit er stets auf den Schritt zeigt, der gerade
     an der Wand steht. */
  function hash() {
    window.skr.state.update();
  }

  /* --- Zeichnen --------------------------------------------------------------------
     DER KONTEXT IST DIE AUTORENSCHNITTSTELLE – deshalb englische Namen. Er wird an `render`
     übergeben; jeder Name darin steht im fremden Simulationsskript. */
  function context(previous, richtung) {
    return {
      index: model.index,
      previous: previous,
      direction: richtung,
      animated: !tools.reduced && richtung !== 0 && Math.abs(model.index - previous) === 1,
      step: model.step(),
      count: model.steps().length,
      scenario: model.scenario().id || null,
      scenarioIndex: model.scIndex,
      stage: el.stage,
      sim: API
    };
  }

  function stepText(state, ctx) {
    var text = field(ctx.step, "text", "");
    return typeof text === "function" ? text(state, ctx) : text;
  }

  function draw(previous, richtung) {
    // Auf der Übersicht gibt es keinen Schritt zu zeichnen – nur Reiter und Adresse.
    if (model.overview) {
      view.overview(el, model);
      hash();
      return;
    }
    var state = model.build(model.index);
    var ctx = context(previous, richtung);
    view.stage(el, model, richtung);
    var render = model.renderer();
    if (typeof render === "function") render(state, ctx);
    view.note(el, field(ctx.step, "title", ""), stepText(state, ctx));
    view.position(el, model, player.playing);
    view.tabs(el, model);
    drawCaption();
    hash();
    emit("step", ctx);
  }

  function drawCaption() {
    if (!el.caption) return;
    var on = capture && caption;
    var step = model.step();
    var title = "", text = "";
    if (on) {
      title = field(step, "title", "");
      text = field(step, "text", "");
      if (typeof text === "function") text = text(model.build(model.index), { index: model.index, step: step });
    }
    view.caption(el, on, title, text);
  }

  /* Den Teil aus der Adresse herstellen – beim Anmelden, nach dem Laden und bei jedem
     `hashchange` (Vor/Zurück, ein Verweis auf derselben Seite). Beim Anmelden zeichnet start()
     selbst; danach wird nur bei einem Wechsel neu gezeichnet. */
  function fromAddress(p) {
    var change = address.apply(model, p);
    if (!shown || !change) return;
    player.pause();
    draw(change.from, change.direction);
  }

  /* --- Capture-Modus ---------------------------------------------------------
     Für Beamer und Aufzeichnung: Alles außer der Bühne verschwindet, der Mauszeiger auch. Die
     Erklärspalte geht dabei mit – deshalb die Einblendung (OST, Taste T), die den Text des
     laufenden Schritts über die Bühne legt.

     Der Zustand steht in der Adresse (`?capture`): So lässt sich eine Aufnahme direkt im
     Aufzeichnungs-Zustand öffnen, ohne dass jemand vor laufender Kamera eine Taste drückt. */
  function setCapture(on, mitHinweis) {
    capture = !!on;
    // Vor start() wird hier nichts gerufen; ohne Wurzel gibt es nichts zu schalten.
    if (!el.root) return;
    // Verlässt man den Modus, geht die Einblendung mit – sonst stünde sie beim nächsten
    // Betreten unerwartet schon offen.
    if (!capture) caption = false;
    view.capture(el, capture, mitHinweis);
    drawCaption();
    address.capture(capture);
  }

  /* --- Bedienung ---------------------------------------------------------------
     Was Tasten und Tempo-Menü (simulation-controls.js) auslösen. */
  var steuerung = {
    menuOpen: function () { return view.menuOpen(el); },
    showMenu: function (on) { view.showMenu(el, on); },
    closeMenu: function (back) { view.closeMenu(el, back); },
    // Ein Tempo zu wählen heißt: so abspielen. Sonst wäre jede Wahl zwei Klicks weit von dem
    // entfernt, weswegen man sie getroffen hat.
    chooseSpeed: function (value) {
      player.speed(value);
      view.closeMenu(el, true);
      if (!player.playing) player.play();
    },
    next: function () { player.pause(); player.next(); },
    prev: function () { player.pause(); player.prev(); },
    last: function () { player.pause(); player.last(); },
    toggle: function () { player.toggle(); },
    reset: function () { player.reset(); },
    capture: function () { setCapture(!capture, true); },
    // T gehört im Capture-Modus der Einblendung, sonst dem Tempo-Menü: Beide kann man nicht
    // gleichzeitig brauchen – die Steuerleiste, an der das Menü hängt, ist im Capture-Modus gar
    // nicht da.
    letterT: function () {
      if (capture) { caption = !caption; drawCaption(); }
      else view.showMenu(el, true);
    },
    overview: function () { if (!model.several()) return false; player.toOverview(); return true; },
    escape: function () { if (!capture) return false; setCapture(false); return true; },
    scenario: function (n) {
      if (!model.several() || n >= model.scenarios.length) return false;
      player.toScenario(n);
      return true;
    }
  };

  /* --- Aufbau ----------------------------------------------------------------- */
  /* DIE STARTVORGABE STEHT IM FRONT MATTER (`simulation.speed`, `simulation.step.interval`) und
     kommt über `ctx.page.fields` – nicht aus dem Markup. Was die Seite dort nicht setzt, bleibt,
     wie `setup()` es eingestellt hat, sonst gilt die Voreinstellung. */
  function startSpeed() {
    var vorgabe = settings();
    if (typeof vorgabe.step === "object" && vorgabe.step && typeof vorgabe.step.interval === "number") model.baseDuration = vorgabe.step.interval;
    view.speedNumbers();
    player.speed(typeof vorgabe.speed === "number" ? vorgabe.speed : model.speedValue());
  }

  function wire() {
    if (el.reset) el.reset.addEventListener("click", steuerung.reset);
    if (el.prev) el.prev.addEventListener("click", steuerung.prev);
    if (el.next) el.next.addEventListener("click", steuerung.next);
    if (el.play) el.play.addEventListener("click", steuerung.toggle);
    controls.menu(el, steuerung);
    controls.keys(steuerung);
    // Bei geänderter Fensterbreite bricht der Text anders um – das Polster muss mit, sonst steht
    // die Bühne zu hoch oder wieder darunter.
    window.addEventListener("resize", function () { view.captionSlot(el, capture && caption); });
  }

  function start() {
    if (started) return;
    var root = document.querySelector("[data-skr-didaktikon-simulation]");
    if (!root) return;
    started = true;
    el = view.elements(root);
    parts.simulationSplitter.attach(el.splitter);
    startSpeed();
    if (!model.steps().length) {
      // Keine Schritte angemeldet: Die Kulisse steht, die Steuerung bleibt aus.
      if (el.controls) el.controls.setAttribute("hidden", "");
      return;
    }
    view.collectScenes(el, model);
    var toScenario = function (i) { player.toScenario(i); };
    view.buildTabs(el, model, function () { player.toOverview(); }, toScenario);
    view.buildIntro(el, model, settings().intro, toScenario);
    // Mit mehreren Szenarien beginnt die Simulation auf der Übersicht: erst die Landkarte, dann
    // der Weg. Ein Fragment in der Adresse sticht das.
    if (model.several()) model.overview = true;
    wire();
    // `?capture` in der Adresse startet direkt im Aufzeichnungs-Zustand – ohne
    // Hinweis-Einblendung, die sonst mit im Bild wäre.
    if (address.captureRequested(location.search)) setCapture(true, false);
    view.playButton(el, player.playing, model.index);
    show();
  }

  /* ERST HIER ANMELDEN, nicht in `skr.ready`: Das liefe vor `start()` (skr.js lädt vor diesem
     Skript und hört zuerst auf `DOMContentLoaded`), und `skr.state` stellte den Schritt her,
     bevor es die Bühne gibt. `skr.state` gibt es hier sicher – der Kern (`client.js`, defer)
     läuft vor `DOMContentLoaded`. Die Anmeldung stellt den Teil aus der Adresse sofort her;
     `hashchange` übernimmt danach `skr.state`. */
  function show() {
    window.skr.state.layout({ read: function () { return address.path(model); }, apply: fromAddress });
    draw(model.index, 0);
    shown = true;
    // Der Kern stellt im selben `DOMContentLoaded` her und schreibt bis zum nächsten Takt
    // nichts – das `update()` der ersten Zeichnung verfiele, und `#/1` (oder `#/overview`)
    // stünde erst nach der ersten Bedienung da. Nur ohne Fragment nachholen: `update()`
    // schreibt allein die Werte angemeldeter Bausteine, und ein Baustein, der sich später
    // anmeldet, fände seinen Wert sonst nicht mehr in der Adresse.
    if (!location.hash) window.setTimeout(hash, 0);
  }

  /* --- Öffentliche Schnittstelle ---------------------------------------------- */
  var API = {
    /** Ausgangslage und Zeichenfunktion festlegen. */
    setup: function (o) {
      o = o || {};
      if (o.state !== undefined) model.opts.state = o.state;
      if (o.render !== undefined) model.opts.render = o.render;
      if (o.speed !== undefined) player.speed(o.speed);
      if (o.stepInterval !== undefined) model.baseDuration = o.stepInterval;
      return API;
    },
    /** Ein Szenario anmelden. Ab dem ZWEITEN erscheinen Reiterleiste und
        Übersicht. Felder: id, title, description, state?, render?, steps. */
    registerScenario: function (sz) {
      if (sz) model.addScenario(sz);
      return API;
    },
    /** Mehrere Szenarien auf einmal. */
    registerScenarios: function (list) {
      (list || []).forEach(API.registerScenario);
      return API;
    },
    /** Einen Schritt anmelden – Reihenfolge = Aufrufreihenfolge. Ohne
        `registerScenario` landen alle Schritte in einem unbenannten Szenario. */
    registerStep: function (step) {
      if (step) model.addStep(step);
      return API;
    },
    /** Mehrere Schritte auf einmal anmelden. */
    registerSteps: function (list) {
      (list || []).forEach(API.registerStep);
      return API;
    },
    list: tools.list,
    pulse: tools.pulse,
    codeLine: tools.codeLine,
    on: function (name, fn) {
      (listeners[name] = listeners[name] || []).push(fn);
      return API;
    },
    go: function (n) { player.pause(); player.go(n - 1); return API; },
    /** Zu einem Szenario springen – per Kennung oder 1-basierter Nummer. */
    scenario: function (was) {
      if (typeof was === "number") player.toScenario(was - 1);
      else model.scenarios.forEach(function (sz, i) { if (sz.id === was) player.toScenario(i); });
      return API;
    },
    /** Zurück auf die Übersicht (nur bei mehreren Szenarien). */
    overview: function () { player.toOverview(); return API; },
    next: function () { player.pause(); player.next(); return API; },
    prev: function () { player.pause(); player.prev(); return API; },
    reset: function () { player.reset(); },
    play: function () { player.play(); },
    pause: function () { player.pause(); },
    toggle: function () { player.toggle(); },
    speed: function (stufe) { return player.speed(stufe); },
    /** Capture-Modus schalten (ohne Argument: umschalten). */
    capture: function (on) {
      setCapture(on === undefined ? !capture : !!on, false);
      return capture;
    },
    /** Einblendung (OST) im Capture-Modus schalten. */
    caption: function (on) {
      caption = on === undefined ? !caption : !!on;
      drawCaption();
      return caption;
    },
    /** Läuft nur, falls eine Seite die Schritte erst spät anmeldet. */
    start: start,
    get index() { return model.index; },
    get scenarios() { return model.scenarios.map(function (s) { return s.id; }); },
    get currentScenario() { return model.scenario().id || null; },
    get isOverview() { return model.overview; },
    get length() { return model.steps().length; },
    get playing() { return player.playing; },
    get reducedMotion() { return tools.reduced; }
  };

  /* AM NAMENSRAUM DES SKRIPTORIUMS: `skr.ext.didaktikon.simulation`. Was eine Seite zum
     Anmelden braucht (setup, registerStep, list, pulse, on …), steht immer bereit. Was
     den Ablauf von außen steuert, geht durch `ctx.guard`: Setzt die Site
     `client_api: readonly` oder `off`, wirft es mit Verweis auf die Einstellung. */
  var STEUERUNG = ["overview", "next", "prev", "reset", "play", "pause", "toggle", "speed", "capture", "caption"];

  function guarded(ctx) {
    var sim = {};
    Object.keys(API).forEach(function (k) {
      var d = Object.getOwnPropertyDescriptor(API, k);
      if (d.get) { Object.defineProperty(sim, k, { get: d.get, enumerable: true }); return; }
      if (typeof d.value !== "function") return;
      var fn = function () { var r = API[k].apply(API, arguments); return r === API ? sim : r; };
      Object.defineProperty(sim, k, { value: STEUERUNG.indexOf(k) >= 0 ? ctx.guard("simulation." + k, fn) : fn, enumerable: true });
    });
    return sim;
  }

  window.skr.ext.register("didaktikon", function (ctx) {
    CTX = ctx;
    var sim = guarded(ctx);
    /* AM OBJEKT DES LAYOUTS (Client-API der Bühne): `skr.layout.next()` steuert die Simulation,
       `skr.layout.close()` erbt sie von `skriptorium.stage` – beides am selben Objekt. Anmelden
       nur, solange das Skript lädt; nur Methoden, die Lesewerte bleiben an `sim`. */
    var methods = {};
    Object.keys(sim).forEach(function (k) {
      if (typeof Object.getOwnPropertyDescriptor(sim, k).value === "function") methods[k] = sim[k];
    });
    window.skr.layouts.define("didaktikon.simulation", methods);
    return { simulation: Object.freeze(sim) };
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
