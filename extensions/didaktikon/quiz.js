/* =============================================================================
   Wissens-Check – Komponente `skr-didaktikon-quiz`
   -----------------------------------------------------------------------------
   Gehört zu `quiz.css`. Das Skriptorium lädt beides auf jeder Seite, deren Inhalt
   das Merkmal `skr-didaktikon-quiz` enthält (extension.yml), dazu die Skripte in dieser
   Reihenfolge – jedes mit einer Verantwortung:

     payload.js        Nutzlast und Pool (geteilt mit dem Kreuzworträtsel)
     dom.js            Hilfen am DOM (für alle Bausteine)
     pool-selection.js die Auswahl aus dem Pool: Zustand, ohne DOM (geteilt)
     pool-choice.js    die Auswahl aus dem Pool: Darstellung und Steuerung (geteilt)
     quiz-state.js     der Zustand eines Durchgangs und sein Stand im Browser, ohne DOM
     quiz-view.js      die Darstellung
     quiz-trainer.js   Leiste und Übersicht für Trainer:innen
     quiz.js           liest die Daten, verbindet die Teile und nimmt die Eingaben entgegen

   DER AUTOR SCHREIBT YAML (schemas/quiz.schema.json) – je Frage `question`, `answers` mit
   `text`, `correct` und `reason`, dazu `note` für Trainer:innen; jeder Text ist Markdown,
   auch mit Codeblock. Das Skript bekommt die Daten mit gerendertem HTML: nach dem Bau aus
   der Nutzlast (`{ questions }`, payload.js), in der Vorschau aus `skr.componentData()`.

   AUS DEM POOL (#622): Nennt der Autor statt der Fragen Themen, Kategorien und eine Zahl,
   tragen Nutzlast und `skr.componentData()` den Pool der Schulung (`count`, `selected`,
   `groups`, `questions` je mit ihrem `subject`, payload.js). Dann zieht das Skript bei jedem
   Durchgang `count` Fragen aus der Auswahl neu – höchstens so viele, wie sie hergibt –, und
   über dem Check steht die Auswahl der Themen zum Anhaken (`skr.ext.didaktikon.pool.choice`).
   Alles Weitere läuft wie mit festen Fragen.

   Fragen, Antworten und Begründungen bleiben HTML: Das Skript KLONT sie in die
   Bedienung, statt Text zu setzen. Codeblöcke samt Hervorhebung kommen so mit.

   WARUM DAS HIER LIEGT UND NICHT IN DER SEITE: Die erste Fassung stand als rund
   240 Zeilen CSS und JavaScript IN einer Unterlage. Beim zweiten Wissens-Check
   hätte jemand sie kopiert - ab dann zwei Fassungen, die auseinanderlaufen, und
   ein Fehler in der Mechanik an zwei Stellen zu beheben.
   ============================================================================= */
