/* =============================================================================
   Skriptorium – Reiter (`skr-tabs`)
   -----------------------------------------------------------------------------
   Das Skript des Bausteins `tabs` der eingebauten Extension (`scripts` in
   skriptorium.extension.yml): Es lädt nur auf Seiten, die den Baustein tragen, nach dem
   Seitenskript (core.js bis client.js). Dessen Helfer und die Stelle im Ablauf gibt `skr._core`.
   Drei Teile in dieser Reihenfolge: tabs-bar.js (Reiter, Pfeiltasten), tabs-overflow.js (zu
   schmale Leiste) und diese Datei mit Vorwahl nach dem System, Gruppen, Einrichtung und
   tiefen Verweisen.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;   /* ohne das Seitenskript bleibt das Markup, wie es ist */

  /* Was die Teile davor ablegen (tabs-bar.js, tabs-overflow.js). */
  var barPart = core.shared("tabs-bar"), overflowPart = core.shared("tabs-overflow");
  if (!barPart || !overflowPart) return;
  var createButtons = barPart.createButtons, followKeys = barPart.followKeys;
  var createArrows = overflowPart.createArrows, createMore = overflowPart.createMore;
  var foldIntoMenu = overflowPart.foldIntoMenu, rollTabs = overflowPart.rollTabs;

  /* ==========================================================================
     TABS – aus dem Akkordeon einen Reiterstreifen machen
     --------------------------------------------------------------------------
     DIE SEITE FUNKTIONIERT OHNE DIESE FUNKTION. Grundlage ist
     `<details name="…">`; der Browser schaltet damit von sich aus exklusiv, und
     jeder Inhalt ist erreichbar. Was hier passiert, ist reine Zugabe: die
     `<summary>` wandern in eine Leiste, die Panels verlieren ihre Rahmen.

     Erst WENN die Leiste steht, wird `--enhanced` gesetzt. Bricht etwas vorher
     ab, bleibt das Akkordeon sichtbar statt einer halben Oberfläche.
     ========================================================================== */
  /* Die gemerkte Wahl einer Gruppe von Reitern – je Site (ihre Wurzel), wie die Rolle. */
  function tabsKey(group) {
    var root = "/";
    try { root = new URL(window.skr._root()).pathname; } catch (e) { /* Wurzel unbekannt */ }
    return "skr-tabs:" + root + ":" + group;
  }

  /* GRUPPEN (`data-skr-tabs-group="«name»"`): Reiter derselben Gruppe stehen für
     dieselbe Wahl – etwa „CLI“, „npx“, „Docker“ über jedem Befehl einer Doku. Wählt
     jemand einen, folgen alle Reiterstreifen der Gruppe auf der Seite, und der Browser
     merkt sich die Wahl je Site für die nächste Seite. Zugeordnet wird über die
     Beschriftung des Reiters; ein Streifen ohne passenden Reiter bleibt, wie er ist. */
  function joinGroup(box, panels) {
    var group = box.getAttribute("data-skr-tabs-group");
    function label(panel) {
      var s = panel.querySelector(":scope > summary");
      return s ? s.textContent.replace(/\s+/g, " ").trim() : "";
    }
    function announceGroup(panel) {
      if (!group) return;
      var choice = label(panel);
      window.skr.storage.set(tabsKey(group), choice);
      document.dispatchEvent(new CustomEvent("skr-tabs-group", { detail: { group: group, tab: choice, source: box } }));
    }
    function followGroup(choice) {
      var matches = panels.filter(function (p) { return label(p) === choice; })[0];
      if (matches && !matches.open) { matches.open = true; }
      return !!matches;
    }
    if (group) {
      core.whileConnected(document, "skr-tabs-group", box, function (e) {
        if (e.detail.group !== group || e.detail.source === box) return;
        if (followGroup(e.detail.tab)) { skr.state.update(); }
      });
      var remembered = window.skr.storage.get(tabsKey(group));
      if (remembered) { followGroup(remembered); }
    }
    return announceGroup;
  }

  /* DAS BETRIEBSSYSTEM DES BROWSERS (`windows`, `macos`, `linux`) – oder keines, wenn es keins
     davon ist. Telefone und Tablets zählen nicht: Android meldet Linux, ein iPad meldet sich als
     Mac, aber eine Anleitung für den Rechner passt dort nicht. Einmal je Seite ermittelt. */
  var detected;
  function platform() {
    if (detected !== undefined) return detected;
    var nav = window.navigator || {}, agent = nav.userAgent || "";
    var hint = (nav.userAgentData && nav.userAgentData.platform) || agent;
    detected = null;
    if (/android|iphone|ipad|ipod/i.test(agent + " " + hint)) { return detected; }
    if (/windows/i.test(hint)) { detected = "windows"; }
    else if (/mac/i.test(hint)) { detected = nav.maxTouchPoints > 1 ? null : "macos"; }
    else if (/linux/i.test(hint)) { detected = "linux"; }
    return detected;
  }

  /* VORWAHL NACH DEM SYSTEM (`data-skr-tabs-platform="windows|macos|linux"` am Panel): Beim
     Einrichten öffnet der Reiter, der das System des Browsers nennt; ohne Treffer bleibt der mit
     `open`. Läuft VOR der Gruppe: Eine gemerkte Wahl geht dem erkannten System vor, die Adresse
     (`skr.state`, danach angewandt) beiden. Gemerkt wird hier nichts. */
  function preselectPlatform(panels) {
    var own = panels.filter(function (p) { return p.hasAttribute("data-skr-tabs-platform"); });
    var system = own.length ? platform() : null;
    if (!system) return;
    var match = own.filter(function (p) {
      return p.getAttribute("data-skr-tabs-platform").trim().toLowerCase() === system;
    })[0];
    if (match && !match.open) { match.open = true; }
  }

  function setUpTabs(box, index) {
    if (core.inPresentation(box)) { return; }
    var panels = Array.prototype.slice.call(
      box.querySelectorAll(":scope > details.skr-tabs__panel")
    );
    if (panels.length < 2) return;   /* ein einzelner Reiter ist keiner */

    /* Senkrecht oder waagerecht? Entscheidet allein die Klasse im Markup.
       Das Skript muss es wissen, weil Hilfstechnik und Pfeiltasten sich
       danach richten - die Anordnung selbst macht das Stylesheet. */
    var sideways = box.classList.contains("skr-tabs--side");

    var bar = document.createElement("div");
    bar.className = "skr-tabs__bar";
    bar.setAttribute("role", "tablist");
    bar.setAttribute("aria-orientation", sideways ? "vertical" : "horizontal");

    preselectPlatform(panels);
    var announceGroup = joinGroup(box, panels);
    /* DIE ADRESSE FUEHRT DEN ZUSTAND MIT, damit sie sich als Lesezeichen eignet -
       aber nicht dieser Baustein allein: Geschrieben wird EINMAL für die ganze
       Seite (`skr.state`, state.js). Solange der Reiterstreifen `#«panel-id»` selbst
       setzte, löschte jeder Klick den Zustand aller anderen Bausteine.
       Die Tastatur ruft dieselbe Funktion: Ein per Pfeiltaste gewählter Reiter
       ist genauso gewählt wie ein angeklickter. */
    function chosen(panel) {
      skr.state.update();
      announceGroup(panel);
    }
    var buttons = createButtons(panels, index, bar, chosen);
    if (buttons.indexOf(null) !== -1) return;  /* ein Panel ohne summary: Finger weg */

    var measure = function () {}, reveal = function () {};
    /* Den ausgewählten Reiter markieren. `toggle` feuert auch, wenn der
       Browser wegen `name` ein anderes Panel SCHLIESST - eine Funktion für
       beide Richtungen. */
    function follow() {
      panels.forEach(function (panel, i) {
        var open = panel.open;
        buttons[i].setAttribute("aria-selected", open ? "true" : "false");
        buttons[i].tabIndex = open ? 0 : -1;
      });
      reveal();
    }
    panels.forEach(function (panel) {
      panel.addEventListener("toggle", follow);
    });
    followKeys(bar, panels, buttons, sideways, chosen);

    /* DER RAHMEN UM LEISTE UND KNOEPFE. Er trägt die trennende Linie, damit
       sie über die ganze Breite läuft - die Leiste allein hörte vor den
       Knöpfen auf. Pfeile und Burger stehen NEBEN der `tablist`, nicht darin:
       Ein Knopf zwischen den Reitern verletzt `aria-required-children`. */
    var frame = document.createElement("div");
    frame.className = "skr-tabs__nav";
    frame.appendChild(bar);

    /* ZU SCHMAL: ROLLEN ODER MENUE. Nur waagerecht - eine seitliche Leiste
       steht ohnehin untereinander und hat das Platzproblem nicht.
       Standard ist Rollen: Alle Reiter bleiben in einer Zeile sichtbar, denn
       welche es gibt und wie viele, ist genau der Überblick, den ein
       Reiterstreifen geben soll. Wer lieber nur den gewählten sieht und den
       Rest hinter einem Burger, setzt `skr-tabs--menu`. */
    var more = null;
    var scrolls = null;
    if (!sideways && !box.classList.contains("skr-tabs--menu")) {
      scrolls = createArrows(bar, index);
      frame.insertBefore(scrolls.back, bar);
      frame.appendChild(scrolls.forward);
    } else if (!sideways) {
      more = createMore(bar, index);
      frame.appendChild(more);
    }

    box.insertBefore(frame, box.firstChild);
    box.classList.add("skr-tabs--enhanced");

    if (more) { measure = foldIntoMenu(box, bar, more, panels, buttons); }
    if (scrolls) { reveal = rollTabs(box, bar, frame, scrolls, panels, buttons); }

    /* Keines offen? Dann das erste - sonst stünde die Leiste über einer
       leeren Fläche. Im Akkordeon wäre das in Ordnung, als Reiterstreifen
       sieht es kaputt aus. */
    if (!panels.some(function (p) { return p.open; })) { panels[0].open = true; }
    follow();
    /* Erst jetzt messen: Vorher steht nicht fest, welcher Reiter gewählt ist,
       und im kompakten Zustand bestimmt genau der die Breite der Leiste. */
    measure();
    reveal();

    /* ANMELDEN, ERST JETZT: Was hier offen steht, ist der Ausgangszustand des
       Dokuments - und der entscheidet, ob überhaupt etwas in die Adresse muss.
       EXKLUSIV, weil genau ein Reiter offen ist: "nicht genannt" heißt deshalb
       "unverändert" und nicht "zu" - sonst stünde die Leiste über nichts. */
    panels.forEach(function (panel) {
      skr.state.openable({
        id: panel.id,
        el: panel,
        exclusive: true,
        isOpen: function () { return panel.open; },
        set: function (opened) { if (opened) { panel.open = true; } }
      });
    });
  }

  /* TIEFE VERWEISE: `#…` auf ein Panel oder auf etwas DARIN muss den
     zugehörigen Reiter öffnen - sonst springt der Browser an eine Stelle,
     die gerade zu ist, und die Seite rührt sich nicht. */
  function fromHashValue() {
    var id = skr.state.anchor();
    if (!id) return;
    var target = document.getElementById(id);
    if (!target) return;
    var panel = target.closest(".skr-tabs__panel");
    if (!panel) return;
    panel.open = true;
    target.scrollIntoView();
  }

  function initTabs(root) {
    core.each(".skr-tabs", root, "tabs", setUpTabs);
    /* Tiefe Verweise einmal je Seite, beim Laden – nicht nach einem Austausch. */
    if (root) return;
    window.addEventListener("hashchange", fromHashValue);
    fromHashValue();
  }

  core.setUp({ order: 10, fn: initTabs });
})();
