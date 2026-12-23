/* DER UMSCHALTER DER ANSICHTEN auf der Startseite einer Schulung (#587, für Lernende #640):
   für Trainer:innen „Themen (Trainer)“ und „Übungen und Material (Lernende)“, für Lernende
   „Themen“ und „Übungen und Material“. Der Bau schreibt beide Ansichten untereinander
   (slots/training/content.after.mjs), jede mit Überschrift – so bleibt die Seite ohne Skript und im
   Druck vollständig. Dieses Skript macht daraus eine Pille mit zwei Segmenten, zeigt die gewählte
   Ansicht und meldet beide bei `skr.state` an: `#/?open=subjects` bzw. `#/?open=materials` wählt sie,
   die Zurück-Taste und ein Verweis wie `#/?open=subjects,day-«n»,subject-«id»` funktionieren. Pfeiltasten,
   Pos1 und Ende wechseln wie bei Reitern. Keine Klassen des Kerns – nur eigene und `skr.state`. */
(function () {
  "use strict";
  function setup(box) {
    var views = Array.prototype.slice.call(box.querySelectorAll(":scope > .skr-didaktikon-views__view"));
    if (views.length < 2) return;
    var current = views[0].id;
    var bar = document.createElement("div");
    bar.className = "skr-didaktikon-views__switch";
    bar.setAttribute("role", "tablist");
    if (box.getAttribute("data-label")) bar.setAttribute("aria-label", box.getAttribute("data-label"));
    var buttons = views.map(function (view) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "skr-didaktikon-views__option";
      b.id = view.id + "-switch";
      b.setAttribute("role", "tab");
      b.setAttribute("aria-controls", view.id);
      b.textContent = view.getAttribute("data-label") || view.id;
      view.setAttribute("role", "tabpanel");
      view.setAttribute("aria-labelledby", b.id);
      b.addEventListener("click", function () { show(view.id, true); });
      b.addEventListener("keydown", function (e) {
        var i = views.indexOf(view);
        var next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? views.length - 1 : null;
        if (next === null) return;
        e.preventDefault();
        var target = views[(next + views.length) % views.length];
        show(target.id, true);
        buttons[views.indexOf(target)].focus();
      });
      bar.appendChild(b);
      return b;
    });
    function show(id, byUser) {
      current = id;
      views.forEach(function (view, i) {
        var on = view.id === id;
        view.hidden = !on;
        buttons[i].setAttribute("aria-selected", on ? "true" : "false");
        buttons[i].tabIndex = on ? 0 : -1;
      });
      if (byUser && window.skr && window.skr.state) window.skr.state.update();
    }
    box.insertBefore(bar, box.firstChild);
    box.classList.add("skr-didaktikon-views--enhanced");
    show(current, false);
    if (window.skr && window.skr.state && typeof window.skr.state.openable === "function") {
      views.forEach(function (view) {
        window.skr.state.openable({
          id: view.id,
          el: view,
          exclusive: true,
          isOpen: function () { return current === view.id; },
          set: function (opened) { if (opened) show(view.id, false); }
        });
      });
    }
  }
  function init() { document.querySelectorAll(".skr-didaktikon-views").forEach(setup); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
