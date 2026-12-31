'use strict';
/* Admin login box */
(function () {
  App.adminLogin = function (main, out, note, load) {
    var el = App.el;
    out.hidden = true;
    var u = el('input', { id: 'u', autocomplete: 'username' }), p = el('input', { id: 'p', type: 'password', autocomplete: 'current-password' }), err = el('p', { class: 'err', role: 'alert', hidden: !note, text: note || '' }), b = el('button', { class: 'btn full', type: 'submit', text: 'Log in' });
    App.fill(main, [el('form', { class: 'sheet enter', style: 'max-width:440px;margin:auto', onsubmit: function (e) {
      e.preventDefault(); App.busy(b, true, 'Logging in…');
      App.call('adminEnter', { username: u.value, password: p.value }).then(function (r) { App.signIn(r.token); load(); }).catch(function (x) { err.textContent = x.message; err.hidden = false; App.busy(b, false); });
    } }, [el('h2', { text: 'Admin login' }), el('div', { class: 'field' }, [el('label', { for: 'u', text: 'Username' }), u]), el('div', { class: 'field' }, [el('label', { for: 'p', text: 'Password' }), p]), err, b])]);
  };
})();
