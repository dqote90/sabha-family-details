'use strict';
var App = (function () {
  var token = '', store = '', onLogin = null;

  function el(tag, at, kids) {
    var n = document.createElement(tag);
    Object.keys(at || {}).forEach(function (k) {
      var v = at[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'text') n.textContent = v; else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v); else if (k === 'value') n.value = v; else n.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c || c === 0) n.appendChild(typeof c === 'object' ? c : document.createTextNode(c)); });
    return n;
  }
  function $(id) { return document.getElementById(id); }
  function fill(node, kids) { node.textContent = ''; kids.forEach(function (k) { if (k) node.appendChild(k); }); return node; }
  function toast(t) { var o = document.querySelector('.toast'); if (o) o.remove(); o = el('div', { class: 'toast', role: 'status', text: t }); document.body.appendChild(o); setTimeout(function () { o.remove(); }, 3200); }

  function call(action, data) {
    if (!window.API_URL) return Promise.reject(new Error('This form is not open yet. Please try again later.'));
    var body = Object.assign({ action: action, token: token }, data || {});
    return fetch(window.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); }, function () { throw new Error('No connection. Check your internet and try again.'); })
      .then(function (r) {
        if (r.ok) return r;
        var e = new Error(r.error || 'Please try again.'); e.code = r.code;
        if (r.code === 'login' && onLogin) { signOut(); onLogin(e.message); }
        throw e;
      });
  }
  function session(name, back) { store = name; onLogin = back; try { token = localStorage.getItem(store) || ''; } catch (x) { token = ''; } return !!token; }
  function signIn(t) { token = t; try { localStorage.setItem(store, t); } catch (x) { } }
  function signOut() { token = ''; try { localStorage.removeItem(store); } catch (x) { } }

  function header() {
    var top = document.querySelector('.top'), fit = function () { document.documentElement.style.setProperty('--top', top.offsetHeight + 'px'); };
    fit(); window.addEventListener('resize', fit);
    call('settings').then(function (s) {
      $('heading').textContent = s.heading;
      if (s.support && $('help')) { $('help').href = 'https://wa.me/91' + s.support + '?text=' + encodeURIComponent('I need help with the family details form.'); $('help').hidden = false; }
    }).catch(function () { });
  }
  function busy(btn, on, text) { if (on) { btn.dataset.t = btn.textContent; btn.textContent = text || 'Saving…'; } else btn.textContent = btn.dataset.t; btn.disabled = on; }

  // entry box used by the member and caller pages
  function entry(o) {
    var mob = el('input', { id: 'e-mob', type: 'tel', inputmode: 'numeric', autocomplete: 'tel-national', maxlength: 14, required: true });
    var nm = el('input', { id: 'e-name', type: 'text', autocomplete: 'name', maxlength: 60, required: true });
    var err = el('p', { class: 'err', role: 'alert', hidden: !o.note, text: o.note || '' });
    var btn = el('button', { class: 'btn full', type: 'submit', text: o.button });
    return el('form', { class: 'sheet enter', novalidate: true, onsubmit: function (ev) {
      ev.preventDefault();
      var d = mob.value.replace(/\D/g, '').slice(-10), m = !/^[6-9]\d{9}$/.test(d) ? 'Enter a 10-digit mobile number.' : nm.value.trim().length < 2 ? 'Enter your name.' : '';
      err.hidden = !m; err.textContent = m; if (m) return;
      busy(btn, true, 'Opening…');
      call(o.action, { mobile: d, name: nm.value.trim() }).then(function (r) { signIn(r.token); o.done(r); }).catch(function (x) { err.textContent = x.message; err.hidden = false; busy(btn, false); });
    } }, [
      el('h2', { text: o.title }), el('p', { class: 'lead', text: o.lead }),
      el('div', { class: 'field' }, [el('label', { for: 'e-mob', text: o.mobileLabel || 'Mobile number' }), mob]),
      el('div', { class: 'field' }, [el('label', { for: 'e-name', text: 'Your name' }), nm]), err, btn]);
  }

  return { el: el, $: $, fill: fill, toast: toast, call: call, session: session, signIn: signIn, signOut: signOut, header: header, entry: entry, busy: busy };
})();
