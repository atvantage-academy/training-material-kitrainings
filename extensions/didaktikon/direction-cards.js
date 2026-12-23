/* =============================================================================
   Regie: die Karten im laufenden Tag – `skr.ext.didaktikon.directionCards`
   -----------------------------------------------------------------------------
   Liest den Zustand, ändert ihn nie: Jeder Knopf ruft eine Handlung der Steuerung (`ui.act`).
   Nur für die Teile der Regie (direction.js).

     directionCards.create(ui)   now(u), next(liste), today(), breakPrompt(u, b), onBreak(), breakBand()

     - JETZT: genau eine Einheit – Art, Modul, Titel, Hinweis, Material, „Details im Modul“ als
       Panel, die Notiz, „Erledigt“, die laufende Zeit gegen die Vorgabe, Pause und Weiter, im
       Menü „…“ Auslassen und kurze Pausen. Das Ende eines Moduls ist markiert.
     - DANACH: die nächsten zwei offenen Einheiten, je mit Details und Material zum Vorarbeiten.
     - HEUTE NOCH: was am Tag offen ist, gegen die Zeit, die der Tag noch hat.
     - PAUSENZEIT an einer Grenze: ein Vorschlag als Hauptknopf – „Erst noch «Modul»“, wenn der
       Rest des Moduls noch vor die Pause passt, sonst „Pause bis …“ –, die andere Wahl daneben.
     - DIE PAUSE: Die Uhr steht, die Karte zählt bis zum Ende laut Zeitschema herunter; danach
       ist „Weiter“ hervorgehoben, weiter geht es erst mit dem Klick.
     - DAS BAND über der laufenden Einheit, sobald eine Pause fällig ist: „Pause jetzt“ und „Nach
       dieser Einheit“. Ohne Klick läuft alles weiter.
   ============================================================================= */
