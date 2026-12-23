/* =============================================================================
   Skriptorium – Inhaltsverzeichnis, Seitenleiste, Aufgabenlisten
   -----------------------------------------------------------------------------
   Ein Teil des Seitenskripts (core.js), für jede Seite mit dem Rahmen des Kerns.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;

  var each = core.each, trackDetails = core.trackDetails;
  var T = core.texts({ de: { step: "Arbeitsschritt" }, en: { step: "Step" } });

  /* --- Übung: Inhaltsverzeichnis automatisch aus Überschriften ------------- */
  function initGuideToc() {
    var toc = document.querySelector("[data-skr-toc]");
    var main = document.querySelector(".skr-guide-main");
    // Karte, die das Inhaltsverzeichnis trägt.
    var tocCard = toc && toc.closest(".skr-guide-side, [data-skr-toc-box]");
    if (!main) return;

    /* SPRUNG IN EIN GESCHLOSSENES ELEMENT: Ist das Ziel einer Sprungmarke ein zugeklapptes
       `<details>` – ein angeordnetes Panel – oder steht es in einem – etwa eine Überschrift im
       Panel mit dem Inhalt der Seite unter accordion oder tabs (ADR-0337) –, öffnet es sich,
       dann scrollt die Seite hin. Unter accordion und tabs schließen sich die anderen Elemente
       dabei, wie bei einem Klick; ein Reiter kommt nach vorn. Das gilt für einen Klick im
       Inhaltsverzeichnis, für einen Verweis von außen mit Anker und für jeden Wechsel des
       Ankers – auch ohne Karte des Verzeichnisses (skriptorium#463). */
    var reveal = function (id) {
      var t = id && document.getElementById(id);
      var closed = false;
      for (var d = t && t.closest("details"); d; d = d.parentElement && d.parentElement.closest("details")) {
        if (!d.open) { d.open = true; closed = true; }
      }
      if (closed) t.scrollIntoView();
    };
    var plain = function () {
      var h = location.hash || "";
      if (h.length < 2 || h.slice(0, 2) === "#/") return "";
      try { return decodeURIComponent(h.slice(1)); } catch (e) { return h.slice(1); }
    };
    reveal(plain());
    window.addEventListener("hashchange", function () { reveal(plain()); });

    if (toc) {
      toc.addEventListener("click", function (e) {
        var a = e.target.closest && e.target.closest("a[href^='#']");
        if (a) reveal(a.getAttribute("href").slice(1));
      });
      buildToc(true);
    }
  }

  /* Die Karte des Verzeichnisses ist ein klappbarer Abschnitt (`skr-fold`) im Rahmen, auf jeder
     Seite mit Seitenleiste – ihr Zustand steht in der Adresse, auch wo fold.js nicht lädt. Mit
     fold.js hat es sie schon eingerichtet (dieselbe Art `fold` in `each`). */
  function initContentsState() {
    var card = document.querySelector("details.skr-fold[data-skr-toc-box]");
    if (card) each("details.skr-fold", card, "fold", function (el, index) { trackDetails(el, "skr-fold-", index); });
  }

  /* DAS VERZEICHNIS SELBST – beim Laden (`first`) und nach einem Austausch im Inhalt
     (`skr-content-replaced`) neu: Ein gebautes Verzeichnis bleibt, wie der Bau es gelegt hat –
     ändert der Bau es, lädt die Vorschau ganz neu –, eines aus dem Browser entsteht neu; in
     beiden Fällen beobachtet es danach die Überschriften, die jetzt dastehen. */
  var tocBuilt = false, tocObserver = null;
  function buildToc(first) {
    var toc = document.querySelector("[data-skr-toc]");
    var main = document.querySelector(".skr-guide-main");
    var tocCard = toc && toc.closest(".skr-guide-side, [data-skr-toc-box]");
    if (!toc || !main) return;
    // Nur Überschriften auf oberster Ebene (nicht in Karten/Zitaten verschachtelte) –
    // dazu die der Definition of Done, deren Block zur Gliederung gehört; die angeordneten
    // Panels auf der Ebene von h2 samt den Überschriften auf ihrer obersten Ebene, außer die
    // Karte stellt `data-skr-toc-panels="false"` (sidebar.mjs).
    var panels = !tocCard || tocCard.getAttribute("data-skr-toc-panels") !== "false";
    var heads = main.querySelectorAll(":scope > h2, :scope > h3, :scope > .skr-guide-done > h2, :scope > .skr-guide-done > h3, :scope > [data-skr-slot] > h2, :scope > [data-skr-slot] > h3" +
      (panels ? ", :scope > [data-skr-arrangement] > details, :scope > [data-skr-arrangement] > details > h2, :scope > [data-skr-arrangement] > details > h3" : ""));
    // Der Titel eines Eintrags: bei einem Panel sein <summary>.
    var label = function (h) {
      var summary = h.tagName === "DETAILS" && h.querySelector(":scope > summary");
      return ((summary || h).textContent || "").replace(/\s+/g, " ").trim();
    };
    /* GEBAUT: Der Bau legt das Verzeichnis schon ins HTML (adapter/sidebar.mjs), samt
       Anfangszustand – dann bleibt hier nur, was erst der Browser weiß: schmal zuklappen
       und den Abschnitt markieren, der gerade zu sehen ist. */
    if (first) tocBuilt = !!toc.querySelector("a");
    var built = tocBuilt;
    if (!first && !built) toc.querySelectorAll("a").forEach(function (a) { a.remove(); });
    if (built && heads.length >= 2) {
      if (first && tocCard && window.matchMedia && window.matchMedia("(max-width: 960px)").matches) tocCard.open = false;
    } else if (heads.length >= 2) {
      // Inhaltsverzeichnis erst ab mindestens ZWEI Überschriften anzeigen.
      heads.forEach(function (h) {
        if (!h.id) {
          h.id = label(h).toLowerCase().trim()
            .replace(/[^\w\s-]/g, "").replace(/\s+/g, "-");
        }
        var a = document.createElement("a");
        a.href = "#" + h.id;
        a.textContent = label(h);
        if (h.tagName === "H3") a.className = "skr-toc--h3";
        toc.appendChild(a);
      });
      if (tocCard) {
        tocCard.hidden = false;
        /* ZUGEKLAPPT STARTEN, wenn das Verzeichnis lang ist – aber nur, wenn darunter
           überhaupt noch eine Karte sichtbar ist (weiterführende Links). Ist das
           Verzeichnis das letzte Element der Sidebar, verdeckt es nichts; dann es
           zuzuklappen würde dem Leser nur einen Klick abverlangen, ohne dass er
           etwas gewinnt. Karten, die Extensions später anlegen
           (`ctx.sidebarCard`), zählen hier nicht mit.
           Hat die Seite den Zustand selbst gesetzt, gilt sie und beides bleibt außen vor. */
        /* SCHMAL IMMER ZUGEKLAPPT – und zwar vor allem anderen. Das Verzeichnis
           steht dort über dem Text; offen schöbe es den Anfang der Seite unter
           den Bildschirmrand. Die Angaben aus `_config.yml` und Front Matter
           beschreiben eine SEITENSPALTE; auf einem Telefon gibt es keine. */
        var narrow = window.matchMedia && window.matchMedia("(max-width: 960px)").matches;
        var preset = tocCard.getAttribute("data-skr-toc-open");
        /* Nach einem Austausch (`first` falsch) bleibt der Zustand, den der Leser gewählt hat. */
        if (first && narrow) {
          tocCard.open = false;
        } else if (first && preset !== null) {
          tocCard.open = preset !== "false";
        } else if (first) {
          var below = false;
          for (var g = tocCard.nextElementSibling; g; g = g.nextElementSibling) {
            if (!g.hidden && g.tagName !== "TEMPLATE") { below = true; break; }
          }
          var limit = parseInt(tocCard.getAttribute("data-skr-toc-limit"), 10);
          if (below && !isNaN(limit) && limit > 0 && heads.length > limit) tocCard.open = false;
        }
      }
    } else if (tocCard) {
      tocCard.hidden = true;
    }
    if (tocObserver) { tocObserver.disconnect(); tocObserver = null; }
    if (heads.length >= 2 && "IntersectionObserver" in window) {
      var links = toc.querySelectorAll("a");
      var byId = {};
      links.forEach(function (a) { byId[a.getAttribute("href").slice(1)] = a; });
      var observer = tocObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          var a = byId[en.target.id];
          if (a && en.isIntersecting) {
            links.forEach(function (x) { x.removeAttribute("aria-current"); });
            a.setAttribute("aria-current", "true");
          }
        });
      }, { rootMargin: "0px 0px -75% 0px" });
      heads.forEach(function (h) { observer.observe(h); });
    }
  }

  /* --- Bleibt der rechte Bereich leer? ------------------------------------ *
     Ein Layout ohne Seitenleiste schaltet ihn AUS (`sidebar: false`, im Markup).
     Eine gewöhnliche Seite kann ihn nur ZUFAELLIG leer lassen - wenn die Seite zu
     wenige Überschriften für ein Verzeichnis hat, keine Karte zeigt und keine
     weiterführenden Links. Dann reserviert das Raster 300px für nichts, und die
     Seite hängt links statt mittig zu stehen.

     ERST JETZT ENTSCHEIDBAR: Das Inhaltsverzeichnis entsteht im Browser, Karten
     von Extensions ebenso. Deshalb läuft diese Prüfung NACH dem Verzeichnis
     und erneut, wenn sich die Karten ändern.

     Geprüfte Bedingung ist die SICHTBARKEIT, nicht die Existenz: Die Karten
     stehen als `[hidden]` im Markup und bleiben es, wenn sie nichts zu zeigen
     haben. */
  function initSidebarEmpty() {
    var sidebar = document.querySelector(".skr-guide-sidebar");
    if (!sidebar) return;
    var anyContent = Array.prototype.some.call(sidebar.children, function (card) {
      if (card.hidden) return false;
      return card.offsetParent !== null || card.getClientRects().length > 0;
    });
    document.body.classList.toggle("skr-guide--sidebar-empty", !anyContent);
  }

  /* --- Aufgabenlisten: anklickbar und benannt ----------------------------- */
  /* ZWEI DINGE, WEIL SIE DIESELBE URSACHE HABEN. Kramdown gibt ein
     `- [ ] …` als `<input type="checkbox" disabled>` aus: Eine Checkliste, die man
     nicht abhaken kann, ist ein Bild von einer Checkliste. Und ohne Namen sagt eine
     Vorlesehilfe fünfzehnmal „Kontrollkästchen“ und sonst nichts. Den Namen setzt
     schon der Bau (`content.html`, auch ohne Skript und in ausgenommenen Blöcken);
     hier bleibt der Rückfall für Kästchen, die ohne ihn ankommen.

     Der Zustand wird NICHT gespeichert. Ein Haken gilt für diesen Durchgang -
     eine Liste, die beim nächsten Kurs noch die Haken des letzten trägt, wäre
     schlimmer als eine leere.

     AUSGENOMMEN ist, was in einem Block mit `data-skr-tasklist="off"` steht: Dort
     gehören die Kästchen dem Baustein, der den Block baut – das Skript schaltet sie
     nicht ein. */
  function task(c) { return !c.closest('[data-skr-tasklist="off"]'); }

  function initTaskLists(root) {
    Array.prototype.filter.call(document.querySelectorAll('li > input[type="checkbox"]'), task).forEach(function (c, i) {
      if (root && !root.contains(c)) return;
      c.disabled = false;
      if (c.getAttribute("aria-label") || (c.labels && c.labels.length)) return;
      var li = c.closest("li");
      var name = li ? li.textContent.replace(/\s+/g, " ").trim() : "";
      c.setAttribute("aria-label", name || (T.step + " " + (i + 1)));
    });
  }

  Object.assign(core, {
    initGuideToc: initGuideToc, initContentsState: initContentsState, buildToc: buildToc,
    initSidebarEmpty: initSidebarEmpty, initTaskLists: initTaskLists
  });
})();
