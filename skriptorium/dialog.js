/* =============================================================================
   Skriptorium – Auswahldialog (`skr.dialog`)
   -----------------------------------------------------------------------------
   Ein Teil des Seitenskripts (core.js), für Seiten und Extensions.
   ============================================================================= */
(function () {
  "use strict";

  var skr = window.skr, core = skr && skr._core;
  if (!core) return;

  var toSkr = core.toSkr;
  var T = core.texts({ de: { cancel: "Abbrechen" }, en: { cancel: "Cancel" } });

  /* --- Auswahldialog (#394) ------------------------------------------------
     EINE FRAGE, MEHRERE ANTWORTEN – modal, wie das QR-Popup: Titel, Text, Knöpfe.
     Für Bausteine, die vor einem folgenreichen Schritt nachfragen („Wirklich neu
     beginnen?“). Escape, „Abbrechen“ und ein Klick daneben brechen ab; der Fokus
     steht zuerst auf „Abbrechen“ – der harmlose Ausgang – und kehrt danach zurück.

       skr.dialog.choose({ title, text, choices: [{ label, value, primary }],
                                 cancel }) → Promise mit `value` oder `null`

     Gestaltet in site.css (`skr-dialog`); keine Autorenkomponente. */
  var dialogCounter = 0;
  var Dialog = {
    choose: function (o) {
      o = o || {};
      return new Promise(function (finished) {
        var id = "skr-dialog-" + (++dialogCounter);
        var d = document.createElement("dialog");
        d.className = "skr-dialog";
        d.setAttribute("aria-labelledby", id + "-titel");
        var h = document.createElement("h2");
        h.className = "skr-dialog__title";
        h.id = id + "-titel";
        h.textContent = o.title || "";
        d.appendChild(h);
        if (o.text) {
          var p = document.createElement("p");
          p.className = "skr-dialog__text";
          p.id = id + "-text";
          p.textContent = o.text;
          d.setAttribute("aria-describedby", p.id);
          d.appendChild(p);
        }
        var bar = document.createElement("div");
        bar.className = "skr-dialog__actions";
        var trigger = document.activeElement, done = false;
        function close(value) {
          if (done) return;
          done = true;
          if (d.open) d.close();
          d.remove();
          if (trigger && trigger.focus && document.contains(trigger)) trigger.focus();
          finished(value);
        }
        function button(text, cls, value) {
          var b = document.createElement("button");
          b.type = "button";
          b.className = "skr-btn " + cls;
          b.textContent = text;
          b.addEventListener("click", function () { close(value); });
          bar.appendChild(b);
          return b;
        }
        var cancel = button(o.cancel || T.cancel, "skr-btn--ghost", null);
        (o.choices || []).forEach(function (c) {
          button(c.label, c.primary ? "skr-btn--primary" : "skr-btn--ghost", c.value);
        });
        d.appendChild(bar);
        d.addEventListener("cancel", function (e) { e.preventDefault(); close(null); });
        d.addEventListener("click", function (e) {
          if (e.target !== d) return;
          var r = d.getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close(null);
        });
        document.body.appendChild(d);
        d.showModal();
        cancel.focus();
      });
    }
  };
  toSkr("dialog", Dialog);
})();
