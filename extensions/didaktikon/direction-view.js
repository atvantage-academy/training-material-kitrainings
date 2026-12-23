/* =============================================================================
   Regie: Bausteine der Darstellung – `skr.ext.didaktikon.directionView`
   -----------------------------------------------------------------------------
   Was alle Bildschirme der Regie brauchen. Liest den Zustand, ändert ihn nie. Nur für die Teile
   der Regie (direction.js).

     directionView.create(ui)   die Bausteine zur Ansicht `ui` (siehe direction.js):
       el(tag, klasse, text)          ein Element; ohne Text bleibt es leer
       button(text, klasse, klick)    eine Schaltfläche der Regie
       icon(name)                     ein Symbol als SVG
       tool(name, text, klick, kl.)   ein Knopf nur mit Symbol, der Text als Tooltip
       card(art)                      eine Karte; centered() stellt sie mittig ins Fenster
       kindBadge(einheit)             die Art einer Einheit
       unitLine(einheit, mitModul)    eine Einheit als Zeile einer Liste
       detailsOf(einheit)             der Verweis „Details im Modul“ der Einheit, sonst null
       materialsOf(einheit)           ihr Material und das ihres Moduls, ohne die Details
       showNotesCount()               die Zahl der Notizen am Knopf „Notizen“
       showPause()                    Pause oder Weiter am Knopf und an der Uhr der Einheit
       leave(weiter)                  die Karte „Jetzt“ zuklappen, dann weiter
   ============================================================================= */