(function () {
  "use strict";
  var ctx = null;
  var didaktikon = window.skr.ext.didaktikon;
  var dom = didaktikon.dom;
  var pool = didaktikon.pool;
  function T(schluessel, werte) { return ctx.text(schluessel, werte); }

  /* Die Anmeldung bringt nur den Kontext, Teile meldet dieses Skript nicht an. */
  window.skr.ext.register("didaktikon", function (c) { ctx = c; return {}; });

  /* --- Die Daten lesen ----------------------------------------------------
     EINE NUTZLAST GEHT VOR (payload.js): Nach dem Bau trägt der Rahmen die Fragen
     verschleiert und daneben einen Rückfall ohne Lösung; in der Vorschau trägt er die
     Daten selbst (`skr.componentData`). Eine Nutzlast aus dem Pool trägt auch `questions` –
     sie ist der Pool, keine feste Liste. */
  function datenVon(wurzel) {
    var nutzlast = didaktikon.payload(wurzel);
    if (nutzlast && Array.isArray(nutzlast.questions)) {
      return Array.isArray(nutzlast.groups) ? nutzlast : nutzlast.questions;
    }
    return window.skr.componentData ? window.skr.componentData(wurzel) : null;
  }

  /* Jeder Text kommt als HTML; das Skript macht daraus Knoten zum Klonen. Eine Antwort aus
     einem einzigen Absatz zählt ohne ihr `<p>`. Aus dem Pool trägt die Frage ihr Thema
     (`subject`) – für die Auswahl. */
  function lesen(fragen) {
    return (Array.isArray(fragen) ? fragen : []).map(function (f) {
      return {
        content: dom.nodes(f.question),
        note: dom.trimmed(f.note),
        answers: (Array.isArray(f.answers) ? f.answers : []).map(function (a) {
          return { content: dom.inline(a.text), reason: dom.trimmed(a.reason), correct: a.correct === true };
        }),
        subject: f.subject
      };
    }).filter(function (f) { return f.answers.length; });
  }

  /* --- Ein Wissens-Check ----------------------------------------------------
     `nummer` zählt die Checks mit Fragen und macht Kennungen eindeutig; `index` ist die Stelle
     unter allen Rahmen der Seite und steht im Schlüssel, wenn der Rahmen keine `id` hat. */
  function Quiz(wurzel, index, nummer, daten, fragen) {
    this.root = wurzel;
    this.pool = pool.is(daten) ? daten : null;
    /* Hat die Person den Check schon bedient? Erst dann wandert der Fokus mit. */
    this.started = false;
    var stelle = location.pathname + ":" + (wurzel.id || index);
    this.choice = this.pool ? this.buildChoice("skr-didaktikon:quiz-selection:" + stelle) : null;
    this.state = didaktikon.quizState({
      questions: fragen, data: daten, storage: window.skr.storage,
      key: "skr-didaktikon:quiz:" + stelle, pool: this.pool ? this.buildPool(fragen) : null
    });
    var trainer = document.body.getAttribute("data-skr-audience") === "trainer";
    this.view = didaktikon.quizView({ id: "skr-didaktikon-quiz-question-" + nummer, trainer: trainer, print: !!this.pool });
    this.trainer = trainer ? didaktikon.quizTrainer({
      id: (wurzel.id || "skr-didaktikon-quiz-" + nummer) + "-overview",
      state: this.state, ui: this.view.ui, onJump: this.jump.bind(this)
    }) : null;
    this.view.mount(wurzel, this.choice && this.choice.element, this.trainer ? [this.trainer.bar, this.trainer.overview] : []);
    this.connect();
    this.begin();
  }

  /* --- Aus dem Pool (#622) --------------------------------------------------
     Die Auswahl über dem Check, aufklappbar: Themen zum Anhaken, gruppiert nach Kategorie
     (`pool.choice`, payload.js). Jede Änderung zieht neu und beginnt den Check von vorn. Die Wahl bleibt im
     Browser, je Check. */
  Quiz.prototype.buildChoice = function (schluessel) {
    var self = this;
    return pool.choice(this.pool, {
      prefix: "skr-didaktikon-quiz", kind: "quiz", button: "skr-didaktikon-quiz__reset", key: schluessel,
      /* LÄUFT EIN DURCHGANG – mindestens eine Frage beantwortet –, fragt die Auswahl vor dem
         Neuziehen nach, wie „Neu beginnen“. Sonst zieht sie sofort. */
      ask: function () { return self.state.hasAnswers() ? self.askRestart() : true; },
      onChange: function () {
        /* Neu gezogen hat die Person mit der Auswahl – der Fokus bleibt bei ihr. */
        var war = self.started;
        self.started = false;
        self.start(true);
        self.started = war;
      }
    });
  };

  /* Was der Zustand vom Pool braucht: `count` Fragen aus der Auswahl, höchstens so viele, wie
     sie hergibt (payload.js). */
  Quiz.prototype.buildPool = function (fragen) {
    var auswahl = this.choice, anzahl = this.pool.count;
    return {
      count: anzahl,
      draw: function () { return pool.draw(fragen, auswahl.selection(), anzahl); },
      available: function () { return pool.available(fragen, auswahl.selection()); },
      matches: function (frage) { return pool.matches(frage, auswahl.selection()); }
    };
  };

  /* Gibt die Auswahl weniger her als vorgesehen oder nichts, sagt es ein Hinweis darunter;
     `angesagt`: nach einer Änderung der Auswahl meldet er auch, dass neu gezogen ist. */
  Quiz.prototype.notePool = function (angesagt) {
    if (!this.pool) { return; }
    var da = this.state.pool.available();
    if (!da) { this.choice.note(T("quizPoolEmpty")); this.choice.open(); }
    else if (da < this.pool.count) { this.choice.note(T("quizPoolFew", { available: da, count: this.pool.count })); }
    else { this.choice.note(angesagt ? T("quizPoolDrawn") : ""); }
  };

  /* --- Der Ablauf ----------------------------------------------------------- */

  /* ERST JETZT die Klasse setzen - sie blendet den Rückfall aus und die Bedienung
     ein. Bricht davor etwas ab, bleibt der Rückfall stehen; nie eine halbe
     Oberfläche. Aus dem Pool trägt der Rahmen `--pool`: Dann blendet das Stylesheet jeden
     Rückfall aus, gleich welches Markup der Bau dafür setzt – es gibt nur die Bedienung. */
  Quiz.prototype.begin = function () {
    if (this.pool) { this.root.classList.add("skr-didaktikon-quiz--pool"); }
    this.root.classList.add("skr-didaktikon-quiz--ready");
    if (this.state.restore()) { this.resume(); } else { this.start(); }
  };

  Quiz.prototype.start = function (angesagt) {
    this.state.start();
    this.notePool(angesagt);
    this.showRun();
    if (this.trainer) { this.trainer.close(); }
    if (!this.state.questions.length) { this.view.showEmpty(); return; }
    this.view.showCard();
    this.show();
  };

  /* Den gespeicherten Stand zeigen – ohne Fokus zu bewegen: Neu geladen hat
     der Browser, nicht die Person. */
  Quiz.prototype.resume = function () {
    var fertig = this.state.finished;
    this.notePool(false);
    this.showRun();
    this.view.showCard();
    this.show();
    if (fertig) { this.finish(true); }
  };

  /* Was je Durchgang einmal entsteht. */
  Quiz.prototype.showRun = function () {
    if (this.trainer) { this.trainer.showJump(); }
    this.view.showPrint(this.state);
  };

  Quiz.prototype.show = function () {
    var gewaehlt = this.state.chosen[this.state.current];
    this.view.showQuestion(this.state);
    this.connectCards();
    /* DER FOKUS MUSS MITKOMMEN. „Weiter“ blendet sich nach dem Klick aus - wer
       mit der Tastatur arbeitet, stünde danach mit dem Fokus im Nichts (beim
       `body`) und müsste sich von vorn durch die Seite tabben. Die Frage nimmt
       ihn auf; zugleich liest eine Vorlesehilfe damit die neue Frage vor.
       NICHT beim ersten Aufbau: Dort hat noch niemand etwas bedient, und ein
       Sprung in die Seite beim bloßen Laden wäre eine Entführung. */
    if (this.started) { this.view.question.focus(); }
    /* EINE BEANTWORTETE FRAGE BLEIBT BEANTWORTET – nach dem Neuladen wie nach einem
       Sprung zurück: Sie zeigt ihre Antwort, statt ein zweites Mal zu zählen. */
    if (gewaehlt != null) { this.view.showAnswer(this.state, gewaehlt); }
    if (this.trainer) { this.trainer.mark(this.state.current); }
    this.view.showReset(this.state);
  };

  Quiz.prototype.answer = function (index) {
    this.state.answer(index);
    this.view.showAnswer(this.state, index);
    this.view.next.focus();
    this.view.showReset(this.state);
  };

  Quiz.prototype.next = function () {
    this.started = true;
    if (this.state.isLast()) { this.finish(); return; }
    this.state.goTo(this.state.current + 1);
    this.show();
  };

  Quiz.prototype.jump = function (index) {
    if (this.trainer) { this.trainer.close(); }
    this.started = true;
    this.state.goTo(index);
    this.view.showCard();
    this.show();
  };

  /* `still`: beim Wiederherstellen – ohne Fokus. Sonst wandert er auch hier mit: Die Karte ist
     weg, die Auswertung neu. */
  Quiz.prototype.finish = function (still) {
    this.state.finish();
    this.view.showResult(this.state);
    if (!still) { this.view.resultTitle.focus(); }
    if (this.trainer) { this.trainer.mark(-1); }
    this.view.showReset(this.state);
  };

  /* --- Die Eingaben --------------------------------------------------------- */

  Quiz.prototype.connect = function () {
    var self = this, view = this.view;
    view.next.addEventListener("click", function () { self.next(); });
    /* „Noch einmal“ nach der Auswertung ist schon die Entscheidung – ohne Rückfrage. */
    view.again.addEventListener("click", function () { self.started = true; self.start(); });
    view.reset.addEventListener("click", function () {
      self.askRestart().then(function (ja) {
        if (!ja) { return; }
        self.started = true;
        self.start();
        view.question.focus();
      });
    });
    document.addEventListener("skr-highlight-ready", function () { view.highlight(); });
  };

  /* „Neu beginnen“ mitten im Check fragt nach: Die Antworten wären weg. Dieselbe Rückfrage
     stellt die Auswahl aus dem Pool, bevor sie einen laufenden Durchgang neu zieht. */
  Quiz.prototype.askRestart = function () {
    return dom.confirm(T("quizRestartTitle"), T(this.pool ? "quizRestartPoolText" : "quizRestartText"), T("quizRestart"));
  };

  Quiz.prototype.connectCards = function () {
    var self = this;
    this.view.cards().forEach(function (karte, i, karten) {
      karte.addEventListener("click", function () {
        if (karte.getAttribute("aria-disabled") !== "true") { self.answer(i); }
      });
      karte.addEventListener("keydown", function (ev) { tasten(ev, karten, i); });
    });
  };

  /* Die Tasten einer Auswahl-Karte, wie in einer Gruppe von Radioknöpfen: Tab erreicht die
     Gruppe, Pfeile, Pos1 und Ende wandern in ihr, Leertaste und Enter wählen. Der Fokus folgt,
     nur die Karte mit Fokus ist per Tab erreichbar. */
  function tasten(ev, karten, i) {
    var ziel = null;
    if (ev.key === "ArrowDown" || ev.key === "ArrowRight") { ziel = karten[(i + 1) % karten.length]; }
    else if (ev.key === "ArrowUp" || ev.key === "ArrowLeft") { ziel = karten[(i - 1 + karten.length) % karten.length]; }
    else if (ev.key === "Home") { ziel = karten[0]; }
    else if (ev.key === "End") { ziel = karten[karten.length - 1]; }
    else if (ev.key === " " || ev.key === "Enter") { ev.preventDefault(); karten[i].click(); return; }
    if (!ziel) { return; }
    ev.preventDefault();
    karten.forEach(function (k) { k.tabIndex = k === ziel ? 0 : -1; });
    ziel.focus();
  }

  var nummer = 0;
  document.querySelectorAll(".skr-didaktikon-quiz").forEach(function (wurzel, index) {
    /* NICHT GEZOGEN (#622): Ein Baustein aus dem Pool, den der Bau nicht ziehen konnte, trägt
       `data-skr-didaktikon-undrawn` und nur einen Hinweis, keine Daten – er bleibt, wie er ist. */
    if (wurzel.hasAttribute("data-skr-didaktikon-undrawn")) { return; }
    var daten = datenVon(wurzel);
    var fragen = lesen(pool.is(daten) ? daten.questions : daten);
    if (fragen.length) { new Quiz(wurzel, index, ++nummer, daten, fragen); }
  });
})();
