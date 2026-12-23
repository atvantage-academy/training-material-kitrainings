/* =============================================================================
   Suche – Bereiche und Arten zur Wahl
   -----------------------------------------------------------------------------
   Zweiter Teil der Suche (search.js, siehe dort): füllt die Bereiche und die Arten aus
   dem Manifest, merkt die abgewählten Arten und nennt die Wahl an der Schaltfläche.
   Lädt mit `defer` nach search.js und vor search-results.js.
   ============================================================================= */
(function () {
  "use strict";

  var shared = window.skr._core.shared("search");
  if (!shared) return;
  var Search = shared.Search, Trail = shared.Trail, role = shared.role, forRole = shared.forRole;

  /* Der Bereich der aktuellen Seite – für `search.preselect: current`. Je Adresse
     steht im Manifest eine Liste: vorn der eigene Bereich (leer, wenn keiner),
     danach die Bereiche, die die Seite einbinden. Welcher davon gilt, sagt der Weg –
     bei Bereichen aus der Navigation der, aus dem man kommt (`search-trail.js`). */
  Search.prototype.currentScope = function () {
    var pages = this.manifest && this.manifest.pages;
    if (!pages) return "";
    var trail = Trail.read();
    var here = Trail.indexPath(location.pathname);
    var last = trail[trail.length - 1];
    if (!last || last.p !== here) trail.push({ p: here });
    var known = (this.manifest.scopes || []).filter(forRole).map(function (s) { return s.id; });
    var ctx = Trail.contextOf(trail, pages, { source: this.manifest.source, visible: Trail.visibleIn(this.manifest) });
    return known.indexOf(ctx) >= 0 ? ctx : "";
  };

  /* „Alle“ steht schon im Markup; die Bereiche kommen aus dem Index, in der
     Reihenfolge, die der Build festgelegt hat. Vorausgewählt wird bei
     `preselect: current` der Bereich der Seite – gehört sie zu keinem, „Alle“.
     Die Marke `default: true` spielt dann keine Rolle: Wer nirgends steht, soll
     überall suchen, nicht in einem Bereich, der mit der Seite nichts zu tun hat. */
  Search.prototype.fillScopes = function (all) {
    if (!this.scope) return;
    var self = this;
    var preset = "";
    var scopes = all.filter(forRole);
    this.shownRole = role();
    if (!this.scopeChoice()) {
      this.scope.value = "";
      this.scope.closest(".skr-search__field").hidden = true;
      return;
    }
    while (this.scope.options.length > 1) this.scope.remove(1);
    scopes.forEach(function (s) {
      var o = document.createElement("option");
      o.value = s.id;
      o.textContent = s.title;
      self.scope.appendChild(o);
      if (s["default"]) preset = s.id;
    });
    if (this.manifest.preselect === "current") preset = this.currentScope();
    this.scope.value = preset;
    this.scope.closest(".skr-search__field").hidden = scopes.length === 0;
  };

  /* Steht der Bereich zur Wahl? Nicht bei `filters.scope: false` – dann immer „Alle“. */
  Search.prototype.scopeChoice = function () {
    return !(this.manifest && this.manifest.filters && this.manifest.filters.scope === false);
  };

  /* DIE ARTEN – aus dem Manifest, in seiner Reihenfolge („Seite“ zuerst). Zu Beginn
     ist jede angehakt; zur Wahl stehen sie erst ab zwei und nicht bei
     `filters.doclinks: false`. */
  Search.prototype.fillKinds = function () {
    if (!this.kinds) return;
    var self = this;
    var kinds = this.manifest.doclinks || [];
    var only = this.kinds.getAttribute("data-label-only") || "";
    this.kindList.textContent = "";
    kinds.forEach(function (k) {
      var li = document.createElement("li");
      li.className = "skr-search__kind-item";
      var label = document.createElement("label");
      label.className = "skr-search__kind-option";
      var box = document.createElement("input");
      box.type = "checkbox";
      box.value = k.id;
      box.checked = true;
      label.appendChild(box);
      label.appendChild(kindIcon(k.id));
      var text = document.createElement("span");
      text.textContent = k.label;
      label.appendChild(text);
      /* „nur“ sichtbar, für Screenreader mit der Art: „nur Präsentation“. */
      var button = document.createElement("button");
      button.type = "button";
      button.className = "skr-search__kind-only";
      button.value = k.id;
      button.textContent = only;
      var hidden = document.createElement("span");
      hidden.className = "skr-visually-hidden";
      hidden.textContent = " " + k.label;
      button.appendChild(hidden);
      li.appendChild(label);
      li.appendChild(button);
      self.kindList.appendChild(li);
    });
    var doclinksOff = this.manifest.filters && this.manifest.filters.doclinks === false;
    this.kindField.hidden = kinds.length < 2 || !!doclinksOff;
    this.openKinds(false);
    this.restoreKinds();
  };

  function doclinksKey() {
    var root = "/";
    try { root = new URL(window.skr._root()).pathname; } catch (e) { /* Wurzel unbekannt */ }
    return "skr-search-doclinks:" + root;
  }

  Search.prototype.doclinksOff = function () {
    return !!(this.manifest && this.manifest.filters && this.manifest.filters.doclinks === false);
  };

  /* Wendet die gemerkte Auswahl an: abgewählt, was im Eintrag steht, sonst angehakt. */
  Search.prototype.restoreKinds = function () {
    if (!this.kinds || this.doclinksOff()) return;
    var stored = window.skr.storage.get(doclinksKey());
    var off = Array.isArray(stored) ? stored : [];
    this.kindBoxes().forEach(function (c) { c.checked = off.indexOf(c.value) < 0; });
    this.showKinds();
  };

  /* Merkt die abgewählten Arten. Das Manifest einer Sprache kennt nur ihre Arten: Was
     der Eintrag über Arten anderer Sprachen sagt, bleibt stehen; neu gesetzt werden nur
     die bekannten. Bleibt nichts abgewählt – kein Eintrag. */
  Search.prototype.storeKinds = function () {
    if (this.doclinksOff()) return;
    var boxes = this.kindBoxes();
    var known = boxes.map(function (c) { return c.value; });
    var stored = window.skr.storage.get(doclinksKey());
    var kept = Array.isArray(stored) ? stored.filter(function (id) { return known.indexOf(id) < 0; }) : [];
    var off = kept.concat(boxes.filter(function (c) { return !c.checked; }).map(function (c) { return c.value; }));
    window.skr.storage.set(doclinksKey(), off.length ? off : null);
  };

  Search.prototype.kindBoxes = function () {
    return this.kindList ? Array.prototype.slice.call(this.kindList.querySelectorAll("input[type=checkbox]")) : [];
  };

  /* Die angehakten Arten – oder null, wenn nicht nach Art gewählt wird. */
  Search.prototype.chosenKinds = function () {
    if (!this.kindField || this.kindField.hidden) return null;
    return this.kindBoxes().filter(function (c) { return c.checked; }).map(function (c) { return c.value; });
  };

  /* Die Schaltfläche nennt die Wahl: „Alle Arten“, die eine Bezeichnung, „{n} Arten“
     oder „Keine Art“. */
  Search.prototype.showKinds = function () {
    var boxes = this.kindBoxes();
    var on = boxes.filter(function (c) { return c.checked; });
    var text = on.length === boxes.length ? this.kindButton.getAttribute("data-all")
      : on.length === 0 ? this.kindButton.getAttribute("data-none")
      : on.length === 1 ? on[0].closest("label").textContent
      : (this.kindButton.getAttribute("data-count") || "").replace("{n}", on.length);
    this.kindValue.textContent = text;
    this.fitKindTitle();
  };

  /* Den vollen Text als `title` nur, solange er gekürzt („…“) ist – sonst sagten
     Screenreader die Bezeichnung doppelt an. Geprüft, wenn der Zeiger oder der Fokus
     kommt: Erst dann steht fest, wie breit die Schaltfläche ist. */
  Search.prototype.fitKindTitle = function () {
    var v = this.kindValue;
    if (v.scrollWidth > v.clientWidth) this.kindButton.title = v.textContent;
    else this.kindButton.removeAttribute("title");
  };

  Search.prototype.kindsChanged = function () {
    this.storeKinds();
    this.showKinds();
    this.run();
  };

  /* Klappt die Liste auf oder zu; auf führt den Fokus zur ersten Art – außer
     `keepFocus`, dann bleibt er, wo er ist. */
  Search.prototype.openKinds = function (open, keepFocus) {
    if (!this.kinds) return;
    /* Lag der Fokus in der Liste (ein Klick, der nicht fokussiert, etwa auf Touch),
       geht er beim Zuklappen auf die Schaltfläche – sonst fiele er ins Leere. */
    if (!open && this.kinds.contains(document.activeElement)) this.kindButton.focus();
    this.kinds.hidden = !open;
    this.kindButton.setAttribute("aria-expanded", open ? "true" : "false");
    if (open && !keepFocus && this.kindBoxes().length) this.kindBoxes()[0].focus();
  };

  Search.prototype.kindOf = function (id) {
    return (this.manifest.doclinks || []).filter(function (k) { return k.id === id; })[0];
  };

  /* Das Symbol einer Art – die Maske, die das Theme an `skr-doclink--«kurzname»` setzt
     (doclinks.css). Der Kurzname ist der Teil des Langnamens «paket».«art» nach dem
     Punkt. Ein eigenes Element ohne die Klasse `skr-doclink`: Das Zeichen zeichnet
     sein `::after` (site.css). Das `::before` mit der Bezeichnung als Alternativtext,
     das doclinks.css an die Klasse der Art hängt, entsteht auch hier; `aria-hidden`
     hält es von Screenreadern fern – die Bezeichnung steht daneben als Text. Ohne Art
     bleibt das Element leer. */
  function kindIcon(id) {
    var icon = document.createElement("span");
    icon.className = "skr-search__kind-icon";
    icon.setAttribute("aria-hidden", "true");
    if (id) icon.classList.add("skr-doclink--" + id.slice(id.lastIndexOf(".") + 1));
    return icon;
  }

  shared.kindIcon = kindIcon;
})();
