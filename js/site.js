/* Cycle Breaker Initiative — site behaviour.
   No dependencies, no build step. Everything degrades without JS. */
(function () {
  'use strict';

  /* ─────────────────────────────────────────────────────────────
     THE ONE PLACE THE FORM ENDPOINT IS CONFIGURED.
     Replace YOUR_FORM_ID with the real Formspree id. The same string also
     appears in each form's action="" attribute so the forms still work with
     JavaScript disabled — a project-wide find-and-replace of YOUR_FORM_ID
     updates every copy at once, and check-integrity.mjs verifies they match.
     The "still a placeholder?" check just below is deliberately assembled
     from parts at runtime so that same find-and-replace cannot rewrite it.
     ───────────────────────────────────────────────────────────── */
  var FORM_ENDPOINT = 'https://formspree.io/f/YOUR_FORM_ID';

  // Assembled from parts at runtime so the project-wide find-and-replace of the
  // placeholder described above cannot rewrite this sentinel too. If it could,
  // the "not connected" branch below would fire forever once the endpoint was
  // set correctly, and no form would ever submit.
  var PLACEHOLDER_ID = ['YOUR', 'FORM', 'ID'].join('_');

  /* ─── Mobile navigation ─── */
  var toggle = document.querySelector('.masthead__toggle');
  var nav = document.getElementById('site-nav');

  if (toggle && nav) {
    var setNav = function (open) {
      nav.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
    };

    toggle.addEventListener('click', function () {
      setNav(toggle.getAttribute('aria-expanded') !== 'true');
    });

    document.addEventListener('keydown', function (e) {
      // Re-query rather than depend on the modal module's `dialogEl` (module
      // load order) or on the nav module running after it. The inline nav
      // has no overlay of its own, so a keyboard user can leave it expanded
      // and still reach the modal; without this guard, one Escape press
      // fires both this handler's toggle.focus() and the dialog's own
      // Escape-close, stealing focus back to the hamburger instead of
      // leaving it on the capability-modal's opener button. Do not remove
      // this as "redundant" — it is the only thing preventing that collision.
      var modalEl = document.getElementById('capability-modal');
      if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true' &&
          !(modalEl && modalEl.open)) {
        setNav(false);
        toggle.focus();
      }
    });
  }

  /* ─── Modal ─── */
  var dialogEl = document.getElementById('capability-modal');

  if (dialogEl && typeof dialogEl.showModal === 'function') {
    var opener = null;

    var closeModal = function () {
      if (dialogEl.open) dialogEl.close();
      if (opener) opener.focus();
    };

    Array.prototype.forEach.call(document.querySelectorAll('[data-modal-open]'), function (btn) {
      btn.addEventListener('click', function () {
        opener = btn;
        dialogEl.showModal();
      });
    });

    Array.prototype.forEach.call(dialogEl.querySelectorAll('[data-modal-close]'), function (btn) {
      btn.addEventListener('click', closeModal);
    });

    // Fallback for close paths that don't go through closeModal (e.g. Esc,
    // which the native <dialog> also restores focus for on its own). Harmless
    // if focus was already restored above.
    dialogEl.addEventListener('close', function () {
      if (opener) opener.focus();
    });
  }

  /* ─── Forms ─── */
  var MESSAGES = {
    unconfigured:
      'This form is not connected yet. Please email partnerships@cyclebreakerinitiative.com and ' +
      'we will respond right away.',
    offline:
      'We could not reach the server. Check your connection, or email ' +
      'partnerships@cyclebreakerinitiative.com.',
    server:
      'Something went wrong on our end. Please email partnerships@cyclebreakerinitiative.com and ' +
      'we will follow up.',
    sending: 'Sending…'
  };

  function labelFor(field) {
    var override = field.getAttribute('data-error-label');
    if (override) return override;
    var label = field.form.querySelector('label[for="' + field.id + '"]');
    return label ? label.textContent.trim().toLowerCase() : 'this field';
  }

  function setFieldError(field, message) {
    var err = document.getElementById(field.id + '-error');
    if (!err) return;
    if (message) {
      err.textContent = message;
      err.hidden = false;
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-describedby', err.id);
    } else {
      err.hidden = true;
      err.textContent = '';
      field.removeAttribute('aria-invalid');
      field.removeAttribute('aria-describedby');
    }
  }

  function validate(form) {
    var fields = form.querySelectorAll('input[required], textarea[required]');
    var firstBad = null;

    Array.prototype.forEach.call(fields, function (field) {
      var message = '';
      if (!field.value.trim()) {
        message = 'Please enter your ' + labelFor(field) + '.';
      } else if (field.type === 'email' && !field.validity.valid) {
        message = 'Please enter a valid email address.';
      }
      setFieldError(field, message);
      if (message && !firstBad) firstBad = field;
    });

    if (firstBad) firstBad.focus();
    return !firstBad;
  }

  function initForm(form) {
    var status = form.querySelector('.form-status');
    var submit = form.querySelector('button[type="submit"]');
    form.action = FORM_ENDPOINT;

    var say = function (text, state) {
      if (!status) return;
      status.textContent = text;
      if (state) status.setAttribute('data-state', state);
      else status.removeAttribute('data-state');
    };

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (!validate(form)) return;

      if (FORM_ENDPOINT.indexOf(PLACEHOLDER_ID) !== -1) {
        say(MESSAGES.unconfigured, 'error');
        return;
      }

      say(MESSAGES.sending);
      if (submit) submit.disabled = true;

      fetch(FORM_ENDPOINT, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: new FormData(form)
      })
        .then(function (response) {
          if (!response.ok) throw new Error('bad status');
          var done = dialogEl && dialogEl.contains(form)
            ? dialogEl.querySelector('.modal__done')
            : null;
          if (done) {
            form.hidden = true;
            done.hidden = false;
            var heading = done.querySelector('h2');
            if (heading) { heading.setAttribute('tabindex', '-1'); heading.focus(); }
          } else {
            form.reset();
            say('Thank you — your message is on its way.', 'ok');
          }
        })
        .catch(function () {
          say(navigator.onLine ? MESSAGES.server : MESSAGES.offline, 'error');
        })
        .then(function () {
          if (submit) submit.disabled = false;
        });
    });
  }

  Array.prototype.forEach.call(document.querySelectorAll('[data-cbi-form]'), initForm);

  /* ─── Scroll reveals. CSS hides .reveal only when .js is present, so a
         JS failure leaves every section visible rather than blank. ─── */
  var reveals = document.querySelectorAll('.reveal');
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (reveals.length && (reduced || !('IntersectionObserver' in window))) {
    Array.prototype.forEach.call(reveals, function (el) { el.classList.add('is-in'); });
  } else if (reveals.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        io.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.1 });

    Array.prototype.forEach.call(reveals, function (el) { io.observe(el); });
  }
})();
