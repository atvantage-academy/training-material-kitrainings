/* =============================================================================
   Regie: Bildschirme um den Kurs – `skr.ext.didaktikon.directionScreens`
   -----------------------------------------------------------------------------
   Startbildschirm, Wiederkehr, zwischen den Tagen, Ende des Kurses – je eine Karte, mittig im
   Fenster –, dazu die Leiste oben. Liest den Zustand, ändert ihn nie: Jeder Knopf ruft eine
   Handlung der Steuerung (`ui.act`). Nur für die Teile der Regie (direction.js).

     directionScreens.create(ui)   welcome(), resume(), betweenDays(), allDone(), bar()

   DIE LEISTE: Tag, Stand gegenüber dem Plan, nächste Pause; rechts die Werkzeuge als Symbole mit
   Tooltip – Testuhr (nur in der lokalen Vorschau), Zeitschema, Übersicht, Protokoll, Notizen,
   Tag oder Kurs beenden.

   DER COUNTDOWN bis zum Beginn laut Zeitschema: „Kurs beginnt in 5 Minuten!“, sekündlich.
   Erreicht die Uhr den Beginn, während die Seite offen ist, beginnt der Tag von selbst; wer
   früher beginnen will, klickt. Ist der Beginn heute schon vorbei, steht er nur als Uhrzeit da.
   ============================================================================= */