(function () {
  "use strict";

  var MINUTE = window.skr.ext.didaktikon.directionSchedule.MINUTE;
  var SHORT_BREAKS = [5, 10, 15];

  function nowHead(ui, u) {
    var P = ui.P, T = ui.T, v = ui.v;
    var m = ui.plan.entries[u.entry];
    var kicker = v.el("p", P + "__kicker");
    kicker.appendChild(v.kindBadge(u));
    var mod = m.href ? v.el("a", P + "__entry") : v.el("span", P + "__entry");
    mod.textContent = m.title;
    if (m.href) mod.href = m.href;
    kicker.appendChild(mod);
    if (u.last) kicker.appendChild(v.el("span", P + "__end", T("directionModuleEnd")));
    var top = v.el("div", P + "__top");
    top.appendChild(kicker);
    /* Rechts oben: die Details im Modul – als Panel von rechts, nicht als neue Seite. */
    if (v.detailsOf(u)) top.appendChild(v.tool("details", T("directionDetails"), function () { ui.open.details(u); }, P + "__tool--details"));
    return top;
  }

  function now(ui, u) {
    var P = ui.P, T = ui.T, v = ui.v;
    var c = v.card("now");
    c.appendChild(nowHead(ui, u));
    var h = v.el("h2", P + "__headline");
    h.innerHTML = u.titleHtml;
    c.appendChild(h);
    if (u.hint) {
      var hint = u.hint.cloneNode(true);
      hint.className = P + "__hint";
      c.appendChild(hint);
    }
    var list = v.materialsOf(u);
    if (list.childNodes.length) {
      var box = v.el("div", P + "__materials");
      box.appendChild(v.el("p", P + "__label", T("directionMaterial")));
      box.appendChild(list);
      c.appendChild(box);
    }
    /* Die Notiz offen links über die übrige Breite, „Erledigt“ rechts daneben. */
    var row = v.el("div", P + "__finish-row");
    row.appendChild(note(ui, u));
    row.appendChild(finish(ui, u));
    c.appendChild(row);
    return c;
  }

  function note(ui, u) {
    var P = ui.P, T = ui.T, v = ui.v, st = ui.st;
    var area = v.el("textarea", P + "__note");
    area.rows = 2;
    area.setAttribute("aria-label", T("directionNote"));
    area.placeholder = T("directionNotePlaceholder");
    area.value = st.data.notes[u.id] || "";
    area.addEventListener("input", function () { ui.act.note(u.id, area.value); });
    return area;
  }

  /* Rechts: „Erledigt“, darunter die laufende Zeit der Einheit gegen ihre Vorgabe und der Knopf
     für Pause und Weiter. In der Pause steht die Zeit still. */
  function finish(ui, u) {
    var P = ui.P, T = ui.T, f = ui.f, v = ui.v, st = ui.st;
    var side = v.el("div", P + "__finish-side");
    side.appendChild(v.button("✓ " + T("directionDone"), P + "__btn--primary", function () { v.leave(function () { ui.act.done(u); }); }));
    var row = v.el("div", P + "__unit-clock");
    var elapsed = v.el("span", P + "__unit-time");
    ui.ticking.push(function (now) {
      var seconds = Math.floor(st.running(now) * 60);
      elapsed.textContent = T("directionUnitClock", { minutes: f.pad(Math.floor(seconds / 60)), seconds: f.pad(seconds % 60), planned: u.minutes });
      elapsed.dataset.over = seconds > u.minutes * 60 ? "true" : "false";
    });
    var paused = !!st.data.pauseStart;
    if (paused) elapsed.dataset.paused = "true";
    var pause = v.tool(paused ? "play" : "pause", paused ? T("directionResume") : T("directionPause"), ui.act.togglePause, P + "__tool--pause" + (paused ? " " + P + "__btn--active" : ""));
    pause.setAttribute("aria-pressed", paused ? "true" : "false");
    ui.widgets.pause = pause; ui.widgets.unitClock = elapsed;
    row.appendChild(elapsed);
    row.appendChild(pause);
    row.appendChild(more(ui, u));
    side.appendChild(row);
    return side;
  }

  function menuItem(ui, label, title, onClick) {
    var P = ui.P, v = ui.v;
    var item = v.button(label, P + "__menu-item", onClick);
    item.setAttribute("role", "menuitem");
    if (title) item.title = title;
    return item;
  }

  /* „…“: die Einheit oder den Rest des Moduls überspringen und kurze Pausen – selten gebraucht,
     daher im Menü. Überspringen heißt „nicht durchgeführt“: keine Ist-Zeit. */
  function more(ui, u) {
    var P = ui.P, T = ui.T, v = ui.v;
    var menu = v.el("div", P + "__menu");
    menu.hidden = true;
    menu.setAttribute("role", "menu");
    var hide = function () { menu.hidden = true; };
    var skipOne = menuItem(ui, T("directionSkip"), T("directionSkipHint"), function () { hide(); v.leave(function () { ui.act.skip(u); }); });
    menu.appendChild(skipOne);
    menu.appendChild(menuItem(ui, T("directionSkipModule"), T("directionSkipModuleHint"), function () { hide(); v.leave(function () { ui.act.skipEntry(u.entry); }); }));
    SHORT_BREAKS.forEach(function (minutes) {
      menu.appendChild(menuItem(ui, T("directionShortBreak", { minutes: minutes }), "", function () { hide(); ui.act.startShortBreak(minutes); }));
    });
    var toggle = v.tool("more", T("directionMore"), function (e) {
      e.stopPropagation();
      menu.hidden = !menu.hidden;
      toggle.setAttribute("aria-expanded", menu.hidden ? "false" : "true");
      if (!menu.hidden) skipOne.focus();
    });
    toggle.setAttribute("aria-haspopup", "menu");
    toggle.setAttribute("aria-expanded", "false");
    closeOutside(ui, menu, toggle);
    var box = v.el("div", P + "__more");
    box.appendChild(toggle);
    box.appendChild(menu);
    return box;
  }
  /* Escape oder ein Klick daneben schließt das Menü; beim nächsten Zeichnen fällt das ab. */
  function closeOutside(ui, menu, toggle) {
    var close = function (e) {
      if (menu.hidden) return;
      if (e.type === "keydown" && e.key !== "Escape") return;
      if (e.type === "click" && menu.contains(e.target)) return;
      menu.hidden = true;
      toggle.setAttribute("aria-expanded", "false");
      if (e.type === "keydown") toggle.focus();
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    ui.cleanups.push(function () {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    });
  }

  function next(ui, list) {
    var P = ui.P, T = ui.T, v = ui.v;
    var c = v.card("next");
    c.appendChild(v.el("p", P + "__label", T("directionNext")));
    var ul = v.el("ul", P + "__list");
    list.forEach(function (u) {
      var li = v.unitLine(u, true);
      if (v.detailsOf(u)) li.appendChild(v.tool("details", T("directionDetails"), function () { ui.open.details(u); }, P + "__tool--small"));
      var material = v.materialsOf(u);
      if (material.childNodes.length) {
        material.className = P + "__links " + P + "__links--inline";
        li.appendChild(material);
      }
      ul.appendChild(li);
    });
    c.appendChild(ul);
    return c;
  }

  function today(ui) {
    var P = ui.P, T = ui.T, v = ui.v, st = ui.st;
    var list = st.today();
    var d = v.el("details", P + "__card " + P + "__card--today");
    d.id = "skr-didaktikon-direction-today";
    d.open = ui.local.todayOpen;
    d.addEventListener("toggle", function () { ui.act.todayOpen(d.open); });
    var s = v.el("summary");
    s.appendChild(v.el("span", P + "__label", T("directionToday")));
    var lead = v.el("span", P + "__lead");
    s.appendChild(lead);
    d.appendChild(s);
    ui.ticking.push(function (now) {
      if (!list.length) { lead.textContent = T("directionTodayNone"); return; }
      var left = Math.max(0, Math.round(st.budgetOf(st.data.day) - st.elapsed(now)));
      var planned = window.skr.ext.didaktikon.directionState.sum(list);
      lead.textContent = T("directionTodayLead", { units: list.length, planned: planned, left: left });
      lead.dataset.tight = planned > left ? "true" : "false";
    });
    var ul = v.el("ul", P + "__list");
    var cur = st.current();
    list.forEach(function (u) {
      var li = v.unitLine(u, true);
      if (cur && u.id === cur.id) li.dataset.current = "true";
      ul.appendChild(li);
    });
    d.appendChild(ul);
    return d;
  }

  function breakCard(ui, headline) {
    var P = ui.P, T = ui.T, v = ui.v;
    var c = v.card("break");
    var kicker = v.el("p", P + "__kicker");
    kicker.appendChild(v.el("span", P + "__break-kicker", T("directionBreakTime")));
    c.appendChild(kicker);
    c.appendChild(v.el("h2", P + "__headline", headline));
    return c;
  }

  /* Die Karte zur vorgeschlagenen Pause b (st.proposedBreak). */
  function breakPrompt(ui, u, b) {
    var P = ui.P, T = ui.T, f = ui.f, v = ui.v, st = ui.st;
    var at = st.now();
    var c = breakCard(ui, at >= b.from ? T("directionBreakDueSince", { time: b.at }) : T("directionBreakDueAt", { time: b.at }));
    c.appendChild(v.el("p", P + "__break-lead", T("directionBreakLength", { minutes: b.minutes })));
    var actions = v.el("div", P + "__actions");
    var pauseLabel = T("directionBreakStart", { time: f.clock(at + b.minutes * MINUTE) });
    if (st.fitsBefore(u, b, at)) {
      actions.appendChild(v.button(T("directionBreakFirst", { module: ui.plan.entries[u.entry].title, minutes: st.openMinutesFrom(u) }), P + "__btn--primary", function () { ui.act.breakFirst(); }));
      actions.appendChild(v.button(pauseLabel, "", function () { ui.act.startBreak(b, true); }));
    } else {
      actions.appendChild(v.button(pauseLabel, P + "__btn--primary", function () { ui.act.startBreak(b, true); }));
      actions.appendChild(v.button(T("directionBreakSkip"), "", function () { ui.act.skipBreak(b); }));
    }
    c.appendChild(actions);
    return c;
  }

  function onBreak(ui) {
    var P = ui.P, T = ui.T, f = ui.f, v = ui.v, st = ui.st;
    var c = breakCard(ui, T("directionOnBreak"));
    var left = v.el("p", P + "__break-left");
    c.appendChild(left);
    var actions = v.el("div", P + "__actions");
    var resume = v.button(T("directionBreakResume"), P + "__btn--primary", function () { ui.act.endBreak(); });
    actions.appendChild(resume);
    c.appendChild(actions);
    ui.ticking.push(function (now) {
      var until = st.data.onBreak ? st.data.onBreak.until : now;
      var over = now >= until;
      left.textContent = over ? T("directionBreakOver", { time: f.clock(until) }) : T("directionBreakLeft", { duration: f.span(until - now), time: f.clock(until) });
      left.dataset.over = over ? "true" : "false";
      resume.classList.toggle(P + "__btn--due", over);
    });
    return c;
  }

  function breakBand(ui) {
    var P = ui.P, T = ui.T, v = ui.v, st = ui.st;
    var band = v.el("div", P + "__break-band");
    band.setAttribute("role", "status");
    band.hidden = true;
    var text = v.el("span", P + "__break-band-text");
    band.appendChild(text);
    var shown = null;
    band.appendChild(v.button(T("directionBreakNow"), P + "__btn--small " + P + "__btn--primary", function () { if (shown) ui.act.startBreak(shown, false); }));
    band.appendChild(v.button(T("directionBreakAfterUnit"), P + "__btn--small", function () { if (shown) ui.act.breakAfterUnit(shown); }));
    ui.ticking.push(function (now) {
      var b = st.openBreak(now);
      var show = !!b && now >= b.from && st.data.breakAfter !== b.index;
      shown = show ? b : null;
      band.hidden = !show;
      if (show) text.textContent = T("directionBreakDueSince", { time: b.at });
    });
    return band;
  }

  function create(ui) {
    return {
      now: function (u) { return now(ui, u); },
      next: function (list) { return next(ui, list); },
      today: function () { return today(ui); },
      breakPrompt: function (u, b) { return breakPrompt(ui, u, b); },
      onBreak: function () { return onBreak(ui); },
      breakBand: function () { return breakBand(ui); }
    };
  }

  window.skr.ext.register("didaktikon", function () {
    return { directionCards: Object.freeze({ create: create }) };
  });
})();
