/* =============================================================================
   Materialübersicht – Baustein `skr-didaktikon-materials` der Erweiterung Didaktikon (#579)
   -----------------------------------------------------------------------------
   Gehört zu `materials.css`. Das Skriptorium lädt beides auf jeder Seite, deren Inhalt das
   Merkmal `skr-didaktikon-materials` enthält (extension.yml), dazu vorher done.js, dom.js
   und die Teile der Übersicht.

   DAS SKRIPT ERWEITERT NUR DIE ÜBERSICHT DER STARTSEITE: die Hülle
   `skr-didaktikon-materials__overview`, die das Layout `training` um die Gruppen setzt
   (slots/training/content.after.mjs). Eine Kategorie, die jemand von Hand schreibt, bleibt,
   wie er ist.

   - KLAPPEN: Die Überschrift jeder Gruppe wird ein Knopf mit `aria-expanded`; anfangs sind
     alle Gruppen zu. Zeigt die Adresse auf eine Gruppe oder etwas darin (`#…`, auch aus dem
     Inhaltsverzeichnis), geht sie auf.
   - SUCHEN: Ein Suchfeld über den Gruppen zeigt nur Einträge, deren Titel den Begriff
     enthält; Spalten und Gruppen ohne Treffer treten zurück, Gruppen mit Treffern gehen auf.
     Ist das Feld leer, steht jede Gruppe wieder so da wie vor der Suche. Die Zahl der
     Treffer geht an Screenreader (Live-Region).
   - IN DER ADRESSE: Offene Gruppen und Suchbegriff stehen über `skr.state` des Skriptoriums
     im Fragment (`#/?open=grundlagen&search=wurz`) – Neuladen und ein geteilter Verweis
     zeigen dieselbe Übersicht. Die Gruppen melden sich mit der ID ihrer Überschrift an.
   - ERLEDIGT: Hinter jeder Übung (Plakette `…__tag--exercise`, von Hand in der Spalte
     `…__col--exercises`) ein grüner Haken, wenn sie
     erledigt ist. Beim Überfahren oder mit dem Fokus im Eintrag erscheint ein Knopf „Als
     erledigt markieren“ bzw. „Als offen markieren“. Den Stand hält done.js, je Übungsseite –
     derselbe, den die Übung selbst zeigt und setzt. Unter dem Suchfeld steht „x von y
     erledigt“, daneben „Alle als offen markieren“ – nur, wenn etwas erledigt ist, und es fragt
     vorher nach. Setzt ein anderes Skript den Stand (`skr-didaktikon-donechange`, #748),
     ziehen Haken und Zähler ohne Neuladen nach – jede Übung neu gelesen, denn das Ereignis kann
     eine Seite über eine andere Sprachfassung oder nur über ihre Kennung nennen (#776, #787).

   DIE TEILE, in der Reihenfolge der extension.yml, nach done.js und dom.js:
     - materials-state.js   der Zustand ohne DOM: offene Gruppen und was die Suche findet
     - materials-view.js    die Darstellung: Knöpfe der Gruppen, Leiste, Marken
     - materials.js         die Steuerung: verbindet die Teile, Eingaben, Adresse, Erledigt

   OHNE JAVASCRIPT bleibt die Übersicht, wie der Bau sie schreibt: alle Gruppen offen, kein
   Suchfeld, keine Marken. Im Druck stehen alle Gruppen offen (materials.css).
   ============================================================================= */
