/* =============================================================================
   Suche – Volltextsuche in der Kopfzeile
   -----------------------------------------------------------------------------
   Sucht in der EIGENEN Site, in der Sprache der aktuellen Seite. Den Index
   schreibt der Bau nach /skriptorium/search/; geladen wird er erst, wenn jemand
   die Suche öffnet – nicht beim Seitenaufruf.

   Markup: Vorlage der Seitenwerkzeuge (`search`). Ohne JavaScript bleibt das Icon
   verborgen, ebenso über file://: Dort lädt der Browser den Index nicht.

   Zwei Darstellungen (`search.display`): `expand` klappt das Feld unter dem
   Icon auf, `dialog` öffnet es über der Seite. Auf schmalen Viewports ist es
   immer der Dialog – ein aufklappendes Feld hätte dort keinen Platz.

   Tastenkürzel (`search.shortcut`): `double_shift` (Vorgabe) – zweimal Shift,
   ohne andere Taste dazwischen, wie „Search Everywhere“ in IntelliJ; nicht,
   solange der Fokus in einem Eingabefeld liegt, sonst öffnete schnelles Tippen
   von Großbuchstaben die Suche. `ctrl_k` – Strg+K bzw. ⌘K, auch aus einem
   Eingabefeld. `slash` – die Taste /, nicht in einem Eingabefeld. `off` – keins.

   Bereiche einer Rolle (`role` im Manifest, aus `search.scopes: nav`) stehen nur
   zur Wahl, solange diese Rolle gewählt ist (`<html data-skr-role>`).

   Bereichskontext (nur bei `search.preselect: current`): Eine geteilte Seite,
   die mehrere Bereiche einbinden, gehört keinem davon allein. Welcher gilt,
   ergibt sich aus dem Weg dorthin, den `search-trail.js` je Tab notiert – bei
   Bereichen aus der Navigation der Bereich, aus dem man kommt. Ob
   vorausgewählt wird, steht im Manifest – abgeleitet an EINER Stelle, beim Bau
   des Index.

   Auswahlen (`search.filters` → `filters` im Manifest): `scope: false` blendet die
   Bereiche aus und sucht immer überall – eine Vorauswahl gilt dann nicht.
   `doclinks: false` blendet die Arten aus.

   Arten (`doclinks` im Manifest, `k` am Eintrag): Jeder Treffer nennt die Art seiner
   Seite – Symbol und Bezeichnung –, eine Seite ohne Art („Seite“, Kennung "") ohne
   Symbol, mit der Lücke dafür; immer, auch bei nur einer Art und bei
   `filters.doclinks: false`. Die Auswahl der Arten ist eine Mehrfachauswahl, zu Beginn
   alle; zur Wahl erst ab zwei Arten. Ohne Haken gibt es keine Treffer: Die Schaltfläche
   sagt dann „Keine Art“, der Status „Keine Art gewählt.“, „Alle auswählen“ stellt
   zurück. Die Liste schließt mit Escape und sobald der Fokus Schaltfläche und Liste
   verlässt (Disclosure).

   Gemerkt wird die Auswahl der Arten im localStorage, je Unterlage unter
   `skr-search-doclinks:«Pfad der Wurzel»` (wie die Tabs; Wurzel unbekannt: „/“), für
   alle Sprachen gemeinsam – die Kennungen sind Langnamen bzw. "" für „Seite“. Der
   Eintrag ist ein JSON-Array der ABGEWÄHLTEN Arten: Eine Art, die später hinzukommt, ist
   so angehakt. Eine Sprache setzt nur die Arten, die ihr Manifest kennt; die Abwahl
   von Arten, die nur eine andere Sprache hat, bleibt stehen. Nichts abgewählt – kein
   Eintrag; auch die leere Auswahl bleibt gemerkt.
   Unbekannte Kennungen und ungültiger Inhalt zählen nicht. Bei `filters.doclinks: false`
   wird nichts gelesen – eine unsichtbare Einschränkung darf nicht wirken.

   TEILE: drei klassische Skripte mit `defer`, eingebunden in dieser Reihenfolge von der
   Vorlage der Seitenwerkzeuge; keine ES-Module – von file:// lädt der Browser keine –
   und kein Bauschritt:
     search.js          Texte, Normalform, das Objekt `Search`, Dialog, Tasten, Laden
     search-filters.js  Bereiche und Arten zur Wahl, gemerkte Auswahl der Arten
     search-results.js  Index, Wertung, Treffer, Tastenkürzel und Start
   Was ein Teil den nächsten gibt, legt er mit `skr._core.share("search", …)` ab (core.js).
   ============================================================================= */
