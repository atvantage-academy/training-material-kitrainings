/* =============================================================================
   Wissens-Check: der Zustand – `skr.ext.didaktikon.quizState(optionen)`
   -----------------------------------------------------------------------------
   Ein Durchgang: gezogene Fragen, gemischte Antworten, gewählte Antworten, Punkte, Auswertung
   und der Stand im Browser. OHNE DOM: Was eine Frage zeigt, ist hier gleich – gelesen wird nur
   `answers[].correct`. Nur für quiz.js und seine Teile.

     optionen.questions   alle lesbaren Fragen `{ answers: [{ correct }] }` – fest oder der Pool
     optionen.data        die Daten, aus denen sie stammen – für die Prüfsumme
     optionen.key         Schlüssel in `optionen.storage` (`skr.storage`)
     optionen.pool        aus dem Pool (#622): `{ count, draw() → Stellen, available(),
                          matches(frage) }`, sonst nichts

     questions, order     die Fragen des Durchgangs; `order` je `{ question, answers }` gemischt
     current, points, chosen, finished
   ============================================================================= */
(function () {
  "use strict";

  /* Eine kurze Prüfsumme des Inhalts: Ändert der Autor den Check, passt ein
     gespeicherter Stand nicht mehr und wird verworfen. */
  function pruefsumme(text) {
    var h = 5381;
    for (var i = 0; i < text.length; i++) { h = ((h << 5) + h + text.charCodeAt(i)) | 0; }
    return (h >>> 0).toString(36);
  }

  /* DIE OPTIONEN WERDEN JE FRAGE GEMISCHT. Sonst steht die richtige Antwort
     zweimal hintereinander an derselben Stelle, und man rät die Position statt
     der Sache. Die FRAGEN bleiben in ihrer Reihenfolge - sie bauen aufeinander
     auf, und ein Wissens-Check ist kein Zufallsgenerator. */
  function mischen(feld) {
    var kopie = feld.slice();
    for (var i = kopie.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = kopie[i]; kopie[i] = kopie[j]; kopie[j] = t;
    }
    return kopie;
  }

  function State(optionen) {
    this.all = optionen.questions;
    this.pool = optionen.pool || null;
    this.storage = optionen.storage;
    this.key = optionen.key;
    this.checksum = pruefsumme(JSON.stringify(optionen.data));
    this.questions = this.pool ? [] : this.all;
    this.order = [];
    this.chosen = [];
    this.current = 0;
    this.points = 0;
    this.finished = false;
  }

  /* --- Der Durchgang -------------------------------------------------------- */

  /* Von vorn: aus dem Pool neu ziehen, Antworten mischen. */
  State.prototype.start = function () {
    var alle = this.all;
    if (this.pool) { this.questions = this.pool.draw().map(function (i) { return alle[i]; }); }
    this.order = this.questions.map(function (f) { return { question: f, answers: mischen(f.answers) }; });
    this.chosen = this.questions.map(function () { return null; });
    this.current = 0; this.points = 0; this.finished = false;
    /* Gezogenes bleibt gespeichert, damit Neuladen dieselben Fragen zeigt. */
    if (this.pool && this.questions.length) { this.save(); } else { this.storage.remove(this.key); }
  };

  State.prototype.entry = function () { return this.order[this.current]; };
  State.prototype.isLast = function () { return this.current + 1 >= this.order.length; };
  State.prototype.percent = function () { return Math.round(this.current / this.order.length * 100); };

  /* Die Antwort an der Stelle `index` wählen – zählt und speichert. */
  State.prototype.answer = function (index) {
    if (this.entry().answers[index].correct) { this.points++; }
    this.chosen[this.current] = index;
    this.save();
  };

  /* Zu einer Frage. Eine Auswertung gilt danach nicht mehr – sie kommt wieder mit „Weiter“
     nach der letzten Frage. */
  State.prototype.goTo = function (index) {
    this.current = index;
    this.finished = false;
    this.save();
  };

  State.prototype.finish = function () {
    this.finished = true;
    this.save();
  };

  /* Läuft ein Durchgang – mindestens eine Frage beantwortet? */
  State.prototype.hasAnswers = function () { return this.chosen.some(function (g) { return g != null; }); };

  /* Gibt es etwas zu verlieren, wenn man von vorn beginnt? */
  State.prototype.hasProgress = function () {
    return this.finished || this.current > 0 || this.chosen[this.current] != null;
  };

  /* --- Der Stand im Browser (#394) ------------------------------------------
     DER FORTSCHRITT ÜBERLEBT DAS NEULADEN: im Speicher dieses Browsers, nicht in der
     Adresse – eine geteilte Adresse zeigt keine fremden Antworten. Gespeichert werden die
     gemischte Reihenfolge (`o`), die gewählten Antworten (`w`), die aktuelle Frage (`a`), die
     Punkte (`p`) und ob ausgewertet ist (`f`). Über `skr.storage` des Skriptoriums, unter dem
     Bereich der Unterlage: Unterlagen unter derselben Adresse teilen nichts; einen Stand unter
     dem früheren Schlüssel ohne Bereich übernimmt der Helfer beim ersten Lesen. Die Prüfsumme
     (`h`) verwirft einen Stand, der nicht mehr zum Inhalt passt. Ohne Speicher (privates
     Fenster, gesperrt) gilt er bis zum Neuladen.

     AUS DEM POOL kommen die gezogenen Fragen dazu (`d`, ihre Stellen im Pool): Neu geladen,
     zeigt der Check dieselben Fragen. Passen sie nicht mehr zur Auswahl, wird neu gezogen. */
  State.prototype.save = function () {
    var alle = this.all;
    var s = {
      h: this.checksum, a: this.current, p: this.points, w: this.chosen, f: this.finished,
      o: this.order.map(function (r) { return r.answers.map(function (a) { return r.question.answers.indexOf(a); }); })
    };
    if (this.pool) { s.d = this.questions.map(function (f) { return alle.indexOf(f); }); }
    this.storage.set(this.key, s);
  };

  /* Die Fragen zu den gespeicherten Stellen im Pool – `null`, wenn sie nicht zur Auswahl passen. */
  function gezogen(state, d) {
    var alle = state.all, pool = state.pool;
    var passt = Array.isArray(d) && d.length > 0 && d.length === Math.min(pool.count, pool.available()) &&
      d.every(function (i, k) { return typeof i === "number" && alle[i] && pool.matches(alle[i]) && (k === 0 || i > d[k - 1]); });
    return passt ? d.map(function (i) { return alle[i]; }) : null;
  }

  /* Passt die gespeicherte Reihenfolge der Antworten zu den Fragen? */
  function geordnet(o, fragen) {
    return Array.isArray(o) && o.length === fragen.length && o.every(function (ord, i) {
      return Array.isArray(ord) && ord.length === fragen[i].answers.length &&
        ord.every(function (j) { return fragen[i].answers[j]; });
    });
  }

  /* Den gespeicherten Stand herstellen; `false`, wenn es keinen passenden gibt. */
  State.prototype.restore = function () {
    var s = this.storage.get(this.key);
    if (!s || s.h !== this.checksum) { return false; }
    var fragen = this.pool ? gezogen(this, s.d) : this.questions;
    if (!fragen || !geordnet(s.o, fragen)) { return false; }
    this.questions = fragen;
    this.order = fragen.map(function (f, i) {
      return { question: f, answers: s.o[i].map(function (j) { return f.answers[j]; }) };
    });
    this.current = Math.min(Math.max(0, s.a | 0), this.order.length - 1);
    this.points = s.p | 0;
    this.finished = !!s.f;
    this.chosen = fragen.map(function (f, i) { return (s.w && s.w[i] != null) ? s.w[i] : null; });
    return true;
  };

  window.skr.ext.register("didaktikon", function () {
    return { quizState: function (optionen) { return new State(optionen); } };
  });
})();
