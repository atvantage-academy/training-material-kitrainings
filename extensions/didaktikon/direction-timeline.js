/* =============================================================================
   Regie: das Zeitschema als Zeitstrahl – `skr.ext.didaktikon.directionTimeline`
   -----------------------------------------------------------------------------
   Beginn, Ende und Pausen eines Tages, für den ganzen Kurs: gewählt am Startbildschirm, vor
   jedem Tag neu einstellbar, vorbelegt mit dem des Vortags. Nur für die Teile der Regie
   (direction.js).

     directionTimeline.create(ui)   timeline(tag) – der Strahl, gegen die Module des Tages

   Ein Zeitstrahl zeigt die Blöcke in der Farbe des Themes; Beginn, Ende und Pausen lassen sich
   mit der Maus oder den Pfeiltasten verschieben, ohne sich zu überschneiden, ein Block auch als
   Ganzes. Ein Doppelklick in eine Lücke setzt einen Block, der Papierkorb löscht einen. Ein
   Umschalter wählt halben oder ganzen Tag, Schnellknöpfe setzen ein Raster für den Beginn um
   09:00, 08:30 oder 08:00 Uhr – nennt die Schulung eigene Zeitschemas, stehen statt Raster und
   Umschalter diese. Fehlt eine Pause (mehr als 150′ am Stück) oder ist sie kürzer als 15′,
   warnt der Strahl. Ein bearbeitetes Schema lässt sich unter einem Namen speichern; ein Klick
   auf ein anderes fragt dann erst nach.

   Was der Strahl gerade zeigt (`list`, die Grenzen in Minuten), gehört ihm; jede Änderung gibt er
   an die Steuerung (`ui.act.schedule`), die den Zustand ändert. Gezeichnet wird nur der Strahl,
   nicht die ganze Ansicht.
   ============================================================================= */
