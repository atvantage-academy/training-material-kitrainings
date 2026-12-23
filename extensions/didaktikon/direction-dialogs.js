/* =============================================================================
   Regie: Dialoge und Details – `skr.ext.didaktikon.directionDialogs`
   -----------------------------------------------------------------------------
   Die Dialoge aus der Leiste und das Panel mit den Details im Modul. Lesen den Zustand, ändern
   ihn nie: Jeder Knopf ruft eine Handlung der Steuerung (`ui.act`). Nur für die Teile der Regie
   (direction.js).

     directionDialogs.create(ui)   overview(), notes(), log(), finish(), reset(), clock(),
                                   schedule(), details(einheit), detailsOpen(), closeDetails()

     - ÜBERSICHT aller Module je Tag zum Springen und Auslassen.
     - NOTIZEN je Einheit, mit Tag, Modul und Einheit.
     - PROTOKOLL zwischendurch: der Stand bis jetzt zum Lesen und Kopieren – nichts wird gelöscht.
     - KURS BEENDEN: das Protokoll zum Kopieren, danach wird der ganze Stand gelöscht.
     - ZURÜCKSETZEN, aus „Willkommen zurück“: erst nach der Rückfrage, die nennt, wie viele
       Notizen es trifft.
     - ZEITSCHEMA des laufenden Tages: gilt ab sofort und ist Vorgabe für den nächsten Tag.
     - TESTUHR (nur in der lokalen Vorschau): eine Uhrzeit von heute festlegen, sie in Schritten
       weiterstellen oder zur echten Zeit zurückkehren.
     - DETAILS IM MODUL als Panel von rechts: Lädt die Modulseite, nimmt ihren Inhalt (`main`)
       und setzt ihn ein; Verweise und Bilder darin zeigen weiter auf ihre Ziele. Geschlossen
       wird mit ✕, Escape oder einem Klick daneben. Gelingt das Laden nicht, öffnet die
       Modulseite selbst.
   ============================================================================= */
