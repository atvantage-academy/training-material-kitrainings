/* =============================================================================
   Regie: der Tag als Zeitstrahl – `skr.ext.didaktikon.directionDaybar`
   -----------------------------------------------------------------------------
   Über den Karten: die Blöcke des Zeitschemas, die aktuelle Uhrzeit als roter Strich, darauf
   das laufende Modul und die folgenden Module des Tages, so wie sie nach dem Plan noch kommen –
   die Pausen bleiben frei. Was über das Ende des Tages hinausgeht, ist markiert. So sieht die
   Trainer:in, wie sie zeitlich steht und wie viel noch kommt. Sekündlich nachgeführt; liest
   den Zustand, ändert ihn nie. Nur für die Teile der Regie (direction.js).

     directionDaybar.create(ui)   day(u) – der Strahl zur laufenden Einheit u
   ============================================================================= */
(function () {
  "use strict";

  var S = window.skr.ext.didaktikon.directionSchedule;

  /* Die Blöcke des Tages, wie er läuft, und darauf die Module ab jetzt. */
  function layout(ui, u, now) {
    var st = ui.st;
    var s = st.scheduleToday(now), p = S.points(s), blocks = [];
    for (var i = 0; i < p.length; i += 2) if (p[i + 1] > p[i]) blocks.push([p[i], p[i + 1]]);
    var nowMin = S.minuteOf(now), rest = st.restOfDay(u, now);
    var t = nowMin;
    var placed = rest.rest.map(function (r, k) {
      var lay = S.place(t, r.minutes, blocks);
      t = lay.end;
      return { id: r.id, parts: (k === 0 ? [[rest.since, nowMin, false]] : []).concat(lay.parts), end: lay.end };
    });
    var from = Math.min(7 * 60, Math.floor(p[0] / 60) * 60);
    var to = Math.max(18 * 60, Math.ceil(Math.max(p[p.length - 1], t, nowMin) / 60) * 60);
    return { schedule: s, points: p, blocks: blocks, placed: placed, now: nowMin, from: from, to: to };
  }

  function drawEntries(ui, track, l, pct, wid) {
    var P = ui.P, T = ui.T, v = ui.v;
    l.placed.forEach(function (m, k) {
      var title = ui.plan.entries[m.id].title;
      var widest = 0;
      m.parts.forEach(function (part, j) { if (part[1] - part[0] > m.parts[widest][1] - m.parts[widest][0]) widest = j; });
      m.parts.forEach(function (part, j) {
        if (part[1] - part[0] <= 0) return;
        var e = v.el("div", P + "__dl-entry");
        e.dataset.kind = k === 0 ? "current" : (k % 2 ? "next" : "next-alt");
        if (part[2]) e.dataset.over = "true";
        e.style.left = pct(part[0]); e.style.width = wid(part[0], part[1]);
        e.title = title + " · " + T("directionScheduleSpan", { start: S.fmt(Math.floor(part[0])), end: S.fmt(Math.ceil(part[1])) });
        if (j === widest) e.appendChild(v.el("span", P + "__dl-label", title));
        track.appendChild(e);
      });
    });
  }

  function draw(ui, parts, u, now) {
    var P = ui.P, T = ui.T, v = ui.v;
    var l = layout(ui, u, now);
    var pct = function (m) { return ((m - l.from) / (l.to - l.from) * 100) + "%"; };
    var wid = function (a, b) { return ((b - a) / (l.to - l.from) * 100) + "%"; };
    parts.track.textContent = "";
    l.blocks.forEach(function (b) {
      var e = v.el("div", P + "__dl-block");
      e.style.left = pct(b[0]); e.style.width = wid(b[0], b[1]);
      parts.track.appendChild(e);
    });
    drawEntries(ui, parts.track, l, pct, wid);
    var line = v.el("div", P + "__dl-now");
    line.style.left = pct(l.now);
    line.title = T("directionScheduleNow", { time: S.fmt(Math.floor(l.now)) });
    parts.track.appendChild(line);
    parts.ticks.textContent = "";
    for (var h = l.from; h <= l.to; h += 60) {
      var tick = v.el("span", P + "__tl-tick", String(h / 60));
      tick.style.left = pct(h);
      parts.ticks.appendChild(tick);
    }
    var last = l.placed.length ? l.placed[l.placed.length - 1].end : l.now;
    var over = Math.round(last - l.points[l.points.length - 1]);
    parts.end.textContent = T(over > 0 ? "directionDayOver" : "directionDayFits", { time: S.fmt(Math.round(last) % (24 * 60)), end: l.schedule.end, minutes: over });
    parts.end.dataset.over = over > 0 ? "true" : "false";
  }

  function day(ui, u) {
    var P = ui.P, T = ui.T, v = ui.v, st = ui.st;
    var box = v.el("section", P + "__daybar");
    box.setAttribute("aria-label", T("directionDayTimeline"));
    var parts = { track: v.el("div", P + "__dl-track"), ticks: v.el("div", P + "__dl-axis"), end: v.el("span", P + "__dl-end") };
    parts.ticks.setAttribute("aria-hidden", "true");
    var caption = v.el("p", P + "__dl-caption");
    caption.appendChild(parts.end);
    box.appendChild(parts.track);
    box.appendChild(parts.ticks);
    box.appendChild(caption);
    ui.ticking.push(function (now) { draw(ui, parts, u, now); });
    draw(ui, parts, u, st.now());
    return box;
  }

  function create(ui) {
    return {
      day: function (u) { return day(ui, u); }
    };
  }

  window.skr.ext.register("didaktikon", function () {
    return { directionDaybar: Object.freeze({ create: create }) };
  });
})();
