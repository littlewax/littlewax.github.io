/* The list of languages closes by itself. */
(function () {
  var d = document.querySelector('.lang'); if (d) { document.addEventListener('click', function (e) { if (d.open && !d.contains(e.target)) d.open = false; }); document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && d.open) { d.open = false; d.querySelector('summary').focus(); } }); }
})();
/* The letter to us. The receiver's answer cannot be read from here (no-cors), so "sent" means: it left this device. */
(function () {
  var f = document.getElementById('contact'); if (!f || !window.fetch || !window.URLSearchParams) return;
  var line = f.querySelector('.state'), message = f.elements.message, email = f.elements.email, busy = false;
  f.noValidate = true;
  function say(state, field) {
    f.dataset.state = state; f.dispatchEvent(new CustomEvent('letter', { bubbles: true, detail: state })); line.textContent = state ? line.dataset[state] : '';
    [message, email].forEach(function (q) { if (q === field) q.setAttribute('aria-invalid', 'true'); else q.removeAttribute('aria-invalid'); });
    if (field) field.focus();
  }
  f.addEventListener('input', function () { if (!busy && f.dataset.state) say(''); });
  f.addEventListener('submit', function (e) {
    e.preventDefault(); if (busy) return;
    if (f.elements.website.value) { f.reset(); say('sent'); return; }
    if (!message.value.trim()) { say('empty', message); return; }
    var to = email.value.trim(); if (to && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) { say('bademail', email); return; }
    var body = new URLSearchParams(), stop = window.AbortController ? new AbortController() : null, t = setTimeout(function () { if (stop) stop.abort(); }, 30000);
    ['message', 'email', 'name', 'website', 'page'].forEach(function (k) { body.set(k, f.elements[k].value); });
    busy = true; f.setAttribute('aria-busy', 'true'); say('sending');
    /* no address yet (contact_endpoint in config.json is empty): nothing was sent, and the page says so */
    var there = f.getAttribute('action'), go = there ? fetch(there, { method: 'POST', mode: 'no-cors', credentials: 'omit', body: body, signal: stop ? stop.signal : undefined }) : Promise.reject();
    go.then(function () { f.reset(); say('sent'); }, function () { say('failed'); }).then(function () { clearTimeout(t); busy = false; f.removeAttribute('aria-busy'); });
  });
})();
