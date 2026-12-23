/* =============================================================================
   Wissens-Check: die Ansicht für Trainer:innen (#361) –
   `skr.ext.didaktikon.quizTrainer(optionen)`
   -----------------------------------------------------------------------------
   NUR IM BAU FÜR TRAINER:INNEN legt quiz.js sie an: eine Leiste mit den Nummern der Fragen –
   ein Klick springt zur Frage, etwa um sie im Kurs gemeinsam zu besprechen – und „Alle
   Fragen“: die Fragen untereinander, samt Lösung und Begründungen. Lernende sehen den Check
   unverändert: Springen höbe den Gang durch die Fragen auf, die Übersicht verriete die Lösung.

     optionen.id        Kennung der Übersicht, zugleich ihr Name in der Adresse
     optionen.state     der Zustand (quiz-state.js), nur gelesen
     optionen.ui        die Bedienung – trägt `--overview`, solange die Übersicht offen ist
     optionen.onJump    (index) – zu einer Frage springen
   ============================================================================= */
(function () {
  "use strict";
  var ctx = null;
  var dom = window.skr.ext.didaktikon.dom;
  var parts = window.skr.ext.didaktikon.quizParts;
  function T(schluessel, werte) { return ctx.text(schluessel, werte); }

  function Trainer(optionen) {
    this.state = optionen.state;
    this.ui = optionen.ui;
    this.onJump = optionen.onJump;
    this.open = false;
    this.buildBar();
    this.overview = parts.hook(dom.element("div", "skr-didaktikon-quiz__overview"), "overview");
    this.overview.id = optionen.id;
    this.overview.hidden = true;
    this.toggle.setAttribute("aria-controls", optionen.id);
    this.connectAddress();
  }

  /* DIE LEISTE IST EIN TRAINERHINWEIS ALS BOX (`--box`): Studentenhut und Rand wie jeder
     Hinweis, den nur Trainer:innen sehen. Sein Stylesheet lädt extension.yml mit; sein
     Skript lässt eine Box stehen, wie sie ist. */
  Trainer.prototype.buildBar = function () {
    var self = this;
    this.bar = parts.hook(dom.element("div", "skr-didaktikon-trainer-note skr-didaktikon-trainer-note--box skr-didaktikon-quiz__trainer"), "trainer");
    this.bar.setAttribute("role", "group");
    this.bar.setAttribute("aria-label", T("quizTrainerOnly"));
    this.jump = parts.hook(dom.element("div", "skr-didaktikon-quiz__jump"), "jump");
    this.jump.setAttribute("role", "group");
    this.jump.setAttribute("aria-label", T("quizJump"));
    this.toggle = parts.hook(dom.button("skr-didaktikon-quiz__reset", T("quizOverview")), "overview-toggle");
    this.toggle.setAttribute("aria-expanded", "false");
    this.toggle.addEventListener("click", function () { self.show(!self.open); });
    this.bar.appendChild(this.jump);
    this.bar.appendChild(this.toggle);
  };

  /* „ALLE FRAGEN“ STEHT IN DER ADRESSE (`#/?open=«id des Checks»-overview`): Neu geladen
     oder als Verweis geteilt, öffnet die Seite wieder die Übersicht – etwa am Beamer.
     Wie jedes Auf und Zu über `skr.state`, das EINE Fragment der Seite gehört allen
     Bausteinen. Der Fortschritt bleibt im Browser (quiz-state.js), nicht in der Adresse. */
  Trainer.prototype.connectAddress = function () {
    var self = this;
    if (!window.skr.state) { return; }
    window.skr.state.openable({
      id: this.overview.id,
      isOpen: function () { return self.open; },
      set: function (an) { if (an !== self.open) { self.show(an, true); } }
    });
  };

  function stelle(state, index) { return T("quizQuestionOf", { current: index + 1, total: state.questions.length }); }

  /* Die Leiste hat je Frage des Durchgangs einen Knopf. */
  Trainer.prototype.showJump = function () {
    var self = this;
    this.jump.textContent = "";
    this.state.questions.forEach(function (f, i) {
      var knopf = dom.button("skr-didaktikon-quiz__jump-item", String(i + 1));
      knopf.setAttribute("aria-label", stelle(self.state, i));
      knopf.addEventListener("click", function () { self.onJump(i); });
      self.jump.appendChild(knopf);
    });
    this.toggle.hidden = !this.state.questions.length;
  };

  /* Die aktuelle Frage in der Leiste; nach der Auswertung keine (`-1`). */
  Trainer.prototype.mark = function (index) {
    Array.prototype.slice.call(this.jump.children).forEach(function (k, i) {
      if (i === index) { k.setAttribute("aria-current", "step"); } else { k.removeAttribute("aria-current"); }
    });
  };

  /* Die Übersicht tritt an die Stelle von Karte und Auswertung; geschlossen ist alles
     wie vorher. `ausAdresse`: hergestellt aus der Adresse – die steht dann schon. */
  Trainer.prototype.show = function (an, ausAdresse) {
    this.open = an;
    this.overview.textContent = "";
    if (an) { this.buildOverview(); }
    this.overview.hidden = !an;
    this.ui.classList.toggle("skr-didaktikon-quiz__ui--overview", an);
    this.toggle.setAttribute("aria-expanded", String(an));
    this.toggle.textContent = an ? T("quizOverviewClose") : T("quizOverview");
    if (!ausAdresse && window.skr.state) { window.skr.state.update(); }
  };

  Trainer.prototype.close = function () { if (this.open) { this.show(false); } };

  /* DIE ÜBERSICHT wird bei jedem Öffnen neu gebaut – in der Reihenfolge der Antworten, die
     der Check gerade zeigt: Die Buchstaben stimmen mit dem überein, was alle sehen. */
  Trainer.prototype.buildOverview = function () {
    var ol = dom.element("ol", "skr-didaktikon-quiz__overview-list");
    this.state.order.forEach(function (eintrag, i) { ol.appendChild(this.overviewItem(eintrag, i)); }, this);
    this.overview.appendChild(ol);
    dom.added(this.overview);
  };

  /* Jede Frage eine Karte wie im Check: Vier Fragen sehen aus wie vier Checks. */
  Trainer.prototype.overviewItem = function (eintrag, index) {
    var self = this;
    var li = dom.element("li", "skr-didaktikon-quiz__overview-item");
    li.appendChild(parts.paragraph(stelle(this.state, index), "skr-didaktikon-quiz__overview-counter"));
    dom.insert(li.appendChild(dom.element("div", "skr-didaktikon-quiz__question")), eintrag.question.content);
    var ul = li.appendChild(dom.element("ul", "skr-didaktikon-quiz__overview-answers"));
    eintrag.answers.forEach(function (a, j) { ul.appendChild(antwort(a, j)); });
    if (eintrag.question.note.length) { li.appendChild(parts.note(eintrag.question.note)); }
    var hin = dom.button("skr-didaktikon-quiz__reset", T("quizOverviewGoTo"));
    hin.setAttribute("aria-label", T("quizOverviewGoTo") + ": " + stelle(this.state, index));
    hin.addEventListener("click", function () { self.onJump(index); });
    li.appendChild(hin);
    return li;
  };

  /* Die richtige Antwort trägt ein Wort, nicht nur eine Farbe. */
  function antwort(a, index) {
    var li = dom.element("li", "skr-didaktikon-quiz__overview-answer" + (a.correct ? " skr-didaktikon-quiz__overview-answer--correct" : ""));
    li.appendChild(parts.marker(index));
    dom.insert(li, a.content);
    if (a.correct) {
      li.appendChild(dom.element("strong", "skr-didaktikon-quiz__overview-correct")).textContent = " " + T("quizOverviewCorrect");
    }
    if (a.reason.length) {
      li.appendChild(dom.insert(dom.element("div", "skr-didaktikon-quiz__overview-reason"), a.reason));
    }
    return li;
  }

  window.skr.ext.register("didaktikon", function (c) {
    ctx = c;
    return { quizTrainer: function (optionen) { return new Trainer(optionen); } };
  });
})();
