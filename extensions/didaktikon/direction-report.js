/* =============================================================================
   Regie: das Protokoll – `skr.ext.didaktikon.directionReport`
   -----------------------------------------------------------------------------
   Die Zusammenfassung zum Kopieren, als Markdown. OHNE DOM. Nur für die Teile der Regie
   (direction.js).

     directionReport.markdown(zustand, T, formate, titel)

   Je Tag Zeitschema, geplante Zeit, Beginn, Ende und Pausen, dann das Protokoll in zeitlicher
   Folge: die Einheiten mit Beginn, Ende, geplanter und tatsächlicher Dauer, Stand und ihrer
   Notiz; dazwischen die Pausen – die des Zeitschemas, genommen oder ausgelassen, und die
   spontanen kurzen. Eine Einheit ohne Zeiten (ausgelassen oder offen) steht an ihrem Platz im
   Plan.
   ============================================================================= */
(function () {
  "use strict";

  var S = window.skr.ext.didaktikon.directionSchedule;
  var MINUTE = S.MINUTE;

  function cell(t) { return String(t).replace(/\s*\n\s*/g, " ").replace(/\|/g, "\\|"); }

  /* Die Angaben über der Tabelle eines Tages. */
  function head(st, day, T, f, now) {
    var d = st.data, log = (d.dayLog || {})[day] || {}, lines = [];
    if (log.schedule && S.valid(log.schedule)) {
      var p = S.points(log.schedule), blocks = [];
      for (var i = 0; i < p.length; i += 2) blocks.push(S.fmt(p[i]) + "–" + S.fmt(p[i + 1]));
      lines.push("- " + T("directionReportSchedule", { blocks: blocks.join(", "), hours: f.hours(S.netMinutes(log.schedule)) }));
    }
    lines.push("- " + T("directionReportPlanned", { hours: f.hours(st.plannedOn(day)) }));
    if (!log.started) return lines.concat("- " + T("directionReportNotHeld"));
    var end = log.ended || (d.day === day && d.dayRunning ? now : null);
    var paused = log.ended ? log.paused || 0 : (d.day === day ? st.pausedNow(now) : 0);
    return lines.concat("- " + T("directionReportActual", {
      start: f.clock(log.started), end: end ? f.clock(end) : "–",
      net: end ? f.hours((end - log.started - paused) / MINUTE) : "–", paused: f.hours(paused / MINUTE)
    }));
  }

  /* Die Einheiten eines Tages als Zeilen, je mit der Uhrzeit, nach der sie sortiert stehen. */
  function unitRows(st, day, T, f, rows) {
    var d = st.data, last = ((d.dayLog || {})[day] || {}).started || 0;
    st.plan.units.filter(function (u) { return u.day === day; }).forEach(function (u) {
      var l = (d.log || {})[u.id];
      if (l && l.started) last = l.started;
      var real = l ? Math.round((l.ended - l.started - (l.paused || 0)) / MINUTE) + "′" : "";
      var state = d.status[u.id] === "done" ? T("directionStateDone") : d.status[u.id] === "skipped" ? T("directionStateSkipped") : "";
      rows.push({ at: last, order: rows.length, cells: [l ? f.clock(l.started) : "", l ? f.clock(l.ended) : "", cell(st.plan.entries[u.entry].title), cell(u.titleText), u.minutes + "′", real, state, cell((d.notes[u.id] || "").trim())] });
    });
    return last;
  }

  /* Die Pausen eines Tages als Zeilen: die des Zeitschemas, dann die spontanen kurzen. */
  function breakRows(st, day, T, f, rows, last, now) {
    var d = st.data, log = (d.dayLog || {})[day] || {};
    var planned = log.schedule && S.valid(log.schedule) ? S.tidy(log.schedule).breaks : [];
    Object.keys(log.breaks || {}).forEach(function (k) {
      var b = log.breaks[k], plan = planned[Number(k)];
      var label = plan ? T("directionReportBreakPlanned", { time: plan.at, minutes: plan.minutes }) : "";
      if (b.skipped) {
        var at = plan && log.started ? S.todayAt(plan.at, log.started) : last;
        rows.push({ at: at, order: rows.length, cells: ["", "", T("directionReportBreak"), label, plan ? plan.minutes + "′" : "", "", T("directionReportBreakSkipped"), ""] });
        return;
      }
      var end = b.end || (d.day === day && d.onBreak && d.onBreak.index === Number(k) ? now : null);
      rows.push({ at: b.start, order: rows.length, cells: [f.clock(b.start), end ? f.clock(end) : "–", T("directionReportBreak"), label, plan ? plan.minutes + "′" : "", end ? Math.round((end - b.start) / MINUTE) + "′" : "", T("directionReportBreakTaken"), ""] });
    });
    (log.shortBreaks || []).forEach(function (b) {
      var end = b.end || (d.day === day && d.onBreak && d.onBreak.short ? now : null);
      rows.push({ at: b.start, order: rows.length, cells: [f.clock(b.start), end ? f.clock(end) : "–", T("directionReportShortBreak"), "", Math.round(((b.until || b.start) - b.start) / MINUTE) + "′", end ? Math.round((end - b.start) / MINUTE) + "′" : "", T("directionReportBreakTaken"), ""] });
    });
  }

  function table(st, day, T, f, now) {
    var rows = [];
    breakRows(st, day, T, f, rows, unitRows(st, day, T, f, rows), now);
    rows.sort(function (x, y) { return (x.at - y.at) || (x.order - y.order); });
    var columns = ["Start", "End", "Module", "Unit", "Plan", "Real", "State", "Note"].map(function (k) { return T("directionReport" + k); });
    return ["", "| " + columns.join(" | ") + " |", "| --- | --- | --- | --- | ---: | ---: | --- | --- |"]
      .concat(rows.map(function (r) { return "| " + r.cells.join(" | ") + " |"; }), "");
  }

  function markdown(st, T, f, title) {
    var now = st.now();
    var lines = ["# " + T("directionReportTitle", { title: title }), ""];
    var days = st.plan.units.reduce(function (list, u) { if (list.indexOf(u.day) < 0) list.push(u.day); return list; }, []);
    days.forEach(function (day) {
      lines.push("## " + T("directionDay", { day: day }), "");
      lines = lines.concat(head(st, day, T, f, now), table(st, day, T, f, now));
    });
    return lines.join("\n");
  }

  window.skr.ext.register("didaktikon", function () {
    return { directionReport: Object.freeze({ markdown: markdown }) };
  });
})();
