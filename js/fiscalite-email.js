/* Formulaires email du module Fiscalité (checklist, rappel, liste d'attente du guide).
   Même mécanisme que le quiz et l'audit : envoi à Formspree, avec une source pour segmenter.
   Pour passer à Systeme.io plus tard, remplacer le bloc .fx-email-form par le script fourni par Systeme.io. */
(function () {
  'use strict';
  var URL_FORMSPREE = 'https://formspree.io/f/mvznqwpd';
  document.addEventListener('submit', function (e) {
    var f = e.target.closest && e.target.closest('.fx-email-form');
    if (!f) return;
    e.preventDefault();
    var email = f.querySelector('input[type=email]').value.trim();
    var msg = f.querySelector('.fx-email-msg');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = 'Vérifie ton adresse email.'; return; }
    var btn = f.querySelector('button'); btn.disabled = true;
    fetch(URL_FORMSPREE, {
      method: 'POST',
      headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email, source: f.getAttribute('data-source') || 'fiscalite', page: location.pathname })
    }).then(function (r) {
      if (!r.ok) throw new Error();
      f.innerHTML = '<p class="fx-email-ok">' + (f.getAttribute('data-merci') || 'C\'est noté, merci ! Je t\'écris au bon moment.') + '</p>';
      if (window.gtag) window.gtag('event', 'capture_email', { source: f.getAttribute('data-source') });
    }).catch(function () {
      btn.disabled = false; msg.textContent = 'L\'envoi n\'a pas fonctionné. Réessaie dans un instant.';
    });
  });
})();
