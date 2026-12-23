/* =============================================================================
   Skriptorium – Akkordeon (`skr-accordion`)
   -----------------------------------------------------------------------------
   Das Skript des Bausteins `accordion` der eingebauten Extension (`scripts` in
   skriptorium.extension.yml): Es lädt nur auf Seiten, die den Baustein tragen, nach dem
   Seitenskript (core.js bis client.js). Dessen Helfer und die Stelle im Ablauf gibt `skr._core`.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;   /* ohne das Seitenskript bleibt das Markup, wie es ist */

  /* ==========================================================================
     AKKORDEON – aus Überschriften werden Klappbereiche
     --------------------------------------------------------------------------
     DIE SEITE FUNKTIONIERT OHNE DIESE FUNKTION. Der Autor schreibt gewöhnliche
     Überschriften in einen Kasten; ohne Skript steht da ein gewöhnliches
     Dokument, und zwar vollständig. Alles Zuklappen hängt an der Klasse
     `--enhanced`, die erst gesetzt wird, wenn der Umbau steht.

     WARUM UEBERSCHRIFTEN UND NICHT `<details>` wie bei Reitern und Fold: Eine
     Überschrift ist die Gliederung des Dokuments - sie trägt die Ebene, den
     Anker und die Vorlesereihenfolge. Wer dieselbe Liste als `<details>`
     schreibt, verliert beides und muss jede Zeile in Markup einpacken. Hier
     bleibt die Quelle Markdown, und die Bedienung kommt dazu.

     WARUM EIN GITTER UND KEIN `<details>` FUER DIE BEWEGUNG: Es klappt hier
     genauso zu, wie das Burger-Menü zuklappt - `0fr` -> `1fr` rechnet mit der
     wirklichen Höhe. Ein `<details>` kann man zwar aufgehen lassen, aber nicht
     zugehen: Der Browser nimmt den Inhalt beim Schließen sofort aus dem Fluss.
     Der Preis steht in der Doku unter „Grenzen": Strg+F findet nicht, was
     zugeklappt ist. Bei Reitern ist das anders, und deshalb stehen beide
     Bausteine nebeneinander.
     ========================================================================== */
  /* Die Bereiche des Kastens: je Überschrift `{ head, content }`, sonst leer. */
  function sectionsOf(box) {
    var children = Array.prototype.slice.call(box.children);

    /* DIE FLACHSTE UEBERSCHRIFT UNTER DEN DIREKTEN KINDERN macht die Bereiche.
       Damit entscheidet der Autor die Ebene, indem er sie schreibt (`###` in
       einem `##`-Kapitel), und ein verschachteltes Akkordeon in einem Bereich
       zählt nicht mit - es ist kein direktes Kind mehr. */
    var level = 0;
    children.forEach(function (el) {
      var matches = /^H([1-6])$/.exec(el.tagName);
      if (!matches) return;
      var n = Number(matches[1]);
      if (!level || n < level) { level = n; }
    });
    if (!level) return [];
    var mark = "H" + level;

    /* Was VOR der ersten Überschrift steht, bleibt stehen: eine Einleitung
       gehört in keinen Bereich - sie sagt ja gerade, wozu die Liste da ist. */
    var sections = [];
    var open = null;
    children.forEach(function (el) {
      if (el.tagName === mark) {
        open = { head: el, content: [] };
        sections.push(open);
      } else if (open) {
        open.content.push(el);
      }
    });
    return sections;
  }

  /* Den Bereich `a` umbauen: Anker, Region mit Körper, Knopf in der Überschrift. */
  function buildSection(a, i, index) {
    var head = a.head;

    /* EINE LESBARE ID JE ABSCHNITT - sie ist der Anker, unter dem sich ein
       einzelner Bereich verlinken lässt. Eine vorhandene bleibt
       unangetastet: Sie steht womöglich schon in einem Verweis. Kramdown
       vergibt sie ohnehin aus der Überschrift; der Zweig darunter greift
       nur, wenn eine Seite die automatischen IDs abgeschaltet hat. */
    if (!head.id) {
      var wish = (head.textContent || "").toLowerCase()
        .replace(/ä/g, "ae").replace(/ö/g, "oe")
        .replace(/ü/g, "ue").replace(/ß/g, "ss")
        .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
      head.id = (wish && !document.getElementById(wish))
        ? wish : ("skr-accordion-" + index + "-" + i);
    }

    /* ZWEI ELEMENTE, WEIL EINES NICHT REICHT: Der Bereich trägt die
       Gitterzeile (und damit die Bewegung), der Körper darin `overflow`
       und den Innenabstand. Stünde beides auf einem Element, schnitte der
       Innenabstand die Zeile nie auf null - genau der Fehler, der im Burger
       zwölf Pixel stehen ließ. */
    var area = document.createElement("div");
    area.className = "skr-accordion__region";
    area.id = head.id + "-region";
    area.setAttribute("role", "region");
    /* DEN NAMEN GIBT DER KNOPF, nicht die Überschrift: Neben ihm steht womöglich der Anker
       der Überschrift (`skr-heading-anchor`), dessen Name sonst in den der Region fiele. */
    area.setAttribute("aria-labelledby", head.id + "-toggle");

    var body = document.createElement("div");
    body.className = "skr-accordion__body";
    a.content.forEach(function (el) { body.appendChild(el); });
    area.appendChild(body);
    head.insertAdjacentElement("afterend", area);

    /* DIE UEBERSCHRIFT BLEIBT EINE UEBERSCHRIFT, der Knopf steht DARIN.
       So steht es in den ARIA Authoring Practices, und es ist der einzige
       Weg, der die Gliederung nicht opfert: Wer die Überschrift durch einen
       Knopf ersetzt, nimmt einer Vorlesehilfe die Sprungmarken der Seite. */
    var button = document.createElement("button");
    button.type = "button";
    button.className = "skr-accordion__toggle";
    button.id = head.id + "-toggle";
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", area.id);
    /* Der Anker der Überschrift (`skr-heading-anchor`, Schalter headings.anchors) bleibt
       neben dem Knopf: Ein Verweis im Knopf wäre ein verschachteltes Bedienelement. Der Span
       mit dem Namen der Überschrift (`skr-label-«id»`, ihr aria-labelledby) wandert mit dem
       Text in den Knopf – die Überschrift heißt weiter wie ihr Text. */
    var anchor = head.querySelector(":scope > .skr-heading-anchor");
    while (head.firstChild) {
      if (head.firstChild === anchor) { head.removeChild(anchor); continue; }
      button.appendChild(head.firstChild);
    }
    head.appendChild(button);
    if (anchor) { head.appendChild(anchor); }

    a.area = area;
    a.button = button;
  }

    /* Sichtbar halten, was gerade gewählt wurde. Der zweite Blick nach der
       Bewegung ist kein Aberglaube: Während der 220 ms schrumpft der
       Nachbar, der vorher offen war - was jetzt im Bild steht, liegt danach
       womöglich darüber. `nearest` rührt sich nicht, wenn nichts nötig
       ist, also kostet der zweite Aufruf im Regelfall gar nichts. */
    function keepVisible(el) {
      el.scrollIntoView({ block: "nearest" });
      window.setTimeout(function () { el.scrollIntoView({ block: "nearest" }); }, 260);
    }

  function followKeys(box, sections, choose) {
    /* PFEILTASTEN AUF DEN KOEPFEN. Ohne sie ist ein Akkordeon zwar bedienbar
       (jeder Kopf ist ein Knopf in der Tabulatorreihenfolge), aber man muss
       sich durch den Inhalt des offenen Bereichs tabben, um zum nächsten
       Kopf zu kommen. Links/rechts UND hoch/runter, weil beides erwartet
       wird: die Reihe der Köpfe liest sich waagerecht, die Seite läuft
       senkrecht. */
    box.addEventListener("keydown", function (event) {
      var i = -1;
      sections.forEach(function (a, j) {
        if (a.button === document.activeElement) { i = j; }
      });
      if (i === -1) { return; }
      var target = null;
      if (event.key === "ArrowRight" || event.key === "ArrowDown") {
        target = (i + 1) % sections.length;
      } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
        target = (i - 1 + sections.length) % sections.length;
      } else if (event.key === "Home") { target = 0; }
      else if (event.key === "End") { target = sections.length - 1; }
      if (target === null) { return; }
      event.preventDefault();
      sections[target].button.focus();
      choose(sections[target], true, true);
      skr.state.update();
    });
  }

  function initAccordion(root) {
    core.each(".skr-accordion", root, "accordion", function (box, index) {
      var sections = sectionsOf(box);
      /* Ein einzelner Bereich ist kein Akkordeon - dafür gibt es
         `skr-fold`. Ohne diese Bremse baute das Skript eine Bedienung,
         die nichts zu wählen hat. */
      if (sections.length < 2) return;

      sections.forEach(function (a, i) { buildSection(a, i, index); });

      /* EXKLUSIV: Ein Akkordeon zeigt einen Bereich. Das ist der Zweck - eine
         lange Liste soll nicht doch wieder in ganzer Länge dastehen. */
      function choose(target, opened, withMotion) {
        sections.forEach(function (a) {
          var now = (a === target) ? opened : false;
          a.button.setAttribute("aria-expanded", now ? "true" : "false");
          a.area.classList.toggle("is-open", now);
        });
        if (opened && withMotion) { keepVisible(target.button); }
      }

      sections.forEach(function (a) {
        a.button.addEventListener("click", function () {
          var wasActive = a.button.getAttribute("aria-expanded") === "true";
          choose(a, !wasActive, true);
          skr.state.update();
        });

        /* EXKLUSIV wie die Reiter, nur dass hier auch ALLES zu sein darf. Die ID
           ist die der Überschrift - derselbe Anker, unter dem sich ein Bereich
           ohnehin verlinken lässt. */
        skr.state.openable({
          id: a.head.id,
          el: a.head,
          exclusive: true,
          isOpen: function () { return a.button.getAttribute("aria-expanded") === "true"; },
          set: function (opened) { choose(a, opened, false); }
        });
      });

      followKeys(box, sections, choose);

      /* TIEFE VERWEISE: `#…` auf einen Kopf oder auf etwas DARIN muss den
         Bereich aufklappen - sonst springt der Browser an eine Stelle, die
         gerade zu ist, und die Seite rührt sich nicht. Dieselbe Überlegung
         wie bei den Reitern, nur dass hier jeder Kasten seinen eigenen Zustand
         führt und die Prüfung deshalb hier drin steht. */
      function fromHashValue() {
        var id = skr.state.anchor();
        if (!id) { return; }
        var target = document.getElementById(id);
        if (!target) { return; }
        var matches = null;
        sections.forEach(function (a) {
          if (a.head === target || a.area.contains(target)) { matches = a; }
        });
        if (!matches) { return; }
        choose(matches, true, false);
        target.scrollIntoView();
      }
      core.whileConnected(window, "hashchange", box, fromHashValue);

      box.classList.add("skr-accordion--enhanced");
      if (!root) fromHashValue();
    }, core.inPresentation);
  }

  core.setUp({ order: 20, fn: initAccordion });
})();