(function () {
  "use strict";

  var KLASSE = "skr-didaktikon-materials";
  var teile = window.skr.ext.didaktikon;
  var view = teile.materialsView;

  /* Die Texte kommen aus der Erweiterung, über `ctx.text` in der Sprache der Seite. */
  var ctx = null;
  window.skr.ext.register("didaktikon", function (c) { ctx = c; return {}; });

  function liste(knoten) { return Array.prototype.slice.call(knoten); }

  function titel(li) { return (li.querySelector("a") || li).textContent; }

  /* Eine Übung steht in der Spalte der Übungen (von Hand) oder trägt die Plakette „Übung“ (die
     Liste, die der Bau schreibt, #640). */
  function istUebung(spalte, li) { return spalte.exercises || Boolean(li.querySelector("." + KLASSE + "__tag--exercise")); }

  /* Eine Übersicht: die Gruppen aus der Darstellung, ihr Zustand, die Leiste darüber und – mit
     done.js – die Übungen. */
  function Overview(uebersicht, index) {
    this.done = teile.done;
    this.address = window.skr.state;
    this.groups = liste(uebersicht.querySelectorAll("." + KLASSE + "__topic")).map(view.group).filter(Boolean);
    this.exercises = [];
    if (!this.groups.length) { return; }
    /* Die Titel gelten, wie der Bau sie schreibt – der Text des Verweises, ohne Plaketten,
       Marke und Knopf der Übungen. */
    this.state = teile.materialsState.create(this.groups.map(function (g) {
      return { columns: g.columns.map(function (s) { return s.items.map(titel); }) };
    }));
    this.groups.forEach(function (g, i) { this.listenGroup(g, i); view.showGroup(g, false); }, this);
    this.bar = view.toolbar(uebersicht, index);
    var self = this;
    this.bar.field.addEventListener("input", function () { self.search(); self.remember(); });
    if (this.done) { this.markExercises(); }
    this.connectAddress();
    this.toTarget();
    if (window.addEventListener) { window.addEventListener("hashchange", function () { self.toTarget(); }); }
  }

  /* --- Gruppen ----------------------------------------------------------------------- */

  Overview.prototype.listenGroup = function (g, i) {
    var self = this;
    g.button.addEventListener("click", function () {
      self.state.toggle(i);
      view.showGroup(g, self.state.groups[i].open);
      self.remember();
    });
  };

  Overview.prototype.remember = function () {
    if (this.address && this.address.update) { this.address.update(); }
  };

  /* Zeigt die Adresse auf eine Gruppe oder etwas darin, geht sie auf. */
  Overview.prototype.toTarget = function () {
    var hash = location.hash ? location.hash.slice(1) : "";
    if (!hash || hash.charAt(0) === "/" || !document.getElementById) { return; }
    var id;
    try { id = decodeURIComponent(hash); } catch (e) { id = hash; }
    var ziel = document.getElementById(id);
    var thema = ziel && ziel.closest ? ziel.closest("." + KLASSE + "__topic") : null;
    this.groups.forEach(function (g, i) {
      if (g.topic === thema) { this.state.reveal(i); view.showGroup(g, true); }
    }, this);
  };

  Overview.prototype.search = function () {
    view.showSearch(this.bar, this.groups, this.state.search(this.bar.field.value));
  };

  /* --- Erledigt ---------------------------------------------------------------------- */

  Overview.prototype.markExercises = function () {
    this.groups.forEach(function (g) {
      g.columns.forEach(function (s) {
        s.items.forEach(function (li) {
          if (!istUebung(s, li)) { return; }
          var u = view.exercise(li, this.done);
          if (u) { this.listenExercise(u); }
        }, this);
      }, this);
    }, this);
    this.count();
    var self = this;
    this.bar.reset.addEventListener("click", function () { self.resetAll(); });
    window.addEventListener("skr-didaktikon-donechange", function () { self.follow(); });
  };

  /* Ein anderes Skript hat den Stand einer Seite geändert (#748): Haken und Zähler ziehen nach,
     ohne Ansage – die gilt nur dem eigenen Klick. */
  Overview.prototype.follow = function () {
    if (this.resetting) { return; }
    this.exercises.forEach(function (u) { view.mark(u, this.done.get(u.path), this.done); }, this);
    this.count();
  };

  Overview.prototype.listenExercise = function (u) {
    var self = this, done = this.done;
    u.button.addEventListener("click", function () {
      var erledigt = !done.get(u.path);
      done.set(u.path, erledigt);
      view.mark(u, erledigt, done);
      self.count();
      view.announce(self.bar, erledigt ? "materialsMarkedDone" : "materialsMarkedOpen", { title: u.title });
    });
    view.mark(u, done.get(u.path), done);
    this.exercises.push(u);
  };

  Overview.prototype.count = function () {
    var done = this.done;
    var erledigt = this.exercises.filter(function (u) { return done.get(u.path); }).length;
    view.progress(this.bar, erledigt, this.exercises.length);
  };

  /* Alle als offen markieren – erst nach der Rückfrage. */
  Overview.prototype.resetAll = function () {
    if (typeof window.confirm === "function" && !window.confirm(ctx.text("materialsResetConfirm"))) { return; }
    // Ein Ereignis je Übung – gezeichnet und gezählt wird einmal, hier.
    this.resetting = true;
    try { this.exercises.forEach(function (u) { this.done.set(u.path, false); view.mark(u, false, this.done); }, this); }
    finally { this.resetting = false; }
    this.count();
    view.announce(this.bar, "materialsResetDone");
    this.bar.field.focus();
  };

  /* --- Zustand in der Adresse -------------------------------------------------------- */

  /* Erst anmelden, dann der Sprungmarke folgen: Der Ausgangszustand ist „alles zu“. Die Gruppen
     melden sich mit der ID ihrer Überschrift an. */
  Overview.prototype.connectAddress = function () {
    var self = this, adresse = this.address;
    if (!adresse || !adresse.openable || !adresse.register) { return; }
    this.groups.forEach(function (g, i) {
      if (!g.id) { return; }
      adresse.openable({
        id: g.id,
        isOpen: function () { return self.state.groups[i].wanted; },
        set: function (offen) {
          self.state.want(i, offen);
          view.showGroup(g, self.state.groups[i].open);
        },
      });
    });
    adresse.register({
      key: "search",
      read: function () { return self.bar.field.value.trim(); },
      apply: function (wert) { self.bar.field.value = wert || ""; self.search(); },
    });
  };

  liste(document.querySelectorAll("." + KLASSE + "__overview")).forEach(function (u, i) { new Overview(u, i); });
})();