(function () {
  "use strict";

  /* Beschriftungen, die erst im Browser entstehen. Die festen stehen in den
     Wörterbüchern (`texts/`) und kommen über das Markup. */
  var TEXT = {
    de: {
      loading: "Suche wird geladen …",
      failed: "Die Suche ist gerade nicht verfügbar.",
      short: "Bitte mindestens zwei Zeichen eingeben.",
      none: "Keine Treffer.",
      one: "1 Treffer",
      many: "{n} Treffer",
      more: "{n} Treffer, die ersten {k} werden angezeigt"
    },
    en: {
      loading: "Loading search …",
      failed: "Search is not available right now.",
      short: "Please enter at least two characters.",
      none: "No results.",
      one: "1 result",
      many: "{n} results",
      more: "{n} results, showing the first {k}"
    }
  };
  var MIN = 2;
  var MAX = 20;
  var NARROW = "(max-width: 600px)";
  /* Gewicht je Feld: Ein Treffer im Titel sagt mehr als einer im Fließtext. */
  /* Was ein Treffer wiegt, je nachdem WO er steht: `t` Titel, `g` Topics,
     `h`/`i`/`j` die Überschriften der Ebenen 1 bis 3, `d` Beschreibung, `b` Fließtext.

     JE EBENE EIN EIGENES GEWICHT. Lägen alle Überschriften zusammen, zählte eine
     h3 so viel wie eine h2 – die Gliederung sagt aber etwas darüber, wie zentral
     ein Begriff für die Seite ist. Über der Beschreibung steht deshalb nur die h1;
     die h3 bleibt darunter, aber deutlich über dem Fließtext.

     Die h1 ist meist ohnehin der Titel – der Rahmen rendert sie aus `title`. `h`
     trägt sie trotzdem: Eine Seite darf mehrere h1 haben, und wo `title` bewusst
     vom Text abweicht, stehen beide da.

     TOPICS ZWISCHEN h1 UND h2. Ein Topic ist ein ABSICHTLICH gesetztes Schlagwort –
     die Autorin sagt damit, worunter die Seite gefunden werden soll. Das wiegt mehr
     als eine Zwischenüberschrift. Über die h1 geht es trotzdem nicht: Topics sind
     kurz und oft allgemein („Qualität“, „Einstieg“), und ein Kapiteltitel sagt
     genauer, wovon die Seite wirklich handelt. */
  var WEIGHT = { t: 10, h: 6, g: 5, i: 4, d: 3, j: 2, b: 1 };
  /* Ein Wort, das zwanzigmal auf einer Seite steht, macht sie nicht zwanzigmal
     relevanter. */
  var BODY_CAP = 8;

  function lang() {
    var l = (document.documentElement.getAttribute("lang") || "de").split("-")[0].toLowerCase();
    return TEXT[l] ? l : "de";
  }

  function say(key, n, k) {
    return TEXT[lang()][key].replace("{n}", n).replace("{k}", k);
  }

  /* Normalform für den Vergleich. Umlaute werden ausgeschrieben, damit
     „Groesse“ „Größe“ findet; übrige Akzente fallen weg. */
  function fold(s, caseSensitive) {
    if (!caseSensitive) s = s.toLowerCase();
    return s
      .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue")
      .replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue").replace(/ß/g, "ss")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function tokens(s, caseSensitive) {
    return fold(s || "", caseSensitive).split(/[^\p{L}\p{N}_]+/u).filter(Boolean);
  }

  /* DER WEG – je Tab notiert von `search-trail.js`, das in jedem Layout steht (auch
     ohne Suche). Hier wird er nur gelesen und beim Öffnen ausgewertet. */
  var Trail = (window.skr && window.skr._searchTrail) || {
    read: function () { return []; },
    contextOf: function () { return ""; },
    visibleIn: function () { return function () { return true; }; },
    indexPath: function (p) { return p; }
  };

  /* Die gewählte Rolle der Navigation – leer ohne Rollen. */
  function role() {
    return document.documentElement.getAttribute("data-skr-role") || "";
  }

  /* Steht ein Bereich zur Wahl? Einer ohne Rolle immer, einer einer Rolle nur in ihr. */
  function forRole(s) {
    return !s.role || s.role === role();
  }

  function editable(el) {
    if (!el) return false;
    if (el.isContentEditable) return true;
    var tag = el.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
  }

  function Search(root) {
    this.root = root;
    this.toggle = root.querySelector("[data-skr-search-toggle]");
    this.dialog = root.querySelector("dialog");
    this.input = root.querySelector("input[type=search]");
    this.scope = root.querySelector("select");
    this.kindField = root.querySelector(".skr-search__field--kind");
    this.kindButton = root.querySelector(".skr-search__kind");
    this.kindValue = root.querySelector(".skr-search__kind-value");
    this.kinds = root.querySelector(".skr-search__kinds");
    this.kindList = root.querySelector(".skr-search__kind-list");
    this.list = root.querySelector("[data-skr-search-results]");
    this.status = root.querySelector("[data-skr-search-status]");
    this.close = root.querySelector("[data-skr-search-close]");
    this.mode = root.getAttribute("data-mode") === "dialog" ? "dialog" : "expand";
    this.manifestUrl = root.getAttribute("data-index");
    /* Die Wurzel der Site, unter der sie gerade läuft – `data-base` zeigt relativ zur
       Seite auf sie; die Adressen im Index stehen ab dieser Wurzel. */
    this.base = new URL(root.getAttribute("data-base") || "/", location.href).pathname;
    this.allLabel = this.scope ? this.scope.options[0].textContent : "";
    this.manifest = null;
    this.files = {};
    this.index = {};
    this.timer = 0;
    this.bind();
  }

  Search.prototype.bind = function () {
    var self = this;
    this.toggle.addEventListener("click", function () {
      if (self.dialog.open) self.hide(); else self.show();
    });
    if (this.close) this.close.addEventListener("click", function () { self.hide(); });
    this.input.addEventListener("input", function () {
      clearTimeout(self.timer);
      self.timer = setTimeout(function () { self.run(); }, 80);
    });
    if (this.scope) this.scope.addEventListener("change", function () { self.run(); });
    if (this.kinds) {
      this.kindButton.addEventListener("click", function () { self.openKinds(self.kinds.hidden); });
      this.kindButton.addEventListener("pointerenter", function () { self.fitKindTitle(); });
      this.kindButton.addEventListener("focus", function () { self.fitKindTitle(); });
      this.kindList.addEventListener("change", function () { self.kindsChanged(); });
      /* „nur“ hakt nur seine Art an. Die Liste bleibt stehen – ein neu gebautes
         Element wäre beim Klick schon aus dem Dokument, und die Suche schlösse sich. */
      this.kindList.addEventListener("click", function (e) {
        var only = e.target.closest(".skr-search__kind-only");
        if (!only) return;
        self.kindBoxes().forEach(function (c) { c.checked = c.value === only.value; });
        self.kindsChanged();
      });
      this.kinds.querySelector(".skr-search__kind-all").addEventListener("click", function () {
        self.kindBoxes().forEach(function (c) { c.checked = true; });
        self.kindsChanged();
      });
      /* Verlässt der Fokus Schaltfläche und Liste – zu einem anderen Element –, klappt
         die Liste zu. Ein Klick auf eine Stelle ohne Fokus (relatedTarget leer) lässt sie
         offen: Ein Klick auf eine Beschriftung soll sie nicht schließen. */
      var leave = function (e) {
        var to = e.relatedTarget;
        if (to && to !== self.kindButton && !self.kinds.contains(to)) self.openKinds(false, true);
      };
      this.kindButton.addEventListener("focusout", leave);
      this.kinds.addEventListener("focusout", leave);
    }
    this.dialog.addEventListener("keydown", function (e) { self.keys(e); });
    /* Der native Dialog schließt modal von sich aus mit Escape; das Ereignis
       kommt hier an, damit der Fokus zurück aufs Icon geht. */
    this.dialog.addEventListener("cancel", function (e) { e.preventDefault(); self.hide(); });
    document.addEventListener("click", function (e) {
      if (self.dialog.open && !self.root.contains(e.target)) self.hide();
    });
    /* Ein Klick auf den Hintergrund eines modalen Dialogs trifft den Dialog selbst. */
    this.dialog.addEventListener("click", function (e) {
      if (e.target === self.dialog && self.dialog.matches(":modal")) self.hide();
    });
  };

  Search.prototype.show = function () {
    if (this.manifest && this.shownRole !== role()) this.fillScopes(this.manifest.scopes || []);
    /* Die gemerkte Auswahl der Arten – ein anderer Tab kann sie geändert haben. */
    if (this.manifest) { this.restoreKinds(); this.run(); }
    var modal = this.mode === "dialog" || window.matchMedia(NARROW).matches;
    this.root.setAttribute("data-open", modal ? "dialog" : "expand");
    if (modal) this.dialog.showModal(); else this.dialog.show();
    this.toggle.setAttribute("aria-expanded", "true");
    this.input.focus();
    this.input.select();
    this.load();
  };

  Search.prototype.hide = function () {
    if (!this.dialog.open) return;
    this.openKinds(false);
    this.dialog.close();
    this.root.removeAttribute("data-open");
    this.toggle.setAttribute("aria-expanded", "false");
    this.toggle.focus();
  };

  /* Pfeiltasten zwischen Feld und Treffern; Escape schließt. In der Liste der Arten
     wandern die Pfeiltasten zwischen den Kontrollkästchen, und Escape schließt erst
     die Liste – der Fokus geht auf ihre Schaltfläche. */
  Search.prototype.keys = function (e) {
    if (this.kinds && !this.kinds.hidden) {
      var inKinds = this.kinds.contains(document.activeElement);
      if (e.key === "Escape" && (inKinds || document.activeElement === this.kindButton)) {
        e.preventDefault();
        this.openKinds(false);
        this.kindButton.focus();
        return;
      }
      if (inKinds && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        e.preventDefault();
        var boxes = this.kindBoxes();
        /* Aus einer Zeile (Kontrollkästchen oder „nur“) zur nächsten bzw. vorigen; von
           „Alle auswählen“ unter der Liste hoch zur letzten Art, abwärts bleibt er. */
        var item = document.activeElement.closest(".skr-search__kind-item");
        var at = item ? boxes.indexOf(item.querySelector("input")) : boxes.length;
        var next = e.key === "ArrowDown" ? at + 1 : at - 1;
        if (next >= 0 && next < boxes.length) boxes[next].focus();
        return;
      }
      if (inKinds) return;
    }
    var links = Array.prototype.slice.call(this.list.querySelectorAll("a"));
    var i = links.indexOf(document.activeElement);
    if (e.key === "Escape") {
      e.preventDefault();
      this.hide();
    } else if (e.key === "ArrowDown" && links.length) {
      e.preventDefault();
      links[Math.min(i + 1, links.length - 1)].focus();
    } else if (e.key === "ArrowUp" && i >= 0) {
      e.preventDefault();
      if (i === 0) this.input.focus(); else links[i - 1].focus();
    } else if (e.key === "Enter" && document.activeElement === this.input && links.length) {
      e.preventDefault();
      links[0].click();
    }
  };

  Search.prototype.setStatus = function (text) {
    this.status.textContent = text;
  };

  Search.prototype.load = function () {
    var self = this;
    if (this.manifest) return Promise.resolve(this.manifest);
    if (this.loading) return this.loading;
    this.setStatus(say("loading"));
    this.loading = fetch(this.manifestUrl).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }).then(function (m) {
      self.manifest = m;
      self.fillScopes(m.scopes || []);
      self.fillKinds();
      self.setStatus("");
      self.run();
      return m;
    }).catch(function () {
      self.loading = null;
      self.setStatus(say("failed"));
    });
    return this.loading;
  };

  /* Übergabe an search-filters.js und search-results.js (core.js, `share`). Die Arten
     (`kindIcon`) trägt search-filters.js nach. */
  window.skr._core.share("search", {
    Search: Search, Trail: Trail, role: role, forRole: forRole, editable: editable,
    say: say, tokens: tokens, MIN: MIN, MAX: MAX, WEIGHT: WEIGHT, BODY_CAP: BODY_CAP
  });
})();
