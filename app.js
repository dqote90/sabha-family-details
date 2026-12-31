'use strict';
var App = (function () {
  var CH = {
    gd: ['Male', 'Female'], ms: ['Unmarried', 'Married', 'Widowed', 'Divorced', 'Separated'],
    occ: ['Student', 'Job', 'Business', 'Homemaker', 'Retired', 'Not working', 'Child (not in school)'],
    rel: ['Wife', 'Husband', 'Son', 'Daughter', 'Father', 'Mother']
  };
  var LABEL = { sn: 'Surname', nm: 'Name', np: 'Native place', fh: 'Father / husband name', gd: 'Gender', dob: 'Date of birth', ms: 'Marital status', mob: 'Mobile number', wa: 'WhatsApp number', occ: 'Occupation', biz: 'Company / business name', hs: 'House and building', st: 'Street / landmark', ar: 'Area', pin: 'Pincode', city: 'City' };
  var NEED = ['sn', 'nm', 'np', 'gd', 'dob', 'ms', 'occ'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var uid = 0, token = '', store = '', onLogin = null;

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

  /* ---- one person's form. Only changed boxes are sent. ---- */
  function control(k, p, api) {
    var id = 'f' + (++uid), v = (p.f || {})[k] || '', saved = p.has && p.has.indexOf(k) >= 0, hidden = saved && !(k in p.f), kids = [], input, get;
    var must = NEED.indexOf(k) >= 0 || (p.isMember && (k === 'hs' || k === 'ar'));
    var lab = el('label', { for: id }, [LABEL[k], must ? '' : el('span', { class: 'opt', text: ' (if any)' })]);
    if (CH[k]) {
      input = el('select', { id: id }, [el('option', { value: '', text: hidden ? '' : 'Choose' })].concat(CH[k].map(function (x) { return el('option', { value: x, text: x, selected: x === v }); })));
      get = function () { return input.value; };
    } else if (k === 'dob') {
      var b = v.split('-'), y0 = new Date().getFullYear(), ys = []; for (var y = y0; y >= 1915; y--) ys.push(y);
      input = el('select', { id: id, 'aria-label': 'Day' }, [el('option', { value: '', text: 'Day' })].concat(Array.from({ length: 31 }, function (_, i) { var s = ('0' + (i + 1)).slice(-2); return el('option', { value: s, text: i + 1, selected: b[2] === s }); })));
      var mo = el('select', { 'aria-label': 'Month' }, [el('option', { value: '', text: 'Month' })].concat(MONTHS.map(function (m, i) { var s = ('0' + (i + 1)).slice(-2); return el('option', { value: s, text: m, selected: b[1] === s }); })));
      var yr = el('select', { 'aria-label': 'Year' }, [el('option', { value: '', text: 'Year' })].concat(ys.map(function (n) { return el('option', { value: n, text: n, selected: b[0] === String(n) }); })));
      kids = [el('div', { class: 'three' }, [input, mo, yr]), el('span', { class: 'opt', text: hidden ? '' : 'If the exact date is not known, choose only the year.' })];
      get = function () {
        if (!input.value && !mo.value && !yr.value) return '';
        if (!yr.value) throw new Error('Choose the year of birth.');
        if (!input.value !== !mo.value) throw new Error('Choose both day and month, or only the year.');
        return input.value ? yr.value + '-' + mo.value + '-' + input.value : yr.value;
      };
    } else if (k === 'wa') {
      var same = v === 'Same as mobile';
      input = el('input', { id: id, type: 'tel', inputmode: 'numeric', maxlength: 14, value: same ? '' : v, disabled: same });
      var c = el('input', { type: 'checkbox', onchange: function () { input.disabled = c.checked; if (c.checked) input.value = ''; } }); c.checked = same;
      kids = [input, el('label', { class: 'check' }, [c, 'Same as mobile number'])];
      get = function () { return c.checked ? 'Same as mobile' : input.value.trim(); };
    } else {
      input = el('input', { id: id, type: k === 'mob' ? 'tel' : 'text', inputmode: k === 'mob' || k === 'pin' ? 'numeric' : null, maxlength: k === 'mob' ? 14 : k === 'pin' ? 6 : 150, value: v, autocomplete: 'off' });
      get = function () { return input.value.trim(); };
    }
    if (!kids.length) kids = [input];
    if (hidden) kids.push(el('span', { class: 'kept', text: k === 'mob' && p.mask ? 'Already filled: ' + p.mask : 'Already filled. Fill only to change it.' }));
    api[k] = { get: get, old: p.id === 'new' ? '' : v, input: input };
    return el('div', { class: 'field' }, [lab].concat(kids));
  }
  function area(p, api) {
    var f = p.f, list = el('ul', { role: 'listbox', hidden: true }), at = -1, hits = [];
    var id = 'f' + (++uid);
    var inp = el('input', { id: id, type: 'text', role: 'combobox', 'aria-expanded': 'false', autocomplete: 'off', placeholder: 'Type to search, like Mani', value: f.ar || '' });
    var pin = control('pin', p, api), city = control('city', p, api);
    [pin, city].forEach(function (n) { n.querySelector('.opt') && n.querySelector('.opt').remove(); });
    var tip = el('span', { class: 'opt', hidden: true });
    function choose(a) { inp.value = a[0]; api.pin.input.value = a[1]; api.city.input.value = 'Ahmedabad'; close(); tip.hidden = !!a[1]; tip.textContent = a[1] ? '' : 'Please type the pincode for this area.'; if (!a[1]) api.pin.input.focus(); }
    function close() { list.hidden = true; inp.setAttribute('aria-expanded', 'false'); at = -1; }
    function show() {
      var q = inp.value.trim().toLowerCase(), s = [], r = [];
      window.AREAS.forEach(function (a) { var n = a[0].toLowerCase(); if (n.indexOf(q) === 0) s.push(a); else if (n.indexOf(q) > 0 || (a[1] && a[1].indexOf(q) === 0)) r.push(a); });
      hits = s.concat(r).slice(0, 40);
      var rows = hits.map(function (a) { return el('li', { role: 'option', onmousedown: function (e) { e.preventDefault(); choose(a); } }, [a[0], el('span', { text: a[1] || 'type pincode' })]); });
      if (q && !hits.some(function (a) { return a[0].toLowerCase() === q; })) rows.push(el('li', { role: 'option', onmousedown: function (e) { e.preventDefault(); other(); } }, ['Not in the list? Use “' + inp.value.trim() + '”']));
      fill(list, rows); list.hidden = !rows.length; inp.setAttribute('aria-expanded', String(!!rows.length)); at = -1;
    }
    function other() { close(); api.pin.input.value = ''; api.city.input.value = ''; tip.textContent = 'Please type the pincode and city.'; tip.hidden = false; api.pin.input.focus(); }
    inp.addEventListener('input', show); inp.addEventListener('focus', function () { inp.select(); show(); }); inp.addEventListener('blur', close);
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') return close();
      if (list.hidden || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Enter')) return;
      e.preventDefault();
      if (e.key === 'Enter') { if (hits[at]) choose(hits[at]); else if (at === hits.length && at >= 0) other(); else if (hits.length === 1) choose(hits[0]); return; }
      at = Math.max(0, Math.min(list.children.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)));
      Array.from(list.children).forEach(function (n, i) { n.setAttribute('aria-selected', String(i === at)); if (i === at) n.scrollIntoView({ block: 'nearest' }); });
    });
    api.ar = { get: function () { return inp.value.trim(); }, old: f.ar || '', input: inp };
    return [el('div', { class: 'field' }, [el('label', { for: id, text: 'Area' }), el('div', { class: 'pick' }, [inp, list]), tip]), el('div', { class: 'two keep' }, [pin, city])];
  }
  function gather(api) {
    var ch = {};
    Object.keys(api).forEach(function (k) {
      if (k === 'rel') return;
      var c = api[k], v; c.input.removeAttribute('aria-invalid');
      try {
        v = c.get();
        if ((k === 'mob' || k === 'wa') && v && v !== 'Same as mobile') { v = v.replace(/\D/g, '').slice(-10); if (!/^[6-9]\d{9}$/.test(v)) throw new Error(LABEL[k] + ' must have 10 digits.'); }
        if (k === 'pin' && v && !/^[1-9]\d{5}$/.test(v)) throw new Error('Pincode must have 6 digits.');
      } catch (x) { c.input.setAttribute('aria-invalid', 'true'); c.input.focus(); throw x; }
      if (v !== c.old) ch[k] = v;
    });
    return ch;
  }
  /* o: {p, mode:'member'|'full', family:[members], saved(fn), removed(fn), under:[members]} */
  function personForm(o) {
    var p = o.p, api = {}, isM = p.id.charAt(0) === 'M', isNew = p.id === 'new', kids = [], under;
    p.isMember = isM;
    if (!isM) {
      var opts = o.under || [], s = el('select', { id: 'rel' + (++uid) }, [el('option', { value: '', text: 'Choose' })].concat(CH.rel.map(function (x) { return el('option', { value: x, text: x, selected: x === p.rel }); })));
      api.rel = { input: s };
      if (isNew) under = el('select', { id: 'un' + uid }, opts.map(function (m) { return el('option', { value: m.mno, text: m.f.nm + ' ' + m.f.sn + ' (M.No ' + m.mno + ')' }); }));
      kids.push(el('div', { class: 'two' }, [el('div', { class: 'field' }, [el('label', { for: s.id, text: 'Relation' }), s]),
        isNew ? el('div', { class: 'field' }, [el('label', { for: under.id, text: 'Relation to' }), under]) : null]));
    }
    var twin = isM && (o.family || []).filter(function (m) { return m.id !== p.id && m.listed === p.listed; })[0];
    if (twin) kids.push(el('div', { class: 'callbar' }, ['M.No ' + twin.mno + ' has the same name. If it is the same person, fill one and copy it here.', el('div', { class: 'acts' }, [el('button', { class: 'btn line small', type: 'button', text: 'Copy from M.No ' + twin.mno, onclick: function (e) {
      busy(e.target, true, 'Copying…'); call('copy', { from: twin.mno, to: p.mno }).then(function (r) { toast('Copied to M.No ' + p.mno); o.saved(r.member); }).catch(function (x) { fail(x); busy(e.target, false); });
    } })])]));
    function two(a, b, keep) { return el('div', { class: 'two' + (keep ? ' keep' : '') }, [control(a, p, api), b ? control(b, p, api) : null]); }
    kids.push(two('sn', 'nm'), two('np', 'fh'), two('gd', 'ms', true), control('dob', p, api), two('mob', 'wa'), two('occ', 'biz'));
    var all, others = (o.family || []).filter(function (m) { return m.id !== p.id && !m.expired && m.fam === p.fam; });
    if (isM) {
      var ad = [el('h3', { text: 'Address' }), control('hs', p, api), control('st', p, api)].concat(area(p, api));
      if (others.length) { all = el('input', { type: 'checkbox' }); ad.push(el('label', { class: 'check' }, [all, 'Use this address for the other ' + others.length + ' membership number' + (others.length > 1 ? 's' : '') + ' in this family'])); }
      kids.push(el('div', { class: 'sub' }, ad));
    }
    var err = el('p', { class: 'err', role: 'alert', hidden: true }), btn = el('button', { class: 'btn', type: 'submit', text: isNew ? 'Add to family' : 'Save details' });
    function fail(x) { err.textContent = x.message; err.hidden = false; err.scrollIntoView({ block: 'nearest' }); }
    kids.push(err, el('div', { class: 'acts' }, [btn,
      isNew ? el('button', { class: 'btn quiet', type: 'button', text: 'Cancel', onclick: o.cancel }) : null,
      !isM && !isNew ? el('button', { class: 'btn quiet', type: 'button', text: 'Remove from family', onclick: function (e) {
        if (!confirm('Remove ' + p.f.nm + ' ' + p.f.sn + ' from this family?')) return;
        busy(e.target, true, 'Removing…'); call('remove', { id: p.id }).then(function () { toast('Removed'); o.removed(p); }).catch(function (x) { fail(x); busy(e.target, false); });
      } }) : null]));
    return el('form', { class: 'body', novalidate: true, onsubmit: function (ev) {
      ev.preventDefault(); err.hidden = true;
      var ch, rel = api.rel && api.rel.input.value;
      try {
        ch = gather(api);
        if (!isM && !rel) { api.rel.input.focus(); throw new Error('Choose the relation.'); }
        if (isNew && (!ch.sn || !ch.nm)) throw new Error('Fill the surname and name.');
      } catch (x) { return fail(x); }
      if (!isNew && !Object.keys(ch).length && rel === (isM ? undefined : p.rel) && !(all && all.checked)) return toast('Nothing to save. No box was changed.');
      busy(btn, true);
      call('save', { id: p.id, changes: ch, rel: rel, under: under && under.value }).then(function (r) {
        var out = r.member || r.relative; out.fam = out.fam || p.fam;
        if (!(all && all.checked)) return [out];
        var ac = {}; ['hs', 'st', 'ar', 'pin', 'city'].forEach(function (k) { ac[k] = out.f[k]; });
        return others.reduce(function (pr, m) { return pr.then(function (l) { return call('save', { id: m.id, changes: ac }).then(function (z) { z.member.fam = z.member.fam || m.fam; l.push(z.member); return l; }); }); }, Promise.resolve([out]));
      }).then(function (l) { toast(isNew ? l[0].f.nm + ' added' : 'Saved'); l.forEach(function (x, i) { o.saved(x, i > 0); }); }).catch(function (x) { fail(x); busy(btn, false); });
    } }, kids);
  }
  function missing(p) { var n = NEED.concat(p.id.charAt(0) === 'M' ? ['hs', 'ar'] : []); return n.filter(function (k) { return p.has.indexOf(k) < 0; }); }
  function full(p) { return ((p.f.sn || '') + ' ' + (p.f.nm || '') + (p.f.fh ? ' ' + p.f.fh : '')).trim(); }

  /* the register of one family: open an entry to fill it */
  function register(o) {
    var box = el('div'), open = o.open || '', adding = false;
    function draw() {
      var ms = o.data.members, rs = o.data.relatives, live = ms.filter(function (m) { return !m.expired; }), rows = [];
      function put(list, x) { var i = list.findIndex(function (y) { return y.id === x.id; }); if (i < 0) list.push(x); else list[i] = x; }
      function row(p, no, sub) {
        var left = missing(p), isOpen = open === p.id, dead = p.expired;
        rows.push(el('div', { class: 'entry', 'data-id': p.id }, [el('div', { class: 'no' }, no), el('div', {}, [
          el('button', { class: 'head', type: 'button', 'aria-expanded': String(isOpen), disabled: dead, onclick: function () { open = isOpen ? '' : p.id; adding = false; draw(); if (open) { var n = box.querySelector('[data-id="' + open + '"]'); n && n.scrollIntoView({ block: 'start' }); window.scrollBy(0, -64); } } }, [
            el('div', {}, [el('b', { text: full(p) }), el('span', { text: sub })]),
            el('span', { class: 'tag ' + (dead ? '' : left.length ? 'wait' : 'ok'), text: dead ? 'Expired' : left.length ? left.length + ' left' : 'Complete' })]),
          isOpen && !dead ? personForm({ p: p, family: live, under: live, saved: function (x, quiet) { put(x.id.charAt(0) === 'M' ? ms : rs, x); if (!quiet) open = ''; draw(); o.changed && o.changed(); }, removed: function (x) { rs.splice(rs.findIndex(function (y) { return y.id === x.id; }), 1); open = ''; draw(); } }) : null])]));
      }
      ms.forEach(function (m) {
        row(m, [el('small', { text: 'M.No' }), m.mno], m.f.hs ? [m.f.hs, m.f.ar].filter(Boolean).join(', ') : 'Address not filled');
        rs.filter(function (r) { return r.under === m.mno; }).forEach(function (r) { row(r, ['–'], r.rel + ' of ' + m.f.nm + ' (M.No ' + m.mno + ')'); });
      });
      var add = adding ? el('div', { class: 'entry' }, [el('div', { class: 'no' }, ['+']), el('div', {}, [el('div', { class: 'head' }, [el('b', { text: 'New family member' })]), personForm({
        p: { id: 'new', f: { sn: live[0].f.sn, np: live[0].f.np || '' }, has: [] }, under: live, family: live, cancel: function () { adding = false; draw(); },
        saved: function (x) { rs.push(x); adding = false; draw(); o.changed && o.changed(); }
      })])]) : null;
      if (add) rows.push(add);
      fill(box, [el('div', { class: 'sheet reg' }, rows), !adding && live.length ? el('div', { class: 'acts' }, [el('button', { class: 'btn line', type: 'button', text: 'Add a family member', onclick: function () { adding = true; open = ''; draw(); var e = box.querySelector('.reg').lastChild; e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -64); } })]) : null]);
    }
    draw();
    return { node: box, draw: draw };
  }
  return { el: el, $: $, fill: fill, toast: toast, call: call, session: session, signIn: signIn, signOut: signOut, header: header, entry: entry, register: register, control: control, area: area, gather: gather, busy: busy, missing: missing, full: full };
})();