(function () {
  "use strict";

  var dom = window.skr.ext.didaktikon.dom;
  var S = window.skr.ext.didaktikon.directionSchedule;
  var DAY = 24 * 60, NEW_BLOCK = 15;

  function Timeline(ui, day) {
    this.ui = ui;
    this.day = day;
    this.list = S.points(ui.st.schedule());
    this.axis = null;     // [von, bis] in Minuten, beim Ziehen eingefroren
    this.drag = null;
    this.focusIndex = null;
    this.typed = "";
    this.build();
    this.draw();
  }
  var p = Timeline.prototype;

  p.el = function (tag, cls, text) { return this.ui.v.el(tag, cls, text); };
  p.T = function (key, values) { return this.ui.T(key, values); };
  p.half = function () { return this.list[this.list.length - 1] - this.list[0] <= 300; };
  p.pct = function (m) { return ((m - this.axis[0]) / (this.axis[1] - this.axis[0]) * 100) + "%"; };

  p.build = function () {
    var P = this.ui.P, self = this;
    this.box = this.el("section", P + "__timeline");
    /* Die aktuelle Uhrzeit als dünner roter Strich, sekündlich nachgeführt. */
    this.nowLine = this.el("div", P + "__tl-now");
    this.nowLine.setAttribute("aria-hidden", "true");
    this.ui.ticking.push(function () { self.placeNow(); });
    this.box.appendChild(this.head());
    this.quick = this.el("div", P + "__tl-quick");
    this.box.appendChild(this.quick);
    this.track = this.el("div", P + "__tl-track");
    this.track.setAttribute("role", "group");
    this.track.setAttribute("aria-label", this.T("directionSchedule"));
    this.track.title = this.T("directionScheduleHint");
    this.track.addEventListener("dblclick", function (e) { self.addBlock(e); });
    this.box.appendChild(this.track);
    this.ticks = this.el("div", P + "__tl-axis");
    this.ticks.setAttribute("aria-hidden", "true");
    this.box.appendChild(this.ticks);
    this.total = this.el("p", P + "__tl-sum");
    this.box.appendChild(this.total);
    this.warn = this.el("ul", P + "__tl-warnings");
    this.warn.setAttribute("role", "status");
    this.box.appendChild(this.warn);
  };

  /* Überschrift und – ohne Zeitschemas der Schulung – halber oder ganzer Tag als Schieberegler:
     links halb, rechts ganz. */
  p.head = function () {
    var P = this.ui.P, self = this, repo = this.ui.st.repo.length;
    var head = this.el("div", P + "__tl-head");
    head.appendChild(this.el("p", P + "__label", this.T(repo ? "directionScheduleRepo" : "directionScheduleStandard")));
    var modes = this.el("div", P + "__tl-modes");
    this.halfLabel = this.el("span", P + "__tl-mode", this.T("directionScheduleHalf"));
    this.fullLabel = this.el("span", P + "__tl-mode", this.T("directionScheduleFull"));
    this.toggle = this.el("button", P + "__switch");
    this.toggle.type = "button";
    this.toggle.setAttribute("role", "switch");
    this.toggle.setAttribute("aria-label", this.T("directionScheduleFull"));
    this.toggle.appendChild(this.el("span", P + "__switch-knob"));
    this.toggle.addEventListener("click", function () { self.mode(!self.half()); });
    this.halfLabel.addEventListener("click", function () { if (!self.half()) self.mode(true); });
    this.fullLabel.addEventListener("click", function () { if (self.half()) self.mode(false); });
    modes.appendChild(this.halfLabel); modes.appendChild(this.toggle); modes.appendChild(this.fullLabel);
    if (!repo) head.appendChild(modes);
    return head;
  };

  p.placeNow = function () {
    if (!this.axis) return;
    var m = S.minuteOf(this.ui.st.now());
    this.nowLine.hidden = m < this.axis[0] || m > this.axis[1];
    this.nowLine.style.left = this.pct(m);
    this.nowLine.title = this.T("directionScheduleNow", { time: S.fmt(Math.floor(m)) });
  };

  /* --- Änderungen --------------------------------------------------------------- */
  p.commit = function () { this.ui.act.schedule.set(S.fromPoints(this.list)); };
  p.edited = function () { this.ui.act.schedule.set(S.fromPoints(this.list), true); };
  p.apply = function (s) {
    var self = this;
    var go = function () { self.list = S.points(S.tidy(s)); self.axis = null; self.ui.act.schedule.set(S.fromPoints(self.list), false); self.draw(); };
    if (!this.ui.st.data.scheduleEdited) return go();
    dom.confirm(this.T("directionScheduleReplaceTitle"), this.T("directionScheduleReplaceText"), this.T("directionScheduleReplaceConfirm"))
      .then(function (yes) { if (yes === true) go(); });
  };
  p.mode = function (h) { this.apply(S.pattern(S.fmt(this.list[0]), h)); };
  /* Doppelklick in eine Lücke – eine Pause, vor dem Beginn oder nach dem Ende –: ein neuer Block
     von 15′ um die Stelle, so weit er Platz hat (5′ Abstand zu den Nachbarn). */
  p.addBlock = function (e) {
    if (e.target !== this.track) return;
    var list = this.list, m = this.minuteAt(e.clientX), k = 0;
    while (k < list.length && list[k] <= m) k++;
    if (k % 2) return;                                   // in einem Block
    var lo = k > 0 ? list[k - 1] + S.SNAP : 0;
    var hi = k < list.length ? list[k] - S.SNAP : DAY;
    if (hi - lo < NEW_BLOCK) return;
    var from = Math.round((m - NEW_BLOCK / 2) / S.SNAP) * S.SNAP;
    from = Math.max(lo, Math.min(hi - NEW_BLOCK, from));
    list.splice(k, 0, from, from + NEW_BLOCK);
    this.edited(); this.draw();
  };
  /* Einen Block löschen – nach einer Rückfrage; aus seiner Zeit wird Pause. Der letzte bleibt. */
  p.deleteBlock = function (i) {
    var self = this;
    if (this.list.length <= 2) return;
    var from = S.fmt(this.list[i]), to = S.fmt(this.list[i + 1]);
    dom.confirm(this.T("directionScheduleDeleteTitle"), this.T("directionScheduleDeleteText", { from: from, to: to }), this.T("directionScheduleDeleteConfirm")).then(function (yes) {
      if (yes !== true || S.fmt(self.list[i]) !== from) return;
      self.list.splice(i, 2);
      self.edited(); self.draw();
    });
  };
  p.minuteAt = function (x) {
    var r = this.track.getBoundingClientRect();
    var m = this.axis[0] + (x - r.left) / r.width * (this.axis[1] - this.axis[0]);
    return Math.round(m / S.SNAP) * S.SNAP;
  };
  p.clampMove = function (i, m) {
    var lo = i > 0 ? this.list[i - 1] + S.SNAP : 0;
    var hi = i < this.list.length - 1 ? this.list[i + 1] - S.SNAP : DAY - S.SNAP;
    return Math.max(lo, Math.min(hi, m));
  };
  p.nameOf = function (i) {
    if (i === 0) return this.T("directionScheduleStart");
    if (i === this.list.length - 1) return this.T("directionScheduleEnd");
    return i % 2 ? this.T("directionScheduleBreakStart") : this.T("directionScheduleBreakEnd");
  };

  /* --- Zeichnen ------------------------------------------------------------------ */
  p.draw = function () {
    if (!this.axis || !this.drag) {
      /* Die Achse reicht immer von 7 bis 18 Uhr, auch halbtags – nur ein Schema, das darüber
         hinausgeht, weitet sie auf volle Stunden. */
      this.axis = [Math.min(7 * 60, Math.floor(this.list[0] / 60) * 60), Math.max(18 * 60, Math.ceil(this.list[this.list.length - 1] / 60) * 60)];
    }
    var h = this.half();
    this.toggle.setAttribute("aria-checked", h ? "false" : "true");
    this.halfLabel.dataset.active = h ? "true" : "false";
    this.fullLabel.dataset.active = h ? "false" : "true";
    this.drawLinks(h);
    if (this.ui.st.data.scheduleEdited) this.quick.appendChild(this.nameForm());
    this.drawTrack();
    this.drawAxis();
    this.drawSum(h);
  };

  /* Die Zeitschemas als Verweise: die der Schulung oder die Standards zur Länge des Tages, dann
     die gespeicherten. Das passende ist hervorgehoben. */
  p.drawLinks = function (h) {
    var self = this, st = this.ui.st, current = S.fromPoints(this.list);
    var links = (st.repo.length ? st.repo.map(function (x) { return { label: x.name, schedule: x.schedule }; })
      : S.QUICK.map(function (start) { return { label: self.T("directionScheduleQuick", { time: start }), schedule: S.pattern(start, h) }; }))
      .concat(S.saved(st.store).filter(function (x) { return st.repo.length || S.isHalf(x.schedule) === h; })
        .map(function (x) { return { label: x.name, schedule: x.schedule, saved: true }; }));
    this.quick.textContent = "";
    links.forEach(function (x) {
      var a = self.el("button", self.ui.P + "__tl-link", x.label);
      a.type = "button";
      a.title = self.T("directionScheduleSpan", { start: x.schedule.start, end: x.schedule.end });
      if (same(current, x.schedule)) a.setAttribute("aria-current", "true");
      a.addEventListener("click", function () { self.apply(x.schedule); });
      self.quick.appendChild(x.saved ? self.savedLink(a, x) : a);
    });
  };
  /* Ein gespeichertes lässt sich wieder löschen – nach einer Rückfrage. */
  p.savedLink = function (a, x) {
    var self = this, P = this.ui.P;
    var item = this.el("span", P + "__tl-saved");
    item.appendChild(a);
    var del = this.el("button", P + "__tl-drop");
    del.type = "button";
    del.setAttribute("aria-label", this.T("directionScheduleDrop", { name: x.label }));
    del.setAttribute("title", this.T("directionScheduleDrop", { name: x.label }));
    del.appendChild(this.ui.v.icon("trash"));
    del.addEventListener("click", function () {
      dom.confirm(self.T("directionScheduleDropTitle"), self.T("directionScheduleDropText", { name: x.label }), self.T("directionScheduleDeleteConfirm"))
        .then(function (yes) {
          if (yes !== true) return;
          /* War es das eingestellte, ist der Stand wieder ungespeichert. */
          self.ui.act.schedule.drop(x.label, same(S.fromPoints(self.list), x.schedule));
          self.draw();
        });
    });
    item.appendChild(del);
    return item;
  };
  /* Nach einer Bearbeitung hinter den Verweisen: ein kleines Feld für den Namen und die
     Diskette – Enter oder ein Klick speichert. Beim Neuzeichnen bleibt, was getippt ist. */
  p.nameForm = function () {
    var self = this, P = this.ui.P;
    var form = this.el("span", P + "__tl-name");
    var input = this.el("input", P + "__tl-name-input");
    input.type = "text";
    input.maxLength = 40;
    input.placeholder = this.T("directionScheduleName");
    input.setAttribute("aria-label", this.T("directionScheduleSave"));
    input.value = this.typed;
    var keep = function () {
      var name = input.value.trim();
      if (!name) { input.focus(); return; }
      self.ui.act.schedule.keep(name, S.fromPoints(self.list));
      self.typed = "";
      self.draw();
    };
    input.addEventListener("input", function () { self.typed = input.value; });
    input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); keep(); } });
    var disk = this.el("button", P + "__tl-save");
    disk.type = "button";
    disk.setAttribute("aria-label", this.T("directionScheduleSave"));
    disk.setAttribute("title", this.T("directionScheduleSave"));
    disk.appendChild(this.ui.v.icon("save"));
    disk.addEventListener("click", keep);
    form.appendChild(input);
    form.appendChild(disk);
    return form;
  };

  /* Nur die Blöcke zählen; Pausen sind die Lücken dazwischen, ohne eigene Anzeige. Einen Block
     verschiebst Du als Ganzes – die Länge bleibt, die Pausen geben nach. */
  p.drawTrack = function () {
    var list = this.list;
    this.track.textContent = "";
    this.track.appendChild(this.nowLine);
    this.placeNow();
    for (var i = 0; i < list.length - 1; i += 2) this.track.appendChild(this.block(i));
    for (var k = 0; k < list.length; k++) this.track.appendChild(this.handle(k));
    if (this.focusIndex !== null) {
      var f = this.track.querySelector("[data-index='" + this.focusIndex + "']");
      if (f) f.focus();
      this.focusIndex = null;
    }
  };
  p.block = function (i) {
    var self = this, P = this.ui.P, list = this.list, len = list[i + 1] - list[i];
    var seg = this.el("div", P + "__tl-block");
    seg.style.left = this.pct(list[i]);
    seg.style.width = (len / (this.axis[1] - this.axis[0]) * 100) + "%";
    seg.title = this.T("directionMinutes", { minutes: len }) + " · " + this.T("directionScheduleMoveBlock");
    if (len >= 30) seg.appendChild(this.el("span", P + "__tl-len", this.T("directionMinutes", { minutes: len })));
    if (len > S.LONGEST) seg.dataset.long = "true";
    seg.addEventListener("pointerdown", this.startDrag(i, true));
    if (list.length > 2) {
      var what = this.T("directionScheduleDelete", { from: S.fmt(list[i]), to: S.fmt(list[i + 1]) });
      var trash = this.el("button", P + "__tl-delete");
      trash.type = "button";
      trash.setAttribute("aria-label", what);
      trash.setAttribute("title", what);
      trash.appendChild(this.ui.v.icon("trash"));
      trash.addEventListener("pointerdown", function (e) { e.stopPropagation(); });
      trash.addEventListener("click", function () { self.deleteBlock(i); });
      seg.appendChild(trash);
    }
    return seg;
  };
  p.handle = function (i) {
    var self = this, m = this.list[i];
    var hdl = this.el("div", this.ui.P + "__tl-handle");
    hdl.style.left = this.pct(m);
    hdl.tabIndex = 0;
    hdl.dataset.index = String(i);
    hdl.setAttribute("role", "slider");
    hdl.setAttribute("aria-label", this.nameOf(i));
    hdl.setAttribute("aria-valuemin", String(this.clampMove(i, 0)));
    hdl.setAttribute("aria-valuemax", String(this.clampMove(i, DAY)));
    hdl.setAttribute("aria-valuenow", String(m));
    hdl.setAttribute("aria-valuetext", this.T("directionScheduleAt", { time: S.fmt(m) }));
    hdl.dataset.pos = i % 2 ? "above" : "below";
    hdl.appendChild(this.el("span", this.ui.P + "__tl-time", S.fmt(m)));
    hdl.addEventListener("pointerdown", this.startDrag(i, false));
    hdl.addEventListener("keydown", function (e) {
      var step = e.shiftKey ? 15 : S.SNAP;
      var d = e.key === "ArrowLeft" || e.key === "ArrowDown" ? -step : e.key === "ArrowRight" || e.key === "ArrowUp" ? step : 0;
      if (!d) return;
      e.preventDefault();
      self.list[i] = self.clampMove(i, self.list[i] + d);
      self.focusIndex = i;
      self.edited(); self.draw();
    });
    return hdl;
  };
  p.drawAxis = function () {
    this.ticks.textContent = "";
    for (var t = this.axis[0]; t <= this.axis[1]; t += 60) {
      var tick = this.el("span", this.ui.P + "__tl-tick", String(t / 60));
      tick.style.left = this.pct(t);
      this.ticks.appendChild(tick);
    }
  };
  /* Unterrichtszeit gegen die Module des Tages – bei einem halben Tag einer Schulung mit ganzen
     Tagen gegen die Hälfte. */
  p.drawSum = function (h) {
    var self = this, st = this.ui.st, f = this.ui.f, day = this.day, s = S.fromPoints(this.list);
    var net = S.netMinutes(s);
    var planned = day ? st.plannedOn(day) : 0;
    var need = h && !st.half ? Math.round(planned / 2) : planned;
    this.total.textContent = this.T("directionScheduleNet", { hours: f.hours(net) }) +
      (day ? " · " + this.T(h && !st.half ? "directionSchedulePlannedHalf" : "directionSchedulePlanned", { day: day, hours: f.hours(need) }) : "");
    this.warn.textContent = "";
    if (day && net < need) this.warn.appendChild(this.el("li", null, this.T("directionScheduleShort", { day: day, missing: f.hours(need - net) })));
    S.warnings(s).forEach(function (w) { self.warn.appendChild(self.el("li", null, self.T(w.key, w.values))); });
  };

  /* --- Ziehen: eine Grenze für sich oder einen Block als Ganzes – nie über die Nachbarn hinaus. */
  p.startDrag = function (i, whole) {
    var self = this;
    return function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      self.drag = { i: i, whole: whole, origin: self.minuteAt(e.clientX), start: self.list.slice() };
      self.moving = function (ev) { self.move(ev); };
      window.addEventListener("pointermove", self.moving);
      window.addEventListener("pointerup", function () { self.end(); }, { once: true });
    };
  };
  p.move = function (e) {
    var drag = this.drag;
    if (!drag) return;
    var d = this.minuteAt(e.clientX) - drag.origin;
    var pts = drag.start.slice();
    if (drag.whole) {
      var lo = (drag.i > 0 ? pts[drag.i - 1] + S.SNAP : 0) - pts[drag.i];
      var hi = (drag.i + 2 < pts.length ? pts[drag.i + 2] - S.SNAP : DAY) - pts[drag.i + 1];
      d = Math.max(lo, Math.min(hi, d));
      pts[drag.i] += d; pts[drag.i + 1] += d;
    } else {
      this.list = pts;
      pts[drag.i] = this.clampMove(drag.i, drag.start[drag.i] + d);
    }
    this.list = pts;
    this.draw();
  };
  p.end = function () {
    window.removeEventListener("pointermove", this.moving);
    var moved = this.drag && !same(this.drag.start, this.list);
    this.drag = null;
    if (moved) this.edited(); else this.commit();
    this.draw();
  };

  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  function create(ui) {
    return { timeline: function (day) { return new Timeline(ui, day).box; } };
  }

  window.skr.ext.register("didaktikon", function () {
    return { directionTimeline: Object.freeze({ create: create }) };
  });
})();
