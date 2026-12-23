/* =============================================================================
   Simulation: die Darstellung – `skr.ext.didaktikon.simulationView`
   -----------------------------------------------------------------------------
   Zeigt, was der Zustand sagt: Bühne, Erklärspalte, Zähler, Knöpfe, Reiter, Übersicht, Tempo
   und die Einblendung im Capture-Modus. Liest den Zustand, ändert ihn nie. `el` sind die
   Bedienelemente, die simulation.js beim Start sammelt. Nur für simulation.js.

   BESCHRIFTUNGEN, DIE ERST IM BROWSER ENTSTEHEN: Die Steuerleiste beschriftet die Vorlage beim
   Bauen (templates/simulation.html). Diese Texte nicht: Sie wechseln zur Laufzeit
   (Abspielen/Pause), tragen Zahlen (Zähler, Tempo) oder gehören zu Elementen, die erst hier
   entstehen (die Reiter der Szenarien). Sie kommen aus texts/ der Erweiterung über `ctx.text` –
   in der Sprache der Seite, Zahlen in ihrem Zahlformat („0,5×“ auf Deutsch, „0.5×“ auf
   Englisch).
   ============================================================================= */
(function () {
  "use strict";

  var ctx = null;
  var SPEED = "[data-skr-didaktikon-simulation-speed-value]";
  var hintTimer = null;

  function T(key, values) { return ctx ? ctx.text(key, values) : "didaktikon." + key; }

  function span(klasse, text) {
    var s = document.createElement("span");
    s.className = klasse;
    if (text !== undefined) s.textContent = String(text);
    return s;
  }

  function mark(node, name, on) {
    if (on) node.setAttribute(name, "");
    else node.removeAttribute(name);
  }

  function q(name) { return document.querySelector("[data-skr-didaktikon-simulation-" + name + "]"); }

  /* Die Bedienelemente der Vorlage (templates/simulation.html) und des Einschubs stage.controls
     (slots/simulation/stage.controls.mjs), einmal beim Start gesammelt. */
  function elements(root) {
    return {
      root: root,
      stage: q("stage"),
      note: q("note"),
      noteTitle: q("note-title"),
      counter: q("counter"),
      splitter: q("splitter"),
      // Die Steuerleiste legt die Bühne um den Einschub stage.controls (stage-controls.html).
      controls: document.querySelector(".skr-stage__controls"),
      reset: q("reset"),
      prev: q("prev"),
      next: q("next"),
      play: q("play"),
      playIcon: q("play-icon"),
      playText: q("play-text"),
      playGroup: document.querySelector(".skr-didaktikon-simulation__play-group"),
      speed: q("speed-toggle"),
      tempoLabel: q("speed-label"),
      tempoMenu: q("speed-menu"),
      tabs: q("tabs"),
      intro: q("intro"),
      caption: q("caption"),
      captionTitle: q("caption-title"),
      captionText: q("caption-text"),
      captureHint: q("capture-hint")
    };
  }

  /* Bei mehreren Szenarien liefert die Seite je Szenario ein Bühnenbild in einem Container mit
     `data-skr-didaktikon-simulation-scene="«id»"`; sichtbar ist immer genau eines. */
  function collectScenes(el, model) {
    if (!el.stage) return;
    Array.prototype.forEach.call(el.stage.querySelectorAll("[data-skr-didaktikon-simulation-scene]"), function (n) {
      var id = n.getAttribute("data-skr-didaktikon-simulation-scene");
      model.scenarios.forEach(function (sz) { if (sz.id === id) sz.scene = n; });
    });
  }

  function scenarioName(sz, i) { return sz.title || T("simScenarioTitle", { number: i + 1 }); }

  /* DER FORTSCHRITT IST DER DER BÜHNE: `skr.stage.progress()` setzt den Balken unter der
     Steuerleiste. Den Zähler schreibt die Simulation selbst (`simStepCounter`), er trägt darum
     kein `data-skr-stage-counter`. Ohne Client-API (`client_api: off`) gibt es `skr.stage`
     nicht; dann setzt sie die Breite am stabilen `data-skr-stage-progress` selbst. */
  function progress(current, total) {
    var stage = window.skr && window.skr.stage;
    if (stage && typeof stage.progress === "function") {
      stage.progress(current, total);
      return;
    }
    Array.prototype.forEach.call(document.querySelectorAll("[data-skr-stage-progress]"), function (fill) {
      fill.style.width = (current / total) * 100 + "%";
      var bar = fill.closest(".skr-stage__progress");
      if (bar) bar.hidden = false;
    });
  }

  /* Genau EIN Bühnenbild ist sichtbar – und auf der Übersicht keines. Ohne das lägen bei vier
     Szenarien alle vier Kulissen übereinander. */
  function switchView(el, model) {
    model.scenarios.forEach(function (sz, i) {
      if (sz.scene) sz.scene.hidden = model.overview || i !== model.scIndex;
    });
    if (el.stage) el.stage.hidden = model.overview && model.several();
    if (el.intro) el.intro.hidden = !model.overview;
  }

  /* Auf der Übersicht gibt es keinen Schritt – also auch nichts zu erklären und nichts
     abzuspielen. Zähler, Fortschritt und Erklärspalte treten ab. */
  function overview(el, model) {
    switchView(el, model);
    tabs(el, model);
    if (el.root) el.root.setAttribute("data-skr-didaktikon-simulation-overview", "");
    if (el.counter) el.counter.textContent = T("simScenarioCount", { count: model.scenarios.length });
    progress(0, 1);
    if (el.prev) el.prev.disabled = true;
    if (el.next) el.next.disabled = false;
    if (el.reset) el.reset.disabled = true;
  }

  /* Auch ohne eigene `render`-Funktion nutzbar: Schrittnummer und Kennung stehen als
     data-Attribute auf der Bühne, sodass eine Simulation allein mit CSS-Regeln
     (`[data-skr-didaktikon-simulation-step="3"] .paket { … }`) auskommen kann. */
  function stage(el, model, richtung) {
    if (el.root) el.root.removeAttribute("data-skr-didaktikon-simulation-overview");
    switchView(el, model);
    if (!el.stage) return;
    var id = model.scenario().id;
    var stepId = model.step().id || "";
    el.stage.setAttribute("data-skr-didaktikon-simulation-step", String(model.index + 1));
    if (id) el.stage.setAttribute("data-skr-didaktikon-simulation-scenario", id);
    else el.stage.removeAttribute("data-skr-didaktikon-simulation-scenario");
    el.stage.setAttribute("data-skr-didaktikon-simulation-direction", richtung > 0 ? "forward" : richtung < 0 ? "back" : "start");
    if (stepId) el.stage.setAttribute("data-skr-didaktikon-simulation-step-id", stepId);
    else el.stage.removeAttribute("data-skr-didaktikon-simulation-step-id");
  }

  function note(el, title, text) {
    if (el.noteTitle) {
      el.noteTitle.textContent = title || "";
      el.noteTitle.hidden = !title;
    }
    if (el.note) el.note.innerHTML = text || "";
  }

  /* Zähler in der Steuerleiste, Fortschritt, Knöpfe. Bei mehreren Szenarien zeigt der Reiter,
     in welchem man ist; der Zähler bleibt kurz wie die Foliennummer. */
  function position(el, model, playing) {
    var count = model.steps().length;
    if (el.counter) el.counter.textContent = count ? T("simStepCounter", { current: model.index + 1, total: count }) : "";
    if (count) progress(model.index + 1, count);
    else progress(0, 1);
    if (el.prev) el.prev.disabled = model.index === 0;
    if (el.next) el.next.disabled = model.index >= count - 1;
    if (el.reset) el.reset.disabled = model.index === 0 && !playing;
  }

  function tabButton(sz, i, choose) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "skr-didaktikon-simulation__tab";
    var name = scenarioName(sz, i);
    b.appendChild(span("skr-didaktikon-simulation__tab-num", i + 1));
    b.appendChild(span("skr-didaktikon-simulation__tab-title", name));
    if (i < 9) b.title = T("simScenarioKey", { title: name, number: i + 1 });
    b.addEventListener("click", function () { choose(i); });
    return b;
  }

  /* Bei mehreren Szenarien bekommt die Seite eine Reiterleiste: vorn die Übersicht, dann je
     Szenario ein Reiter. */
  function buildTabs(el, model, onOverview, onScenario) {
    if (!el.tabs || !model.several()) return;
    el.tabs.removeAttribute("hidden");
    el.tabs.textContent = "";
    var first = document.createElement("button");
    first.type = "button";
    first.className = "skr-didaktikon-simulation__tab skr-didaktikon-simulation__tab--overview";
    first.textContent = T("simOverview");
    first.title = T("simAllScenarios");
    first.addEventListener("click", function () { onOverview(); });
    el.tabs.appendChild(first);
    el.tabOverview = first;
    model.scenarios.forEach(function (sz, i) {
      sz.tab = el.tabs.appendChild(tabButton(sz, i, onScenario));
    });
  }

  function tabs(el, model) {
    if (!model.several() || !el.tabs) return;
    if (el.tabOverview) {
      el.tabOverview.classList.toggle("is-active", model.overview);
      el.tabOverview.setAttribute("aria-current", model.overview ? "true" : "false");
    }
    model.scenarios.forEach(function (sz, i) {
      if (!sz.tab) return;
      var on = !model.overview && i === model.scIndex;
      sz.tab.classList.toggle("is-active", on);
      sz.tab.setAttribute("aria-current", on ? "true" : "false");
    });
  }

  function introHead(el, lead) {
    var title = el.root ? el.root.getAttribute("data-skr-didaktikon-simulation-title") : "";
    var head = document.createElement("div");
    head.className = "skr-didaktikon-simulation__intro-head";
    if (title) {
      var h = document.createElement("h1");
      h.className = "skr-didaktikon-simulation__intro-title";
      h.textContent = title;
      head.appendChild(h);
    }
    if (lead) {
      var p = document.createElement("p");
      p.className = "skr-didaktikon-simulation__intro-lead";
      p.textContent = lead;
      head.appendChild(p);
    }
    return head;
  }

  function introCard(sz, i, choose) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "skr-didaktikon-simulation__intro-card";
    var text = span("skr-didaktikon-simulation__intro-text");
    text.appendChild(span("skr-didaktikon-simulation__intro-name", scenarioName(sz, i)));
    var desc = sz.description !== undefined ? sz.description : "";
    if (desc) text.appendChild(span("skr-didaktikon-simulation__intro-more")).innerHTML = desc;
    var count = (sz.steps || []).length;
    b.appendChild(span("skr-didaktikon-simulation__intro-num", i + 1));
    b.appendChild(text);
    b.appendChild(span("skr-didaktikon-simulation__intro-meta", T(count === 1 ? "simStepCountOne" : "simStepCount", { count: count })));
    b.addEventListener("click", function () { choose(i); });
    return b;
  }

  /* Die Übersicht erklärt, was einen in den Szenarien erwartet – sie ist das Inhaltsverzeichnis
     der Simulation, nicht bloß ein leerer Startbildschirm. */
  function buildIntro(el, model, lead, onScenario) {
    if (!el.intro || !model.several()) return;
    var head = introHead(el, lead);
    el.intro.textContent = "";
    if (head.childNodes.length) el.intro.appendChild(head);
    var list = document.createElement("ol");
    list.className = "skr-didaktikon-simulation__intro-list";
    model.scenarios.forEach(function (sz, i) {
      var li = document.createElement("li");
      li.appendChild(introCard(sz, i, onScenario));
      list.appendChild(li);
    });
    el.intro.appendChild(list);
  }

  function playButton(el, playing, index) {
    if (el.playIcon) el.playIcon.textContent = playing ? "⏸" : "▶";
    if (el.playText) el.playText.textContent = T(playing ? "simPauseAria" : "simPlayAria");
    if (el.play) {
      el.play.setAttribute("aria-label", T(playing ? "simPauseAria" : "simPlayAria"));
      el.play.setAttribute("title", T(playing ? "simPause" : "simPlay"));
      el.play.classList.toggle("is-playing", playing);
    }
    if (el.reset) el.reset.disabled = index === 0 && !playing;
  }

  // Im Zahlformat der Seite: Im Deutschen trennt das Komma die Nachkommastelle („0,5×“),
  // im Englischen der Punkt („0.5×“) – `ctx.text` formatiert die Zahl.
  function label(value) { return T("speedValue", { speed: value }); }

  function speedNumbers() {
    Array.prototype.forEach.call(document.querySelectorAll(SPEED), function (b) {
      var zahl = b.querySelector("[data-skr-didaktikon-simulation-speed-number]");
      if (zahl) zahl.textContent = label(Number(b.getAttribute("data-skr-didaktikon-simulation-speed-value")));
    });
  }

  function speed(el, value) {
    if (el.tempoLabel) el.tempoLabel.textContent = label(value);
    if (!el.tempoMenu) return;
    Array.prototype.forEach.call(el.tempoMenu.querySelectorAll(SPEED), function (b) {
      var on = Number(b.getAttribute("data-skr-didaktikon-simulation-speed-value")) === value;
      b.setAttribute("aria-checked", on ? "true" : "false");
      b.classList.toggle("is-active", on);
    });
  }

  /* --- Tempo-Menü ------------------------------------------------------------
     Klappt nach OBEN auf: Die Steuerleiste sitzt am unteren Rand, nach unten wäre kein Platz.
     Wann es schließt, regelt simulation-controls.js. */
  function menuOpen(el) {
    return !!(el.tempoMenu && !el.tempoMenu.hasAttribute("hidden"));
  }

  function showMenu(el, on) {
    if (!el.tempoMenu || !el.speed) return;
    mark(el.tempoMenu, "hidden", !on);
    el.speed.setAttribute("aria-expanded", on ? "true" : "false");
    if (!on) return;
    var active = el.tempoMenu.querySelector("[aria-checked='true']") || el.tempoMenu.querySelector(SPEED);
    if (active) active.focus();
  }

  function closeMenu(el, back) {
    if (!menuOpen(el)) return;
    showMenu(el, false);
    if (back && el.speed) el.speed.focus();
  }

  /* --- Capture-Modus und Einblendung ----------------------------------------- */
  function capture(el, on, hint) {
    mark(el.root, "data-skr-didaktikon-simulation-capture", on);
    if (!el.captureHint) return;
    clearTimeout(hintTimer);
    if (!(on && hint)) { el.captureHint.setAttribute("hidden", ""); return; }
    el.captureHint.removeAttribute("hidden");
    // Animation neu starten, falls der Modus mehrfach umgeschaltet wird.
    el.captureHint.style.animation = "none";
    void el.captureHint.offsetWidth;
    el.captureHint.style.animation = "";
    hintTimer = setTimeout(function () { el.captureHint.setAttribute("hidden", ""); }, 2600);
  }

  function caption(el, on, title, text) {
    if (!el.caption) return;
    mark(el.caption, "hidden", !on);
    if (el.root) mark(el.root, "data-skr-didaktikon-simulation-captioned", on);
    if (on) {
      if (el.captionTitle) el.captionTitle.textContent = title || "";
      if (el.captionText) el.captionText.innerHTML = text || "";
    }
    captionSlot(el, on);
  }

  /* Die Einblendung liegt ÜBER der Bühne – ohne freigehaltenen Platz verdeckt sie genau das,
     worüber sie spricht. Ihre Höhe hängt am Text, ist also nicht vorherzusehen: Sie wird
     gemessen und als Polster an die Bühne gegeben. */
  function captionSlot(el, on) {
    if (!el.root) return;
    var height = on && el.caption ? el.caption.offsetHeight : 0;
    el.root.style.setProperty("--skr-didaktikon-simulation-caption-h", height + "px");
  }

  window.skr.ext.register("didaktikon", function (c) {
    ctx = c;
    return {
      simulationView: Object.freeze({
        elements: elements, collectScenes: collectScenes,
        overview: overview, stage: stage, note: note, position: position,
        buildTabs: buildTabs, tabs: tabs, buildIntro: buildIntro,
        playButton: playButton, speed: speed, speedNumbers: speedNumbers,
        menuOpen: menuOpen, showMenu: showMenu, closeMenu: closeMenu,
        capture: capture, caption: caption, captionSlot: captionSlot
      })
    };
  });
})();