(function () {
  "use strict";

  var S = window.skr.ext.didaktikon.directionSchedule;
  var R = window.skr.ext.didaktikon.directionReport;

  function open(ui, kind, title, body, actions) {
    var P = ui.P, T = ui.T, v = ui.v, dialog = ui.dialog;
    ui.local.dialogKind = kind;
    dialog.textContent = "";
    var head = v.el("div", P + "__dialog-head");
    head.appendChild(v.el("h2", null, title));
    var close = v.button("✕", P + "__btn--icon", function () { dialog.close(); });
    close.setAttribute("aria-label", T("directionClose"));
    head.appendChild(close);
    dialog.appendChild(head);
    dialog.appendChild(body);
    if (actions) dialog.appendChild(actions);
    if (!dialog.open) dialog.showModal();
    ui.remember();
  }

  function stateLabel(ui, u, cur) {
    var T = ui.T, st = ui.st;
    if (cur && cur.id === u.id) return T("directionStateCurrent");
    if (st.data.status[u.id] === "done") return T("directionStateDone");
    if (st.data.status[u.id] === "skipped") return T("directionStateSkipped");
    return "";
  }

  function overviewEntry(ui, id, cur) {
    var P = ui.P, T = ui.T, v = ui.v, st = ui.st;
    var m = ui.plan.entries[id], box = v.el("section", P + "__ov-entry");
    var openUnits = m.units.filter(function (x) { return st.isOpen(x); });
    box.dataset.state = !openUnits.length ? (m.units.every(function (x) { return st.data.status[x.id] === "skipped"; }) ? "skipped" : "done")
      : cur && cur.entry === id ? "current" : "open";
    var head = v.el("div", P + "__ov-head");
    var title = m.href ? v.el("a", null, m.title) : v.el("span", null, m.title);
    if (m.href) title.href = m.href;
    head.appendChild(title);
    head.appendChild(v.el("span", P + "__ov-count", (m.units.length - openUnits.length) + "/" + m.units.length + " · " + T("directionMinutes", { minutes: window.skr.ext.didaktikon.directionState.sum(m.units) })));
    if (openUnits.length) head.appendChild(v.button(T("directionSkipModule"), "", function () { ui.act.skipEntry(id); overview(ui); }));
    box.appendChild(head);
    var ul = v.el("ul", P + "__list");
    m.units.forEach(function (u) {
      var li = v.unitLine(u, false), label = stateLabel(ui, u, cur);
      if (label) li.appendChild(v.el("span", P + "__item-state", label));
      li.dataset.state = cur && cur.id === u.id ? "current" : st.data.status[u.id] || "open";
      if (!cur || cur.id !== u.id) li.appendChild(v.button(T("directionJump"), P + "__btn--small", function () { ui.act.jump(u.id); }));
      ul.appendChild(li);
    });
    box.appendChild(ul);
    return box;
  }

  function overview(ui) {
    var P = ui.P, T = ui.T, v = ui.v, st = ui.st;
    var body = v.el("div", P + "__overview"), cur = st.current(), shownDay = 0;
    ui.plan.order.forEach(function (id) {
      var day = ui.plan.entries[id].units[0].day;
      if (day !== shownDay) { shownDay = day; body.appendChild(v.el("h3", null, T("directionDay", { day: day }))); }
      body.appendChild(overviewEntry(ui, id, cur));
    });
    open(ui, "overview", T("directionOverview"), body);
  }

  function notes(ui) {
    var P = ui.P, T = ui.T, v = ui.v, st = ui.st;
    var body = v.el("div", P + "__notes"), list = st.notesList();
    if (!list.length) body.appendChild(v.el("p", null, T("directionNotesNone")));
    list.forEach(function (u) {
      var box = v.el("section", P + "__note-entry");
      box.appendChild(v.el("p", P + "__note-where", T("directionDay", { day: u.day }) + " · " + ui.plan.entries[u.entry].title + " · " + u.titleText));
      box.appendChild(v.el("p", P + "__note-text", st.data.notes[u.id]));
      body.appendChild(box);
    });
    open(ui, "notes", T("directionNotes"), body);
  }

  /* Ein Feld mit dem Protokoll und „Kopieren“. */
  function reportBox(ui, body, actions) {
    var st = ui.st, f = ui.f, T = ui.T, v = ui.v;
    var area = v.el("textarea");
    area.readOnly = true;
    area.rows = 16;
    area.value = R.markdown(st, T, f, ui.title);
    body.appendChild(area);
    var copy = v.button(T("directionCopy"), "", function () {
      area.select();
      var ok = function () { copy.textContent = T("directionCopied"); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(area.value).then(ok, function () { document.execCommand("copy"); ok(); });
      else { document.execCommand("copy"); ok(); }
    });
    actions.appendChild(copy);
  }

  function log(ui) {
    var P = ui.P, T = ui.T, v = ui.v;
    var body = v.el("div", P + "__finish"), actions = v.el("div", P + "__actions");
    body.appendChild(v.el("p", null, T("directionLogLead")));
    reportBox(ui, body, actions);
    open(ui, "log", T("directionLog"), body, actions);
  }

  function finish(ui) {
    var P = ui.P, T = ui.T, v = ui.v, dialog = ui.dialog;
    var body = v.el("div", P + "__finish"), actions = v.el("div", P + "__actions");
    body.appendChild(v.el("p", null, T("directionFinishLead")));
    reportBox(ui, body, actions);
    actions.appendChild(v.button(T("directionFinishConfirm"), P + "__btn--danger", function () { ui.act.forget(false); }));
    actions.appendChild(v.button(T("directionCancel"), "", function () { dialog.close(); }));
    open(ui, "finish", T("directionFinish"), body, actions);
  }

  function reset(ui) {
    var P = ui.P, T = ui.T, v = ui.v, st = ui.st, dialog = ui.dialog;
    var body = v.el("div", P + "__finish"), actions = v.el("div", P + "__actions");
    body.appendChild(v.el("p", null, T("directionResetLead")));
    var count = st.notesList().length;
    if (count) body.appendChild(v.el("p", null, count === 1 ? T("directionResetNotesOne") : T("directionResetNotes", { count: count })));
    actions.appendChild(v.button(T("directionResetConfirm"), P + "__btn--danger", function () { ui.act.forget(true); }));
    actions.appendChild(v.button(T("directionCancel"), "", function () { dialog.close(); }));
    open(ui, "reset", T("directionResetTitle"), body, actions);
  }

  function clock(ui) {
    var P = ui.P, T = ui.T, f = ui.f, v = ui.v, st = ui.st, dialog = ui.dialog;
    var body = v.el("div", P + "__clock-dialog"), row = v.el("div", P + "__clock-row");
    body.appendChild(v.el("p", null, T("directionTestClockLead")));
    var input = v.el("input", P + "__clock-input");
    input.type = "time";
    input.setAttribute("aria-label", T("directionTestClockTime"));
    var at = new Date(st.now());
    input.value = f.pad(at.getHours()) + ":" + f.pad(at.getMinutes());
    input.addEventListener("change", function () {
      if (S.hm(input.value) === null) return;
      ui.act.setClock(S.todayAt(input.value, st.now()));
      clock(ui);
    });
    row.appendChild(input);
    [-5, 1, 5, 15, 60].forEach(function (step) {
      row.appendChild(v.button((step > 0 ? "+" : "−") + Math.abs(step) + "′", P + "__btn--small", function () {
        ui.act.setClock(st.now() + step * S.MINUTE);
        clock(ui);
      }));
    });
    body.appendChild(row);
    var actions = v.el("div", P + "__actions");
    if (st.fixedClock() !== null) actions.appendChild(v.button(T("directionTestClockLive"), "", function () { ui.act.setClock(null); dialog.close(); }));
    else actions.appendChild(v.button(T("directionTestClockFix"), P + "__btn--primary", function () { ui.act.setClock(st.now()); clock(ui); }));
    open(ui, "clock", T("directionTestClock"), body, actions);
  }

  function schedule(ui) {
    var P = ui.P, T = ui.T, v = ui.v, st = ui.st;
    var body = v.el("div", P + "__schedule-dialog");
    body.appendChild(ui.timeline(st.data.day));
    open(ui, "schedule", T("directionSchedule"), body);
  }

  /* --- Details im Modul ---------------------------------------------------------- */
  function details(ui, u) {
    var v = ui.v;
    if (!u) return false;
    var d = v.detailsOf(u);
    if (!d) return false;
    ui.local.drawerUnit = u.id;
    openDrawer(ui, d.getAttribute("href"), ui.plan.entries[u.entry].title);
    return true;
  }
  function detailsOpen(ui) {
    return !!(ui.widgets.drawer && ui.widgets.drawer.open);
  }
  function closeDetails(ui) {
    if (detailsOpen(ui)) ui.widgets.drawer.close();
  }
  function drawerPanel(ui, title) {
    var P = ui.P, T = ui.T, v = ui.v;
    var panel = v.el("div", P + "__drawer-panel"), head = v.el("div", P + "__drawer-head");
    head.appendChild(v.el("h2", null, title));
    head.appendChild(v.tool("close", T("directionClose"), function () { ui.widgets.drawer.close(); }));
    panel.appendChild(head);
    var body = v.el("div", P + "__drawer-body");
    body.appendChild(v.el("p", P + "__lead", T("directionDetailsLoading")));
    panel.appendChild(body);
    ui.widgets.drawer.appendChild(panel);
    return body;
  }
  function openDrawer(ui, href, title) {
    var P = ui.P, T = ui.T, v = ui.v;
    if (!ui.widgets.drawer) {
      ui.widgets.drawer = v.el("dialog", P + "__drawer");
      ui.widgets.drawer.setAttribute("aria-label", T("directionDetails"));
      ui.widgets.drawer.addEventListener("click", function (e) { if (e.target === ui.widgets.drawer) ui.widgets.drawer.close(); });
      ui.widgets.drawer.addEventListener("close", function () { ui.local.drawerUnit = null; ui.remember(); });
      ui.root.appendChild(ui.widgets.drawer);
    }
    ui.widgets.drawer.textContent = "";
    var body = drawerPanel(ui, title);
    if (!ui.widgets.drawer.open) ui.widgets.drawer.showModal();
    ui.remember();
    var url = new URL(href, location.href);
    fetch(url.href.split("#")[0]).then(function (r) {
      if (!r.ok) throw new Error(String(r.status));
      return r.text();
    }).then(function (html) { fill(ui, body, html, url); }).catch(function () {
      ui.widgets.drawer.close();
      location.href = url.href;
    });
  }
  function fill(ui, body, html, url) {
    var doc = new DOMParser().parseFromString(html, "text/html");
    var main = doc.querySelector("main") || doc.body;
    main.querySelectorAll("script, style, link").forEach(function (x) { x.parentNode.removeChild(x); });
    ["href", "src", "poster"].forEach(function (attr) {
      main.querySelectorAll("[" + attr + "]").forEach(function (x) {
        var val = x.getAttribute(attr);
        if (!val || val.charAt(0) === "#") return;
        try { x.setAttribute(attr, new URL(val, url).href); } catch (e) { /* bleibt */ }
      });
    });
    body.textContent = "";
    Array.prototype.slice.call(main.childNodes).forEach(function (n) { body.appendChild(document.importNode(n, true)); });
    if (url.hash) {
      var target = body.querySelector("[id='" + decodeURIComponent(url.hash.slice(1)).replace(/'/g, "") + "']");
      if (target) target.scrollIntoView({ block: "start" });
    }
  }

  function create(ui) {
    ui.dialog.addEventListener("close", function () { ui.local.dialogKind = ""; ui.remember(); });
    return {
      overview: function () { return overview(ui); },
      notes: function () { return notes(ui); },
      log: function () { return log(ui); },
      finish: function () { return finish(ui); },
      reset: function () { return reset(ui); },
      clock: function () { return clock(ui); },
      schedule: function () { return schedule(ui); },
      details: function (u) { return details(ui, u); },
      detailsOpen: function () { return detailsOpen(ui); },
      closeDetails: function () { return closeDetails(ui); }
    };
  }

  window.skr.ext.register("didaktikon", function () {
    return { directionDialogs: Object.freeze({ create: create }) };
  });
})();
