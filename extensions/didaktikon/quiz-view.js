/* =============================================================================
   Wissens-Check: die Darstellung – `skr.ext.didaktikon.quizView(optionen)`
   -----------------------------------------------------------------------------
   Baut die Bedienung und zeigt den Zustand (quiz-state.js): Leiste, Fortschritt, Karte mit
   Frage und Antworten, Rückmeldung, Auswertung, Druckliste. Ändert den Zustand nie und hört auf
   nichts – die Ereignisse verdrahtet quiz.js. Nur für quiz.js und seine Teile.

     optionen.id        Kennung der Frage, je Check eindeutig
     optionen.trainer   im Bau für Trainer:innen: Hinweise an den Fragen
     optionen.print     mit Druckliste (aus dem Pool)

   Für die Leiste der Trainer:innen (quiz-trainer.js) außerdem `quizParts`: `hook`, `marker`,
   `paragraph`, `note`.
   ============================================================================= */
(function () {
  "use strict";

  /* DIE TEXTE KOMMEN AUS DER ERWEITERUNG (texts/«sprache».yml) – über `ctx.text` in der
     Sprache der Seite, mit Zahlen in ihrem Zahlformat; ein Theme darf sie ändern. */
  var ctx = null;
  var dom = window.skr.ext.didaktikon.dom;
  function T(schluessel, werte) { return ctx.text(schluessel, werte); }

  /* --- Teile, die auch die Ansicht der Trainer:innen nutzt ------------------- */

  /* Ein Element mit seinem Haken `data-skr-didaktikon-quiz-«name»`. */
  function hook(e, name) {
    e.setAttribute("data-skr-didaktikon-quiz-" + name, "");
    return e;
  }

  /* Der Buchstabe einer Antwort. */
  function marker(index) {
    var marke = dom.element("span", "skr-didaktikon-quiz__marker");
    marke.textContent = String.fromCharCode(65 + index);
    return marke;
  }

  function paragraph(text, klasse) {
    var p = dom.element("p", klasse);
    p.textContent = text;
    return p;
  }

  /* Ein Hinweis für Trainer:innen als Box, wie jeder Trainerhinweis. */
  function note(knoten) {
    var box = dom.element("div", "skr-didaktikon-trainer-note skr-didaktikon-trainer-note--box skr-didaktikon-quiz__note");
    box.setAttribute("role", "note");
    box.setAttribute("aria-label", T("quizTrainerOnly"));
    return dom.insert(box, knoten);
  }

  /* --- Die Bedienung bauen --------------------------------------------------
     Rollen und Bezüge: `progressbar` mit Wert, `status` für die Rückmeldung,
     die Antworten eine Gruppe, benannt durch die Frage. Die Kennung ist je Check
     eindeutig – eine Seite kann mehrere tragen. */

  function View(optionen) {
    this.trainer = !!optionen.trainer;
    this.ui = dom.element("div", "skr-didaktikon-quiz__ui");
    this.note = null;
    this.buildBar();
    this.buildProgress();
    this.buildCard(optionen.id);
    this.buildResult();
    this.print = optionen.print ? dom.element("ol", "skr-didaktikon-quiz__print") : null;
  }

  View.prototype.buildBar = function () {
    this.bar = dom.element("div", "skr-didaktikon-quiz__bar");
    this.counter = hook(dom.element("span"), "counter");
    this.score = hook(dom.element("span"), "score");
    this.reset = hook(dom.button("skr-didaktikon-quiz__reset", T("quizRestart")), "reset");
    this.reset.hidden = true;
    [this.counter, this.reset, this.score].forEach(function (e) { this.bar.appendChild(e); }, this);
  };

  View.prototype.buildProgress = function () {
    this.progress = hook(dom.element("div", "skr-didaktikon-quiz__progress"), "bar");
    this.progress.setAttribute("role", "progressbar");
    this.progress.setAttribute("aria-valuemin", "0");
    this.progress.setAttribute("aria-valuemax", "100");
    this.progress.setAttribute("aria-valuenow", "0");
    this.progress.setAttribute("aria-label", T("quizProgress"));
    this.fill = hook(dom.element("div", "skr-didaktikon-quiz__progress-fill"), "progress");
    this.progress.appendChild(this.fill);
  };

  View.prototype.buildCard = function (id) {
    this.card = hook(dom.element("div", "skr-didaktikon-quiz__card"), "card");
    this.question = hook(dom.element("div", "skr-didaktikon-quiz__question"), "question");
    this.question.id = id;
    this.question.setAttribute("tabindex", "-1");
    this.options = hook(dom.element("div", "skr-didaktikon-quiz__options"), "options");
    this.options.setAttribute("role", "radiogroup");
    this.options.setAttribute("aria-labelledby", id);
    this.feedback = hook(dom.element("div", "skr-didaktikon-quiz__feedback"), "feedback");
    this.feedback.setAttribute("role", "status");
    this.feedback.hidden = true;
    this.next = hook(dom.button("skr-didaktikon-quiz__next"), "next");
    this.next.hidden = true;
    [this.question, this.options, this.feedback, this.next].forEach(function (e) { this.card.appendChild(e); }, this);
  };

  View.prototype.buildResult = function () {
    this.result = hook(dom.element("div", "skr-didaktikon-quiz__result"), "result");
    this.result.hidden = true;
    this.resultTitle = hook(dom.element("p", "skr-didaktikon-quiz__result-title"), "result-title");
    this.resultTitle.setAttribute("tabindex", "-1");
    this.resultScore = hook(dom.element("p", "skr-didaktikon-quiz__score"), "result-score");
    this.again = hook(dom.button("skr-didaktikon-quiz__next", T("quizAgain")), "restart");
    [this.resultTitle, this.resultScore, this.again].forEach(function (e) { this.result.appendChild(e); }, this);
  };

  /* In den Rahmen setzen: über dem Check die Auswahl aus dem Pool, vor der Karte die Leiste
     der Trainer:innen mit ihrer Übersicht – was es davon gibt. */
  View.prototype.mount = function (wurzel, auswahl, trainer) {
    [auswahl, this.bar, this.progress].concat(trainer, [this.card, this.result])
      .forEach(function (e) { if (e) { this.ui.appendChild(e); } }, this);
    wurzel.appendChild(this.ui);
    if (this.print) { wurzel.appendChild(this.print); }
  };

  /* --- Den Zustand zeigen --------------------------------------------------- */

  View.prototype.setProgress = function (prozent, text) {
    this.fill.style.width = prozent + "%";
    this.progress.setAttribute("aria-valuenow", String(prozent));
    if (text === undefined) { this.progress.removeAttribute("aria-valuetext"); }
    else { this.progress.setAttribute("aria-valuetext", text); }
  };

  /* „Neu beginnen“ steht nur da, wenn es etwas zu verlieren gibt. */
  View.prototype.showReset = function (state) { this.reset.hidden = !state.hasProgress(); };

  /* Die Karte statt der Auswertung. */
  View.prototype.showCard = function () {
    this.result.hidden = true;
    this.card.hidden = false;
  };

  /* Ohne Fragen – die Auswahl gibt keine her – steht nur die Auswahl mit ihrem Hinweis da. */
  View.prototype.showEmpty = function () {
    this.card.hidden = true;
    this.result.hidden = true;
    this.counter.textContent = "";
    this.score.textContent = "";
    this.setProgress(0);
    this.reset.hidden = true;
  };

  /* Die aktuelle Frage, unbeantwortet. */
  View.prototype.showQuestion = function (state) {
    var eintrag = state.entry();
    this.question.textContent = "";
    dom.insert(this.question, eintrag.question.content);
    this.showNote(eintrag.question.note);
    this.feedback.hidden = true;
    this.feedback.textContent = "";
    this.next.hidden = true;
    this.options.textContent = "";
    eintrag.answers.forEach(function (a, i) { this.options.appendChild(karte(a, i)); }, this);
    dom.added(this.card);

    var stelle = T("quizQuestionOf", { current: state.current + 1, total: state.order.length });
    this.counter.textContent = stelle;
    this.score.textContent = T("quizCorrectCount", { count: state.points });
    this.setProgress(state.percent(), stelle);
  };

  /* Der Hinweis für Trainer:innen steht nur in ihrer Nutzlast – Lernende haben keinen.
     Er steht unter der Frage, nicht in ihr: Die Frage benennt die Antworten
     (`aria-labelledby`), der Hinweis gehört nicht in diesen Namen. */
  View.prototype.showNote = function (knoten) {
    if (this.note) { this.card.removeChild(this.note); this.note = null; }
    if (this.trainer && knoten.length) { this.note = this.card.insertBefore(note(knoten), this.options); }
  };

  /* DIE ANTWORTEN SIND AUSWAHL-KARTEN (`role="radio"`), keine Schaltflächen: Sie dürfen
     Absätze und Codeblöcke tragen. Bedient wie eine Gruppe von Radioknöpfen (quiz.js). */
  function karte(antwort, index) {
    var k = dom.element("div", "skr-didaktikon-quiz__option");
    k.setAttribute("role", "radio");
    k.setAttribute("aria-checked", "false");
    k.tabIndex = index === 0 ? 0 : -1;
    k.appendChild(marker(index));
    return dom.insert(k, antwort.content);
  }

  View.prototype.cards = function () {
    return Array.prototype.slice.call(this.options.querySelectorAll(".skr-didaktikon-quiz__option"));
  };

  /* Die Antwort an der Stelle `index` ist gewählt: Karten sperren, auswerten, erklären. */
  View.prototype.showAnswer = function (state, index) {
    var antworten = state.entry().answers;
    var karten = this.cards();
    karten.forEach(function (k, i) {
      k.setAttribute("aria-disabled", "true");
      k.setAttribute("aria-checked", String(i === index));
      k.tabIndex = i === index ? 0 : -1;
      /* DIE RICHTIGE ANTWORT WIRD IMMER MARKIERT - auch wenn daneben gegriffen
         wurde. Wer nur sieht, dass er falsch lag, lernt nichts. */
      if (antworten[i].correct) { k.classList.add("skr-didaktikon-quiz__option--correct"); }
    });
    if (!antworten[index].correct) { karten[index].classList.add("skr-didaktikon-quiz__option--wrong"); }
    this.showFeedback(antworten, antworten[index]);
    this.score.textContent = T("quizCorrectCount", { count: state.points });
    this.next.hidden = false;
    this.next.textContent = state.isLast() ? T("quizEvaluate") : T("quizNext");
  };

  View.prototype.showFeedback = function (antworten, wahl) {
    this.feedback.textContent = "";
    this.feedback.appendChild(paragraph(wahl.correct ? T("quizCorrect") : T("quizWrong"), "skr-didaktikon-quiz__feedback-head"));
    dom.insert(this.feedback, wahl.reason);
    var richtige = wahl.correct ? null : antworten.filter(function (a) { return a.correct; })[0];
    if (richtige) {
      var p = dom.element("p");
      p.appendChild(dom.element("strong")).textContent = T("quizCorrectWouldBe");
      p.appendChild(document.createTextNode(" "));
      this.feedback.appendChild(dom.insert(p, richtige.content));
      dom.insert(this.feedback, richtige.reason);
    }
    dom.added(this.feedback);
    this.feedback.hidden = false;
  };

  View.prototype.showResult = function (state) {
    var zahlen = { correct: state.points, total: state.order.length };
    this.card.hidden = true;
    this.result.hidden = false;
    this.setProgress(100, T("quizDone"));
    this.counter.textContent = T("quizDone");
    this.score.textContent = T("quizResult", zahlen);
    this.resultTitle.textContent = T("quizDone");
    this.resultScore.textContent = T("quizResultLong", zahlen);
  };

  /* IM DRUCK, AUS DEM POOL: die gezogenen Fragen als Liste ohne Lösung – wie die feste Form
     ihren Rückfall druckt, mit denselben Regeln (quiz.css, `> ol`). Die Antworten stehen in
     der gemischten Reihenfolge des Durchgangs; die Bedienung bleibt im Druck verborgen. Am
     Bildschirm ist die Liste ausgeblendet. */
  View.prototype.showPrint = function (state) {
    if (!this.print) { return; }
    this.print.textContent = "";
    state.order.forEach(function (r) {
      var li = this.print.appendChild(dom.element("li"));
      dom.insert(li, r.question.content);
      var ul = li.appendChild(dom.element("ul"));
      r.answers.forEach(function (a) { dom.insert(ul.appendChild(dom.element("li")), a.content); });
    }, this);
    dom.added(this.print);
  };

  /* Die Hervorhebung lädt als Modul nach; was vorher geklont wurde, färbt sie hier nach. */
  View.prototype.highlight = function () {
    dom.added(this.ui);
    if (this.print) { dom.added(this.print); }
  };

  window.skr.ext.register("didaktikon", function (c) {
    ctx = c;
    return {
      quizView: function (optionen) { return new View(optionen); },
      quizParts: Object.freeze({ hook: hook, marker: marker, paragraph: paragraph, note: note })
    };
  });
})();
