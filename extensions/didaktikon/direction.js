/* =============================================================================
   Regie – Layout `direction` der Erweiterung Didaktikon: die Steuerung
   -----------------------------------------------------------------------------
   Gehört zu `direction.css` und `templates/direction.html`. Der Bau setzt den Ablauf der
   Schulung als Liste in die Seite (slots/direction/plan.mjs): je Tag die Einträge, je Eintrag
   die Einheiten mit Art, Dauer, Hinweis und Verweisen. Ohne Skript und im Druck bleibt diese
   Liste stehen.

   Die Skripte machen daraus die Ansicht, mit der Trainer:innen die Schulung am Pult führen:
   genau eine Einheit jetzt, die nächsten zwei, der Stand gegenüber dem Plan, was am Tag noch
   offen ist, eine Übersicht zum Springen und Auslassen, Notizen je Einheit, Pausen aus dem
   Zeitschema, das Protokoll.

   DER HAPPY PATH: Vorgeschlagen ist immer die nächste offene Einheit nach der, die gerade
   erledigt wurde. Wer springt, landet auf der gewählten; erledigte und ausgelassene Einheiten
   bleiben es.

   DIE TEILE, in der Reihenfolge der extension.yml (ADR-0079):
     - dom.js                 Hilfen am DOM, geteilt mit den übrigen Bausteinen
     - direction-schedule.js  Zeitschemas und ihre Rechnung, ohne DOM
     - direction-state.js     der Zustand ohne DOM: Stand, Rechnung, Handlungen, Testuhr
     - direction-format.js    Dauern, Uhrzeiten und Stand als Text
     - direction-report.js    das Protokoll als Markdown, ohne DOM
     - direction-view.js      Bausteine der Darstellung: Symbole, Knöpfe, Karten, Verweise
     - direction-screens.js   Startbildschirm, Wiederkehr, zwischen den Tagen, Ende, Leiste
     - direction-cards.js     die Karten im laufenden Tag: Jetzt, Danach, Heute noch, Pausen
     - direction-daybar.js    der Tag als Zeitstrahl
     - direction-timeline.js  das Zeitschema als Zeitstrahl zum Bearbeiten
     - direction-dialogs.js   die Dialoge der Leiste und das Panel mit den Details
     - direction.js           die Steuerung: liest den Ablauf, verbindet die Teile, nimmt
                              Eingaben entgegen (`ui.act`) und lässt die Darstellung zeigen

   DIE ANSICHT `ui`, die alle Teile der Darstellung bekommen: Zustand (`st`), Ablauf (`plan`),
   Texte (`T`), Formate (`f`), die Elemente (`root`, `app`, `dialog`), was sekündlich
   nachzuführen ist (`ticking`), die Handlungen (`act`), die Dialoge (`open`) und was nur die
   Ansicht betrifft (`local`: Fortführen geklickt, offener Dialog, „Heute noch“ aufgeklappt,
   Details geöffnet).

   DER ZUSTAND BLEIBT IM BROWSER der Trainer:in, über `skr.storage` des Skriptoriums (im lokalen
   Speicher, unter dem Bereich der Unterlage), je Schulung ein Schlüssel
   (`skr-didaktikon:direction:«startseite»`). „Kurs beenden“ zeigt das Protokoll zum Kopieren
   und löscht danach den ganzen Stand.

   DER ZUSTAND DER ANSICHT STEHT IN DER ADRESSE – neu geladen oder als Verweis geöffnet, zeigt
   die Regie dasselbe: `#/?view=continue` (Fortführen geklickt), `dialog=overview`, `notes`,
   `log`, `finish`, `reset`, `schedule` oder `clock`, `details=«einheit»` für das Panel mit den
   Details im Modul, `open=…` für „Heute noch“.

   DIE TESTUHR: Unter `skr serve` setzt die Vorlage `data-skr-didaktikon-clock` an den body
   (hugo.IsServer); dann lässt sich die Uhrzeit der Regie festlegen (direction-state.js).
   ============================================================================= */