(function () {
  "use strict";

  var S = window.skr.ext.didaktikon.directionSchedule;
  var MINUTE = S.MINUTE;

  function resume(ui) {
    var P = ui.P, T = ui.T, f = ui.f, v = ui.v, st = ui.st;
    v.centered();
    var u = st.current(), c = v.card("welcome");
    c.appendChild(v.el("p", P + "__headline", T("directionResumeTitle")));
    c.appendChild(v.el("p", P + "__lead", T("directionResumeLead", { day: st.data.day, module: ui.plan.entries[u.entry].title, unit: u.titleText })));
    var pace = v.el("p", P + "__lead");
    ui.ticking.push(function (now) { pace.textContent = st.data.pauseStart ? T("directionPaused") : f.pace(st.delta(now)); });
    c.appendChild(pace);
    var actions = v.el("div", P + "__actions");
    actions.appendChild(v.button(T("directionContinue"), P + "__btn--primary", ui.act.resume));
    actions.appendChild(v.button(T("directionReset"), "", ui.open.reset));
    c.appendChild(actions);
    ui.app.appendChild(c);
  }

  function welcome(ui) {
    var P = ui.P, T = ui.T, v = ui.v;
    v.centered();
    var c = v.card("welcome");
    c.appendChild(v.el("p", P + "__headline", T("directionWelcome")));
    var days = ui.days === 1 ? T("directionDaysOne") : T("directionDays", { days: ui.days });
    c.appendChild(v.el("p", P + "__lead", T("directionWelcomeLead", { days: days, units: ui.plan.units.length })));
    c.appendChild(ui.timeline(1));
    c.appendChild(starter(ui, 1, function (d) { return T("directionStartsIn", { duration: d }); }, ui.act.startCourse));
    ui.app.appendChild(c);
  }

  /* Links neben dem Knopf, kleiner: wann der Tag laut Zeitschema beginnt. */
  function starter(ui, day, textFor, go) {
    var P = ui.P, T = ui.T, v = ui.v;
    var actions = v.el("div", P + "__actions " + P + "__actions--start");
    actions.appendChild(countdown(ui, textFor, go));
    actions.appendChild(v.button(T("directionStartDay", { day: day }), P + "__btn--primary", go));
    return actions;
  }
  function countdown(ui, textFor, go) {
    var P = ui.P, T = ui.T, f = ui.f, v = ui.v, st = ui.st;
    var line = v.el("p", P + "__countdown");
    var armed = false;
    ui.ticking.push(function (now) {
      var s = st.schedule();
      var left = S.todayAt(s.start, now) - now;
      if (left > 0) {
        armed = true;
        line.textContent = textFor(f.span(left));
        line.dataset.soon = left <= 5 * MINUTE ? "true" : "false";
      } else if (armed) {
        armed = false;
        go();
      } else {
        line.textContent = T("directionStartWas", { time: s.start });
        line.dataset.soon = "false";
      }
    });
    return line;
  }

  function betweenDays(ui) {
    var P = ui.P, T = ui.T, v = ui.v, st = ui.st;
    v.centered();
    var c = v.card("day"), d = st.data;
    var nextDay = Math.min((d.day || 0) + 1, Math.max(ui.days, 1));
    if (d.day) {
      var count = st.countUpTo(d.day);
      c.appendChild(v.el("p", P + "__headline", T("directionDayEnded", { day: d.day })));
      c.appendChild(v.el("p", P + "__lead", T("directionDayEndedLead", { done: count.done, total: count.done + count.open })));
    }
    var first = st.firstOfDay(nextDay) || st.current();
    if (first) {
      var ul = v.el("ul", P + "__list " + P + "__list--first");
      ul.appendChild(v.unitLine(first, false));
      c.appendChild(v.el("p", P + "__label", T("directionFirst")));
      c.appendChild(ul);
    }
    c.appendChild(ui.timeline(nextDay));
    c.appendChild(starter(ui, nextDay, function (x) { return T("directionDayStartsIn", { day: nextDay, duration: x }); }, ui.act.startDay));
    ui.app.appendChild(c);
  }

  function allDone(ui) {
    var P = ui.P, T = ui.T, v = ui.v;
    v.centered();
    var c = v.card("done");
    c.appendChild(v.el("p", P + "__headline", T("directionCourseDone")));
    c.appendChild(v.button(T("directionEndCourse"), P + "__btn--primary", ui.open.finish));
    ui.app.appendChild(c);
  }

  /* Laut Zeitschema und dem, was der Tag schon an Pausen genommen hat: in einer Pause bis
     wann, sonst wie lange bis zur nächsten offenen Pause oder seit wann sie fällig ist, nach
     der letzten bis zum Ende des Tages. */
  function nextBreak(ui, now) {
    var T = ui.T, f = ui.f, st = ui.st;
    var s = st.schedule();
    if (st.data.onBreak) return T("directionInBreak", { time: f.clock(st.data.onBreak.until) });
    var b = st.openBreak(now);
    if (b) return now < b.from ? T("directionNextBreak", { duration: f.span(b.from - now), time: b.at }) : T("directionBreakDueSince", { time: b.at });
    var end = S.todayAt(s.end, now);
    return now < end ? T("directionEndIn", { duration: f.span(end - now), time: s.end }) : T("directionEndWas", { time: s.end });
  }

  function status(ui) {
    var P = ui.P, T = ui.T, f = ui.f, v = ui.v, st = ui.st;
    var line = v.el("p", P + "__status");
    if (!st.data.dayRunning) return line;
    line.appendChild(v.el("strong", null, T("directionDay", { day: st.data.day })));
    var pace = v.el("span", P + "__pace");
    ui.ticking.push(function (now) {
      if (st.data.pauseStart) { pace.textContent = T("directionPaused"); pace.dataset.pace = "paused"; return; }
      var d = st.delta(now);
      pace.textContent = f.pace(d);
      pace.dataset.pace = f.paceKind(d);
    });
    line.appendChild(pace);
    var clockLine = v.el("span", P + "__next-break");
    ui.ticking.push(function (now) { clockLine.textContent = nextBreak(ui, now); });
    line.appendChild(clockLine);
    return line;
  }

  function bar(ui) {
    var P = ui.P, T = ui.T, f = ui.f, v = ui.v, st = ui.st;
    var header = v.el("header", P + "__bar");
    header.appendChild(status(ui));
    var tools = v.el("div", P + "__tools");
    if (st.testClock) {
      var fixed = st.fixedClock();
      var clockTool = v.tool("clock", T("directionTestClock"), ui.open.clock, fixed === null ? "" : P + "__btn--active");
      if (fixed !== null) clockTool.appendChild(v.el("span", P + "__tool-clock", f.clock(fixed)));
      tools.appendChild(clockTool);
    }
    tools.appendChild(v.tool("schedule", T("directionSchedule"), ui.open.schedule));
    tools.appendChild(v.tool("overview", T("directionOverview"), ui.open.overview));
    tools.appendChild(v.tool("log", T("directionLog"), ui.open.log));
    ui.widgets.notes = v.tool("notes", v.notesLabel(), ui.open.notes);
    tools.appendChild(ui.widgets.notes);
    v.showNotesCount();
    if (st.data.dayRunning) tools.appendChild(v.tool("endDay", T("directionEndDay"), ui.act.endDay));
    else tools.appendChild(v.tool("endCourse", T("directionEndCourse"), ui.open.finish));
    header.appendChild(tools);
    return header;
  }

  function create(ui) {
    return {
      welcome: function () { return welcome(ui); },
      resume: function () { return resume(ui); },
      betweenDays: function () { return betweenDays(ui); },
      allDone: function () { return allDone(ui); },
      bar: function () { return bar(ui); }
    };
  }

  window.skr.ext.register("didaktikon", function () {
    return { directionScreens: Object.freeze({ create: create }) };
  });
})();
