/* =============================================================================
   Skriptorium – Drucken
   -----------------------------------------------------------------------------
   Ein Teil des Seitenskripts (core.js): der Knopf ([data-skr-print]) und das Aufklappen für
   den Ausdruck.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;

  var each = core.each;

  /* --- Drucken-Button -----------------------------------------------------
     Löst den Druckdialog aus. Genutzt im Hero der Visualisierungs-Ansicht: Sie
     hat keine Kopfzeile und keine Sidebar, in der ein Weg zum Ausdruck stecken
     könnte. Ohne JavaScript bleibt der Knopf wirkungslos – wie die
     Kopier-Buttons, deren Funktion ebenfalls am Skript hängt. */
  function initPrintButtons(root) {
    each("[data-skr-print]", root, "print", function (btn) {
      btn.addEventListener("click", function () { window.print(); });
    });
  }

  /* --- Aufklappen für den Ausdruck ------------------------------------------
     Gilt für jedes `<details>` im Inhalt, gleich welcher Baustein es mitbringt, und auch
     ohne dessen Skript. Wer beim Drucken selbst etwas umbaut, meldet es mit
     `skr._core.onPrint(fn)` an und fragt `skr._core.printing()`. */
  var printing = false, printListeners = [];
  function initPrintUnfold() {
    /* FÜR DEN AUSDRUCK AUFKLAPPEN. Das muss hier passieren und lässt sich NICHT
       in print.css lösen: Ein geschlossenes `<details>` verbirgt seinen Inhalt
       über einen Slot im Shadow DOM (`content-visibility`), nicht über ein
       `display: none` an den Kindern – von außen ist das per CSS nicht
       aufzuheben. print.css baut anschließend nur noch Overlay und Panelfläche
       zurück, damit der Inhalt eingebettet in der Seite steht.
       `--screen-only` bleibt zu (und wird in print.css ausgeblendet): Ein
       Ausdruck, der die Musterlösung mitbringt, nimmt der Übung den Sinn.
       Nach dem Druck wird der vorherige Zustand wiederhergestellt. */
    var openedForPrint = [];
    /* EXKLUSIVITAET VORUEBERGEHEND AUFHEBEN. Ein `<details name="…">` schließt
       beim Öffnen seine Geschwister - das ist am Bildschirm der Zweck und beim
       Drucken der Fehler: Die Schleife unten öffnet reihum und ließe am Ende
       GENAU EINEN Reiter offen, der Rest wäre auf dem Papier verschwunden.
       Der Name wird deshalb kurz entfernt und danach zurückgesetzt. */
    var namesRemembered = [];
    function nameOff() {
      namesRemembered = [];
      document.querySelectorAll(
        "details.skr-tabs__panel[name], details.skr-walkthrough__line[name], details.skr-fold[name]"
      ).forEach(function (d) {
        namesRemembered.push([d, d.getAttribute("name")]);
        d.removeAttribute("name");
      });
    }
    function nameOn() {
      namesRemembered.forEach(function (e) { e[0].setAttribute("name", e[1]); });
      namesRemembered = [];
    }
    /* WIEDEREINTRITTSFEST (A-005 aus training-concept-container-technologies):
       Beide Wege sind unbedingt registriert - `beforeprint` UND der Wechsel des
       Media-Query. `beforePrint` lief damit ZWEIMAL, und beim zweiten Lauf fand es
       nichts mehr vor: kein Reiter trug noch einen Namen, keiner war noch zu. Die
       beiden Merklisten wurden dabei mit LEEREN Listen überschrieben, und
       `afterPrint` stellte danach nichts wieder her.

       Die Folge reichte weit über den Druck hinaus: Ohne ihr `name`-Attribut
       verlieren die Reiter ihre Gruppierung dauerhaft - bis zum Neuladen. Wer
       danach einen Reiter anklickte, bekam den neuen Inhalt ZUSAETZLICH zu allen
       vorher geöffneten. Aus dem Reiterstreifen wurde eine wachsende Liste.

       Ein Flag statt zweier Wächter: Der Druckzustand ist EINER, und beide
       Merklisten hängen daran. */
    function beforePrint() {
      if (printing) { return; }
      printing = true;
      nameOff();
      openedForPrint = [];
      document.querySelectorAll(
        "details.skr-reveal, details.skr-tabs__panel, " +
        "details.skr-walkthrough__line, details.skr-fold"
      ).forEach(function (d) {
        if (d.classList.contains("skr-reveal--screen-only")) return;
        if (d.open) return;
        d.open = true;
        openedForPrint.push(d);
      });
      printListeners.forEach(function (fn) { fn(); });
    }
    function afterPrint() {
      if (!printing) { return; }
      printing = false;
      openedForPrint.forEach(function (d) { d.open = false; });
      openedForPrint = [];
      printListeners.forEach(function (fn) { fn(); });
      /* Erst schließen, dann die Namen zurück: Andersherum schlösse der
         Browser beim Setzen des Namens selbst Geschwister und der Zustand von
         vor dem Druck wäre nicht wiederhergestellt, sondern geraten. */
      nameOn();
    }
    window.addEventListener("beforeprint", beforePrint);
    window.addEventListener("afterprint", afterPrint);
    /* Älteres Safari kennt beforeprint/afterprint nicht, wohl aber den
       Medienwechsel. */
    if (window.matchMedia) {
      var mq = window.matchMedia("print");
      var onChange = function (e) { if (e.matches) { beforePrint(); } else { afterPrint(); } };
      if (mq.addEventListener) { mq.addEventListener("change", onChange); }
      else if (mq.addListener) { mq.addListener(onChange); }
    }
  }

  Object.assign(core, {
    initPrintButtons: initPrintButtons, initPrintUnfold: initPrintUnfold,
    onPrint: function (fn) { printListeners.push(fn); },
    printing: function () { return printing; }
  });
})();