(function () {
  "use strict";

  var ctx = null;
  var D = null;
  window.skr.ext.register("didaktikon", function (c) { ctx = c; return {}; });
  function T(key, values) { return ctx ? ctx.text(key, values) : key; }

  var P = "skr-didaktikon-direction";
  var A = "data-skr-didaktikon-direction";

  /* --- Der Ablauf aus der Seite ------------------------------------------------ */
  function readUnit(unitEl, entry, day, index) {
    var title = unitEl.querySelector("." + P + "__title");
    var kind = unitEl.querySelector("." + P + "__kind");
    return {
      id: unitEl.getAttribute(A + "-unit"),
      index: index,
      entry: entry,
      day: day,
      kind: unitEl.getAttribute(A + "-kind"),
      kindLabel: kind ? kind.textContent : "",
      minutes: Number(unitEl.getAttribute(A + "-minutes")) || 0,
      last: unitEl.hasAttribute(A + "-last"),
      titleHtml: title ? title.innerHTML : "",
      titleText: title ? title.textContent.trim() : "",
      hint: unitEl.querySelector("." + P + "__hint"),
      links: unitEl.querySelector("." + P + "__links ul")
    };
  }
  function readPlan(root) {
    var units = [], entries = {}, days = [];
    root.querySelectorAll("." + P + "__day").forEach(function (dayEl) {
      var day = Number(dayEl.getAttribute(A + "-day"));
      days.push({ day: day, budget: Number(dayEl.getAttribute(A + "-budget")) || 360 });
      dayEl.querySelectorAll("." + P + "__entry").forEach(function (entryEl) {
        var id = entryEl.getAttribute(A + "-entry");
        var link = entryEl.querySelector("h3 a");
        if (!entries[id]) entries[id] = { id: id, title: entryEl.getAttribute(A + "-title") || id, href: link ? link.getAttribute("href") : null, units: [], material: null };
        var material = entryEl.querySelector(":scope > ." + P + "__material ul");
        if (material && !entries[id].material) entries[id].material = material;
        entryEl.querySelectorAll("." + P + "__unit").forEach(function (unitEl) {
          var unit = readUnit(unitEl, id, day, units.length);
          units.push(unit);
          entries[id].units.push(unit);
        });
      });
    });
    var order = [];
    units.forEach(function (u) { if (order.indexOf(u.entry) < 0) order.push(u.entry); });
    return { units: units, entries: entries, order: order, days: days };
  }

  /* --- Die Ansicht ------------------------------------------------------------- */
  function setUp(root, plan) {
    var days = Number(root.getAttribute(A + "-days")) || plan.days.length;
    var st = D.directionState.create(plan, {
      store: window.skr.storage,
      key: "skr-didaktikon:direction:" + (root.getAttribute(A) || location.pathname),
      days: days,
      testClock: document.body.hasAttribute("data-skr-didaktikon-clock"),
      repo: D.directionSchedule.fromRepo(root.getAttribute(A + "-schedules"))
    });
    var ui = {
      P: P, T: T, st: st, plan: plan, root: root, days: days,
      title: root.getAttribute(A + "-training") || document.title,
      f: D.directionFormat.create(T, function () { return document.documentElement.lang; }),
      app: document.createElement("div"), dialog: document.createElement("dialog"),
      ticking: [], cleanups: [], widgets: {},
      local: { resumed: false, todayOpen: false, dialogKind: "", drawerUnit: null, screen: null },
      remember: function () { if (window.skr.state) window.skr.state.update(); }
    };
    ui.app.className = P + "__app";
    ui.dialog.className = P + "__dialog";
    ui.v = D.directionView.create(ui);
    ui.timeline = D.directionTimeline.create(ui).timeline;
    ui.open = D.directionDialogs.create(ui);
    return ui;
  }

  /* Welcher Bildschirm gerade steht – wechselt er, blendet die Ansicht ein. */
  function screenOf(ui) {
    var st = ui.st, d = st.data;
    if (!d.course) return "welcome";
    if (d.dayRunning && !ui.local.resumed && st.current()) return "resume";
    var u = st.current();
    if (!u) return "done";
    if (!d.dayRunning) return "day-" + d.day;
    if (d.onBreak) return "break-" + (d.onBreak.short ? "short" : d.onBreak.index);
    if (d.breakPrompt !== null && d.breakPrompt !== undefined) return "break-prompt-" + d.breakPrompt;
    return "unit-" + u.id;
  }

  /* Der laufende Kurs unter der Leiste: Ende, zwischen den Tagen, Pause oder die Einheit. */
  function renderCourse(ui, parts) {
    var st = ui.st, app = ui.app, u = st.current();
    if (!u) return parts.screens.allDone();
    if (!st.data.dayRunning) return parts.screens.betweenDays();
    app.appendChild(parts.daybar.day(u));
    if (st.data.onBreak) return app.appendChild(parts.cards.onBreak());
    var b = st.proposedBreak(st.now());
    if (b) return app.appendChild(parts.cards.breakPrompt(u, b));
    app.appendChild(parts.cards.breakBand());
    app.appendChild(parts.cards.now(u));
    var next = st.upcoming(u, 2);
    if (next.length) app.appendChild(parts.cards.next(next));
    app.appendChild(parts.cards.today());
  }

  function render(ui, parts) {
    var st = ui.st, app = ui.app;
    ui.ticking = [];
    ui.cleanups.splice(0).forEach(function (f) { f(); });
    ui.widgets.pause = null; ui.widgets.unitClock = null;
    app.textContent = "";
    app.classList.remove(P + "__app--centered");
    var key = screenOf(ui);
    if (key === ui.local.screen) delete app.dataset.enter;
    else app.dataset.enter = /^unit-/.test(key) && /^unit-/.test(ui.local.screen || "") ? "advance" : "true";
    ui.local.screen = key;
    if (!st.data.course) parts.screens.welcome();
    else if (st.data.dayRunning && !ui.local.resumed && st.current()) parts.screens.resume();
    else { app.appendChild(parts.screens.bar()); renderCourse(ui, parts); }
    tick(ui);
  }

  function tick(ui) {
    var now = ui.st.now();
    ui.ticking.forEach(function (f) { f(now); });
  }

  /* --- Eingaben ------------------------------------------------------------------ */
  /* Eine Handlung: vorher den Stand für die Testuhr merken, danach speichern, neu zeichnen und
     die Adresse nachführen. */
  function actions(ui, redraw) {
    var st = ui.st, S = D.directionSchedule;
    function act(fn) { return function () { st.snapshot(); fn.apply(null, arguments); st.save(); redraw(); ui.remember(); }; }
    return {
      startCourse: act(function () { st.startCourse(); ui.local.resumed = true; }),
      startDay: act(function () { st.beginDay(); ui.local.resumed = true; }),
      endDay: act(function () { st.endDay(); }),
      done: act(function (u) { st.done(u); }),
      skip: act(function (u) { st.skip(u); }),
      skipEntry: act(function (id) { st.skipEntry(id); }),
      jump: act(function (id) { if (st.jump(id)) ui.dialog.close(); }),
      startBreak: act(function (b, boundary) { st.startBreak(b, boundary); }),
      endBreak: act(function () { st.endBreak(); }),
      skipBreak: act(function (b) { st.skipBreak(b); }),
      startShortBreak: act(function (minutes) { st.startShortBreak(minutes); }),
      breakFirst: act(function () { st.breakFirst(); }),
      breakAfterUnit: act(function (b) { st.breakAfterUnit(b); }),
      /* Pause und Weiter bauen nichts neu. */
      togglePause: function () { st.snapshot(); st.togglePause(); st.save(); ui.remember(); ui.v.showPause(); tick(ui); },
      note: function (id, text) { st.setNote(id, text); ui.v.showNotesCount(); },
      todayOpen: function (open) { if (ui.local.todayOpen !== open) { ui.local.todayOpen = open; ui.remember(); } },
      resume: function () { ui.local.resumed = true; redraw(); ui.remember(); },
      /* Kurs beenden und Zurücksetzen; danach beginnt die Regie wieder beim Startbildschirm. */
      forget: function (reset) { st.forget(); if (reset) ui.local.resumed = false; ui.dialog.close(); redraw(); },
      setClock: function (at) { st.setClock(at); redraw(); },
      schedule: {
        set: function (s, edited) { if (edited !== undefined) st.markEdited(edited); st.setSchedule(s); },
        keep: function (name, s) { S.keep(st.store, name, s); st.markEdited(false); st.save(); },
        drop: function (name, wasCurrent) { S.drop(st.store, name); if (wasCurrent) { st.markEdited(true); st.save(); } }
      }
    };
  }

  /* Angemeldet erst nach dem ersten Zeichnen: Die Anmeldung stellt den Wert aus der Adresse
     sofort her. */
  function address(ui, redraw) {
    var addr = window.skr.state, st = ui.st, open = ui.open;
    if (!addr) return;
    addr.register({
      key: "view",
      read: function () { return ui.local.resumed ? "continue" : ""; },
      apply: function (v) { var want = v === "continue"; if (want !== ui.local.resumed) { ui.local.resumed = want; redraw(); } }
    });
    var dialogs = { overview: open.overview, notes: open.notes, finish: open.finish, reset: open.reset, schedule: open.schedule, log: open.log };
    addr.register({
      key: "dialog",
      read: function () { return ui.local.dialogKind; },
      apply: function (v) {
        if (v === ui.local.dialogKind) return;
        if (dialogs[v] && st.data.course) dialogs[v]();
        else if (v === "clock" && st.testClock) open.clock();
        else if (!v && ui.dialog.open) ui.dialog.close();
      }
    });
    addr.register({
      key: "details",
      read: function () { return open.detailsOpen() && ui.local.drawerUnit ? ui.local.drawerUnit : ""; },
      apply: function (v) {
        if (v && v !== ui.local.drawerUnit && st.data.dayRunning && ui.local.resumed) open.details(st.byId(v));
        else if (!v) open.closeDetails();
      }
    });
    addr.openable({ id: "skr-didaktikon-direction-today", isOpen: function () { return ui.local.todayOpen; }, set: function (v) { ui.local.todayOpen = v; redraw(); } });
  }

  function start(root) {
    D = window.skr.ext.didaktikon;
    var plan = readPlan(root);
    if (!plan.units.length) return;
    var ui = setUp(root, plan), parts = {};
    var redraw = function () { render(ui, parts); };
    ui.act = actions(ui, redraw);
    parts.screens = D.directionScreens.create(ui);
    parts.cards = D.directionCards.create(ui);
    parts.daybar = D.directionDaybar.create(ui);
    root.classList.add("is-ready");
    root.insertBefore(ui.app, root.firstChild);
    root.appendChild(ui.dialog);
    redraw();
    setInterval(function () { tick(ui); }, 1000);
    address(ui, redraw);
  }

  window.skr.ready(function () {
    document.querySelectorAll("." + P).forEach(start);
  });
})();