(function () {
  "use strict";

  var dom = window.skr.ext.didaktikon.dom;
  var SVG = "http://www.w3.org/2000/svg";
  /* Die Symbole (Umrisse wie bei Lucide, ISC); Pause und Weiter sind gefüllt. */
  var ICONS = {
    pause: ["M6 4h4v16H6z", "M14 4h4v16h-4z"],
    save: ["M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z", "M17 21v-8H7v8", "M7 3v5h8"],
    schedule: ["M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20z", "M12 6v6l4 2"],
    overview: ["M8 6h13", "M8 12h13", "M8 18h13", "M3 6h.01", "M3 12h.01", "M3 18h.01"],
    notes: ["M12 20h9", "M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z"],
    endDay: ["M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"],
    endCourse: ["M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z", "M4 22v-7"],
    details: ["M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z", "M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"],
    close: ["M18 6 6 18", "M6 6l12 12"],
    more: ["M5 12h.01", "M12 12h.01", "M19 12h.01"],
    trash: ["M3 6h18", "M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6", "M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2", "M10 11v6", "M14 11v6"],
    play: ["M6 3l14 9-14 9z"],
    log: ["M9 2h6a1 1 0 0 1 1 1v2H8V3a1 1 0 0 1 1-1z", "M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2", "M8 11h8", "M8 15h8", "M8 19h5"],
    clock: ["M12 22a10 10 0 1 1 0-20 10 10 0 0 1 0 20z", "M12 6v6h4", "M5 3 2 6", "M22 6l-3-3"]
  };
  var FILLED = { pause: true, play: true };

  function el(ui, tag, cls, text) {
    return dom.element(tag, cls || undefined, text === null ? undefined : text);
  }
  function button(ui, label, cls, onClick) {
    var P = ui.P;
    var b = dom.button(P + "__btn" + (cls ? " " + cls : ""), label);
    b.addEventListener("click", onClick);
    return b;
  }
  function icon(ui, name) {
    var P = ui.P;
    var svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    svg.setAttribute("class", P + "__icon" + (FILLED[name] ? "" : " " + P + "__icon--line"));
    ICONS[name].forEach(function (d) {
      var path = document.createElementNS(SVG, "path");
      path.setAttribute("d", d);
      svg.appendChild(path);
    });
    return svg;
  }
  function tool(ui, name, label, onClick, cls) {
    var P = ui.P;
    var b = button(ui, "", P + "__tool" + (cls ? " " + cls : ""), onClick);
    b.appendChild(icon(ui, name));
    b.setAttribute("aria-label", label);
    b.setAttribute("title", label);
    return b;
  }
  function card(ui, cls) {
    var P = ui.P;
    return el(ui, "section", P + "__card" + (cls ? " " + P + "__card--" + cls : ""));
  }
  function centered(ui) {
    var P = ui.P;
    ui.app.classList.add(P + "__app--centered");
  }
  function kindBadge(ui, u) {
    var P = ui.P;
    var b = el(ui, "span", P + "__badge", u.kindLabel);
    b.dataset.kind = u.kind;
    return b;
  }
  function unitLine(ui, u, withEntry) {
    var P = ui.P, T = ui.T;
    var li = el(ui, "li", P + "__item");
    li.appendChild(kindBadge(ui, u));
    li.appendChild(el(ui, "span", P + "__item-title", u.titleText));
    if (withEntry && u.index > 0 && ui.plan.units[u.index - 1].entry !== u.entry) {
      li.appendChild(el(ui, "span", P + "__item-entry", ui.plan.entries[u.entry].title));
    }
    li.appendChild(el(ui, "span", P + "__item-minutes", T("directionMinutes", { minutes: u.minutes })));
    return li;
  }

  /* Der Verweis „Details im Modul“ unter den Verweisen der Einheit – er führt auf die
     Modulseite (mit Anker). */
  function detailsOf(ui, u) {
    var m = ui.plan.entries[u.entry];
    if (!u.links || !m.href) return null;
    var base = new URL(m.href, location.href).pathname;
    var found = null;
    u.links.querySelectorAll("a").forEach(function (a) {
      var url = new URL(a.getAttribute("href"), location.href);
      if (!found && url.pathname === base) found = a;
    });
    return found;
  }
  /* Das Material einer Einheit, dann das ihres Moduls – ohne „Details im Modul“, das als
     Symbol steht, und ohne Doppelte. */
  function materialsOf(ui, u) {
    var P = ui.P;
    var m = ui.plan.entries[u.entry];
    var details = detailsOf(ui, u);
    var seen = {};
    var list = el(ui, "ul", P + "__links");
    [u.links, m.material].forEach(function (ul) {
      if (!ul) return;
      ul.querySelectorAll("li").forEach(function (li) {
        var a = li.querySelector("a");
        if (!a) return;
        var key = new URL(a.getAttribute("href"), location.href).href;
        if ((details && a.getAttribute("href") === details.getAttribute("href")) || seen[key]) return;
        seen[key] = true;
        list.appendChild(li.cloneNode(true));
      });
    });
    return list;
  }

  function notesLabel(ui) {
    var T = ui.T;
    var n = ui.st.notesCount();
    return T("directionNotes") + (n ? " (" + n + ")" : "");
  }
  /* Beim Tippen nur die Aufschrift des Knopfs erneuert, nicht die ganze Ansicht: Sonst
     verschluckt der Neuaufbau den Klick auf „Erledigt“ daneben. */
  function showNotesCount(ui) {
    var P = ui.P;
    var b = ui.widgets.notes;
    if (!b) return;
    b.setAttribute("aria-label", notesLabel(ui));
    b.setAttribute("title", notesLabel(ui));
    var badge = b.querySelector("." + P + "__tool-count");
    var n = ui.st.notesCount();
    if (!n) { if (badge) badge.parentNode.removeChild(badge); return; }
    if (!badge) { badge = el(ui, "span", P + "__tool-count"); badge.setAttribute("aria-hidden", "true"); b.appendChild(badge); }
    badge.textContent = String(n);
  }
  /* Pause und Weiter bauen nichts neu: Knopf und Zeit ändern sich an Ort und Stelle. */
  function showPause(ui) {
    var P = ui.P, T = ui.T;
    var paused = !!ui.st.data.pauseStart, b = ui.widgets.pause, clock = ui.widgets.unitClock;
    if (b) {
      b.textContent = "";
      b.appendChild(icon(ui, paused ? "play" : "pause"));
      b.setAttribute("aria-label", paused ? T("directionResume") : T("directionPause"));
      b.setAttribute("title", paused ? T("directionResume") : T("directionPause"));
      b.setAttribute("aria-pressed", paused ? "true" : "false");
      b.classList.toggle(P + "__btn--active", paused);
    }
    if (clock) { if (paused) clock.dataset.paused = "true"; else delete clock.dataset.paused; }
  }

  /* Weiter zur nächsten Einheit: Die Karte klappt erst zu, dann geht es weiter; die neue Karte
     klappt von oben auf (`data-enter="advance"`). Ohne Bewegung (prefers-reduced-motion) sofort. */
  function leave(ui, go) {
    var P = ui.P;
    var c = ui.app.querySelector("." + P + "__card--now");
    var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!c || still) return go();
    if (ui.local.leaving) return;
    ui.local.leaving = true;
    c.style.setProperty("--h", c.offsetHeight + "px");
    c.classList.add(P + "__card--leaving");
    setTimeout(function () { ui.local.leaving = false; go(); }, 260);
  }

  function create(ui) {
    return {
      el: function (tag, cls, text) { return el(ui, tag, cls, text); },
      button: function (label, cls, onClick) { return button(ui, label, cls, onClick); },
      icon: function (name) { return icon(ui, name); },
      tool: function (name, label, onClick, cls) { return tool(ui, name, label, onClick, cls); },
      card: function (cls) { return card(ui, cls); },
      centered: function () { return centered(ui); },
      kindBadge: function (u) { return kindBadge(ui, u); },
      unitLine: function (u, withEntry) { return unitLine(ui, u, withEntry); },
      detailsOf: function (u) { return detailsOf(ui, u); },
      materialsOf: function (u) { return materialsOf(ui, u); },
      notesLabel: function () { return notesLabel(ui); },
      showNotesCount: function () { return showNotesCount(ui); },
      showPause: function () { return showPause(ui); },
      leave: function (go) { return leave(ui, go); }
    };
  }

  window.skr.ext.register("didaktikon", function () {
    return { directionView: Object.freeze({ create: create }) };
  });
})();
