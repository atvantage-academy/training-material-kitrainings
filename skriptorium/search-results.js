/* =============================================================================
   Suche – Index, Treffer und Start
   -----------------------------------------------------------------------------
   Letzter Teil der Suche (search.js, siehe dort): lädt die Dateien des Index, wertet die
   Begriffe, zeigt die Treffer, richtet die Tastenkürzel ein und startet die Suche.
   Lädt mit `defer` nach search.js und search-filters.js.
   ============================================================================= */
(function () {
  "use strict";

  var shared = window.skr._core.shared("search");
  if (!shared) return;
  var Search = shared.Search, editable = shared.editable, say = shared.say, tokens = shared.tokens,
    kindIcon = shared.kindIcon, MIN = shared.MIN, MAX = shared.MAX, WEIGHT = shared.WEIGHT,
    BODY_CAP = shared.BODY_CAP;

  /* Die Dateien, die die Auswahl verlangt – für „Alle“ jede. Ein Bereich, der
     Seiten von anderswo einbindet, nennt seine Dateien selbst. */
  Search.prototype.filesFor = function (scope) {
    var m = this.manifest;
    if (!scope) return m.files;
    var def = (m.scopes || []).filter(function (s) { return s.id === scope; })[0];
    if (def && def.files) return def.files;
    var name = m.lang + "/" + scope + ".json";
    return m.files.indexOf(name) >= 0 ? [name] : [];
  };

  /* Gehört der Treffer zum Bereich? Als eigener oder als eingebundener. */
  function inScope(doc, scope) {
    return !scope || doc.s === scope || (doc.x || []).indexOf(scope) >= 0;
  }

  Search.prototype.fetchFile = function (name) {
    var self = this;
    if (!this.files[name]) {
      /* Die Cache-Kennung des Manifests gilt für seine Einträge mit. */
      var parts = this.manifestUrl.split("?");
      var url = parts[0].replace(/[^/]*$/, "") + name + (parts[1] ? "?" + parts[1] : "");
      this.files[name] = fetch(url).then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.json();
      }).then(function (docs) {
        self.index[name] = build(docs, self.manifest.case_sensitive);
        return self.index[name];
      });
    }
    return this.files[name];
  };

  /* Wortverzeichnis einer Datei: Begriff → { Seite: Gewicht }. */
  function build(docs, cs) {
    var terms = new Map();
    docs.forEach(function (doc, n) {
      ["t", "g", "h", "i", "j", "d", "b"].forEach(function (f) {
        var counts = new Map();
        tokens(doc[f], cs).forEach(function (w) { counts.set(w, (counts.get(w) || 0) + 1); });
        counts.forEach(function (c, w) {
          var weight = WEIGHT[f] * (f === "b" ? Math.min(c, BODY_CAP) : 1);
          var entry = terms.get(w);
          if (!entry) terms.set(w, entry = new Map());
          entry.set(n, (entry.get(n) || 0) + weight);
        });
      });
    });
    return { docs: docs, terms: terms, cs: cs };
  }

  /* Jeder Suchbegriff muss vorkommen; ein Wort, das mit ihm BEGINNT, zählt,
     ein gleiches Wort zählt mehr. */
  function score(idx, query) {
    var total = null;
    query.forEach(function (q) {
      var hits = new Map();
      idx.terms.forEach(function (entry, w) {
        if (w.lastIndexOf(q, 0) !== 0) return;
        var factor = w === q ? 1.5 : 1;
        entry.forEach(function (v, n) { hits.set(n, (hits.get(n) || 0) + v * factor); });
      });
      if (total === null) { total = hits; return; }
      var next = new Map();
      total.forEach(function (v, n) { if (hits.has(n)) next.set(n, v + hits.get(n)); });
      total = next;
    });
    var out = [];
    (total || new Map()).forEach(function (v, n) { out.push({ doc: idx.docs[n], score: v }); });
    return out;
  }

  Search.prototype.run = function () {
    var self = this;
    if (!this.manifest) return;
    var raw = this.input.value.trim();
    var query = tokens(raw, this.manifest.case_sensitive);
    this.list.textContent = "";
    /* Jede frühe Rückkehr zählt die Marke weiter: Eine ältere Suche, die noch lädt,
       überschreibt dann weder Liste noch Status. */
    if (raw.length < MIN || !query.length) {
      this.ticket = (this.ticket || 0) + 1;
      this.setStatus(raw.length ? say("short") : "");
      return;
    }
    var scope = this.scope ? this.scope.value : "";
    var kinds = this.chosenKinds();
    if (kinds && !kinds.length) {
      this.ticket = (this.ticket || 0) + 1;
      this.setStatus(this.kinds.getAttribute("data-none-selected") || say("none"));
      return;
    }
    var ticket = this.ticket = (this.ticket || 0) + 1;
    Promise.all(this.filesFor(scope).map(function (f) { return self.fetchFile(f); })).then(function (indexes) {
      if (ticket !== self.ticket) return;
      var found = [];
      indexes.forEach(function (idx) {
        found = found.concat(score(idx, query).filter(function (hit) {
          return inScope(hit.doc, scope) && (!kinds || kinds.indexOf(hit.doc.k || "") >= 0);
        }));
      });
      found.sort(function (a, b) { return b.score - a.score || a.doc.t.localeCompare(b.doc.t); });
      self.render(found, raw);
    }).catch(function () { self.setStatus(say("failed")); });
  };

  Search.prototype.scopeTitle = function (id) {
    var s = (this.manifest.scopes || []).filter(function (x) { return x.id === id; })[0];
    return s ? s.title : "";
  };

  Search.prototype.render = function (found, raw) {
    var self = this;
    var shown = found.slice(0, MAX);
    shown.forEach(function (hit) {
      var li = document.createElement("li");
      var a = document.createElement("a");
      a.className = "skr-search__hit";
      var href = self.base.replace(/\/$/, "") + hit.doc.u;
      /* Der gewählte Bereich reist mit – auch in einen neuen Tab. Die Zielseite
         nimmt ihn aus der Adresse, sobald sie ihn gelesen hat. „Alle“ als leerer
         Wert: Wer überall gesucht hat, soll nicht in einem Bereich landen. */
      if (self.manifest.preselect === "current" && self.scopeChoice()) href += "?scope=" + encodeURIComponent(self.scope ? self.scope.value : "");
      a.href = href;
      /* Die Art vorn – an jedem Treffer. */
      var kind = self.kindOf(hit.doc.k || "");
      if (kind) {
        var tagKind = document.createElement("span");
        tagKind.className = "skr-search__kind-tag";
        tagKind.appendChild(kindIcon(kind.id));
        var kindLabel = document.createElement("span");
        kindLabel.className = "skr-search__kind-label";
        kindLabel.textContent = kind.label;
        tagKind.appendChild(kindLabel);
        a.appendChild(tagKind);
      }
      var title = document.createElement("span");
      title.className = "skr-search__title";
      mark(title, hit.doc.t, raw);
      /* Eine unübersetzte Fassung spricht die Sprache ihres Inhalts. */
      if (hit.doc.l) { title.lang = hit.doc.l; }
      a.appendChild(title);
      var scopeTitle = self.scope && !self.scope.value ? self.scopeTitle(hit.doc.s) : "";
      if (scopeTitle) {
        var tag = document.createElement("span");
        tag.className = "skr-search__scope-tag";
        tag.textContent = scopeTitle;
        a.appendChild(tag);
      }
      var text = snippet(hit.doc, raw);
      if (text) {
        var p = document.createElement("span");
        p.className = "skr-search__snippet";
        if (hit.doc.l) { p.lang = hit.doc.l; }
        mark(p, text, raw);
        a.appendChild(p);
      }
      li.appendChild(a);
      self.list.appendChild(li);
    });
    if (!found.length) this.setStatus(say("none"));
    else if (found.length > MAX) this.setStatus(say("more", found.length, MAX));
    else this.setStatus(found.length === 1 ? say("one") : say("many", found.length));
  };

  /* Ein Ausschnitt um die erste Fundstelle im Text, sonst die Beschreibung. */
  function snippet(doc, raw) {
    var words = raw.toLowerCase().split(/\s+/).filter(Boolean);
    var body = doc.b || "";
    var lower = body.toLowerCase();
    for (var i = 0; i < words.length; i++) {
      var at = lower.indexOf(words[i]);
      if (at >= 0) {
        var start = Math.max(0, at - 60);
        var end = Math.min(body.length, at + 120);
        /* An Wortgrenzen schneiden – ein Ausschnitt, der mit „r längst“ beginnt,
           liest sich wie ein Fehler. */
        if (start > 0) { var sp = body.indexOf(" ", start); if (sp >= 0 && sp < at) start = sp + 1; }
        if (end < body.length) { var ep = body.lastIndexOf(" ", end); if (ep > at) end = ep; }
        return (start > 0 ? "… " : "") + body.slice(start, end).trim() + (end < body.length ? " …" : "");
      }
    }
    return doc.d || body.slice(0, 160);
  }

  /* Hervorheben ohne innerHTML: Der Text kommt aus dem Index und wird als Text
     eingesetzt, die Fundstellen als <mark>. */
  function mark(el, text, raw) {
    var words = raw.split(/\s+/).filter(function (w) { return w.length >= MIN; })
      .map(function (w) { return w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); });
    if (!words.length) { el.textContent = text; return; }
    var re = new RegExp("(" + words.join("|") + ")", "gi");
    var last = 0;
    text.replace(re, function (m, _g, at) {
      if (at > last) el.appendChild(document.createTextNode(text.slice(last, at)));
      var b = document.createElement("mark");
      b.textContent = m;
      el.appendChild(b);
      last = at + m.length;
      return m;
    });
    if (last < text.length) el.appendChild(document.createTextNode(text.slice(last)));
  }

  /* Zweimal Shift – ohne andere Taste dazwischen, innerhalb von 400 ms. */
  function doubleShift(open) {
    var last = 0;
    var clean = false;
    document.addEventListener("keydown", function (e) {
      if (e.key === "Shift") { if (!e.repeat) clean = true; }
      else { clean = false; last = 0; }
    }, true);
    document.addEventListener("keyup", function (e) {
      if (e.key !== "Shift" || !clean) return;
      clean = false;
      if (editable(document.activeElement)) { last = 0; return; }
      var now = Date.now();
      if (now - last < 400) { last = 0; open(); }
      else last = now;
    }, true);
  }

  /* Strg+K bzw. ⌘K (`ctrl_k`) – auch aus einem Eingabefeld; die Taste / (`slash`) –
     nicht in einem Eingabefeld, dort ist sie ein Zeichen. */
  function keyShortcut(kind, open) {
    document.addEventListener("keydown", function (e) {
      if (e.defaultPrevented || e.altKey) return;
      var hit = kind === "ctrl_k"
        ? (e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === "k" || e.key === "K")
        : e.key === "/" && !e.ctrlKey && !e.metaKey && !editable(document.activeElement);
      if (!hit) return;
      e.preventDefault();
      open();
    });
  }

  function init() {
    if (location.protocol === "file:") return;
    document.querySelectorAll("[data-skr-search]").forEach(function (root) {
      if (!root.querySelector("dialog") || typeof root.querySelector("dialog").showModal !== "function") return;
      var s = new Search(root);
      root.hidden = false;
      /* Zurück aus dem Cache des Browsers: Die Seite steht wieder am Ende des Wegs
         (`search-trail.js`) – und die Vorauswahl folgt ihr. Die gemerkte Auswahl der
         Arten kann sich inzwischen geändert haben; ist die Suche offen, läuft sie neu. */
      window.addEventListener("pageshow", function (e) {
        if (!e.persisted || !s.manifest) return;
        if (s.scope && s.manifest.preselect === "current" && s.scopeChoice()) s.scope.value = s.currentScope();
        s.restoreKinds();
        if (s.dialog.open) s.run();
      });
      var open = function () { if (!s.dialog.open) s.show(); };
      var shortcut = root.getAttribute("data-shortcut");
      if (shortcut === "double_shift") doubleShift(open);
      else if (shortcut === "ctrl_k" || shortcut === "slash") keyShortcut(shortcut, open);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else { init(); }
})();
