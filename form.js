'use strict';
/* The form of one person and the register of one family. Used by the member, caller and admin pages. */
(function () {
  var CH = {
    gd: ['Male', 'Female'], ms: ['Unmarried', 'Married', 'Widowed', 'Divorced', 'Separated'],
    edu: ['Not started school', 'School, below 10th', '10th pass', '12th pass', 'Diploma / ITI', 'Graduate', 'Post graduate', 'CA / CS / CMA', 'Doctor, engineer, lawyer or other professional', 'PhD', 'Other'],
    occ: ['Student', 'Job', 'Business', 'Homemaker', 'Retired', 'Not working', 'Child (not in school)'],
    rel: ['Wife', 'Husband', 'Son', 'Daughter', 'Father', 'Mother']
  };
  var LABEL = { sn: 'Surname', nm: 'Name', np: 'Native place', fh: 'Father / husband name', gd: 'Gender', dob: 'Date of birth', ms: 'Marital status', edu: 'Education', mob: 'Mobile number', wa: 'WhatsApp number', occ: 'Occupation', biz: 'Company / business name', oad: 'Office address', hs: 'House and building', st: 'Street / landmark', ar: 'Area', pin: 'Pincode', city: 'City' };
  var NEED = ['sn', 'nm', 'np', 'fh', 'gd', 'dob', 'occ', 'hs', 'ar', 'pin', 'city'], NEED_REL = ['sn', 'nm', 'gd', 'dob']; // compulsory: main members, other family members
  var ADULT = 18, ASK_EDU = 45; // marital status is compulsory from 18 years, education is asked below 45 years
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var KIN = ['Head of family'].concat(CH.rel, ['Brother', 'Sister']); // relation between two members who both have a membership number
  var uid = 0, el = App.el, fill = App.fill, toast = App.toast, call = App.call, busy = App.busy;

  /* ---- one person's form. Only changed boxes are sent. ---- */
  function control(k, p, api) {
    var id = 'f' + (++uid), v = (p.f || {})[k] || '', saved = p.has && p.has.indexOf(k) >= 0, hidden = saved && !(k in p.f), kids = [], input, get;
    var must = p.need && p.need.indexOf(k) >= 0, plain = k === 'sn' || k === 'nm' || (p.isMember && (k === 'hs' || k === 'ar'));
    var lab = el('label', { for: id }, [LABEL[k], must ? el('span', { class: 'star', 'aria-label': ' (compulsory)', text: ' *' }) : plain ? '' : el('span', { class: 'opt', text: ' (if any)' })]);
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
    var two = f.ar && !f.pin ? window.AREAS.filter(function (a) { return a[1] && a[0].toLowerCase() === f.ar.toLowerCase(); }).map(function (a) { return a[1]; }) : [];
    if (two.length) { tip.hidden = false; tip.textContent = 'Pincode for ' + f.ar + ': ' + two.join(' or ') + '.'; }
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
    return [el('div', { class: 'field' }, [el('label', { for: id }, ['Area', p.need && p.need.indexOf('ar') >= 0 ? el('span', { class: 'star', text: ' *' }) : '']), el('div', { class: 'pick' }, [inp, list]), tip]), el('div', { class: 'two keep' }, [pin, city])];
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
  // full years; when only the year is known, the year difference; null when not known
  function age(dob) {
    var m = /^(\d{4})(?:-(\d\d)-(\d\d))?$/.exec(dob || ''); if (!m) return null;
    var d = new Date(), a = d.getFullYear() - m[1]; return m[2] && (d.getMonth() + 1 < +m[2] || (d.getMonth() + 1 === +m[2] && d.getDate() < +m[3])) ? a - 1 : a;
  }
  // N1, N2... are people without a membership number
  function isNo(m) { return String(m).charAt(0) !== 'N'; }
  function no(m) { return isNo(m) ? 'M.No ' + m : 'New entry ' + String(m).slice(1); }
  function noCell(m) { return isNo(m) ? [el('small', { text: 'M.No' }), m] : [el('small', { text: 'New' }), String(m).slice(1)]; }
  /* fresh(changes): adds someone who is not in the list, gives back a promise */
  function personForm(o) {
    var p = o.p, api = {}, isM = p.id.charAt(0) === 'M', isNew = p.id === 'new', kids = [], under, boss = document.body.hasAttribute('data-admin');
    p.isMember = isM; p.need = boss ? ['sn', 'nm'] : isM ? NEED : NEED_REL; // the admin may save a half-filled form
    if (o.fresh && !boss) p.need = NEED.concat(['mob']);
    kids.push(el('p', { class: 'rule' }, [el('span', { class: 'star', text: '*' }), ' These boxes must be filled.']));
    if (o.top) kids.push(o.top);
    if (!isM) {
      var opts = o.under || [], s = el('select', { id: 'rel' + (++uid) }, [el('option', { value: '', text: 'Choose' })].concat(CH.rel.map(function (x) { return el('option', { value: x, text: x, selected: x === p.rel }); })));
      api.rel = { input: s };
      if (isNew) under = el('select', { id: 'un' + uid }, opts.map(function (m) { return el('option', { value: m.mno, text: m.f.nm + ' ' + m.f.sn + ' (' + no(m.mno) + ')' }); }));
      kids.push(el('div', { class: 'two' }, [el('div', { class: 'field' }, [el('label', { for: s.id }, ['Relation', el('span', { class: 'star', text: ' *' })]), s]),
        isNew ? el('div', { class: 'field' }, [el('label', { for: under.id, text: 'Relation to' }), under]) : null]));
    }
    // a member who is connected to other members: how are they related?
    var mates = isM ? (o.family || []).filter(function (m) { return m.id !== p.id && !m.expired; }) : [], kin, kinTo, kinMust = p.linked && !boss;
    if (mates.length) {
      var guess = p.relto || (mates.filter(function (m) { return p.f.fh && m.f.nm && m.f.nm.split(' ')[0].toLowerCase() === p.f.fh.split(' ')[0].toLowerCase(); })[0] || mates[0]).mno;
      kin = el('select', { id: 'kin' + (++uid) }, [el('option', { value: '', text: 'Choose' })].concat(KIN.map(function (x) { return el('option', { value: x, text: x, selected: x === p.rel }); })));
      kinTo = el('select', { id: 'kto' + uid }, mates.map(function (m) { return el('option', { value: m.mno, text: m.f.nm + ' ' + m.f.sn + ' (' + no(m.mno) + ')', selected: m.mno === guess }); }));
      var toBox = el('div', { class: 'field' }, [el('label', { for: kinTo.id, text: 'Relation to' }), kinTo]), flip = function () { toBox.hidden = !kin.value || kin.value === KIN[0]; };
      kin.addEventListener('change', flip); flip();
      kids.push(el('div', { class: 'two' }, [el('div', { class: 'field' }, [el('label', { for: kin.id }, ['Relation in the family', kinMust ? el('span', { class: 'star', text: ' *' }) : el('span', { class: 'opt', text: ' (if any)' })]), kin]), toBox]));
    }
    var twin = isM && (o.family || []).filter(function (m) { return m.id !== p.id && m.listed === p.listed; })[0];
    if (twin) kids.push(el('div', { class: 'callbar' }, [no(twin.mno) + ' has the same name. If it is the same person, fill one and copy it here.', el('div', { class: 'acts' }, [el('button', { class: 'btn line small', type: 'button', text: 'Copy from ' + no(twin.mno), onclick: function (e) {
      busy(e.target, true, 'Copying…'); call('copy', { from: twin.mno, to: p.mno }).then(function (r) { toast('Copied to ' + no(p.mno)); o.saved(r.member); }).catch(function (x) { fail(x); busy(e.target, false); });
    } })])]));
    function two(a, b, keep) { return el('div', { class: 'two' + (keep ? ' keep' : '') }, [control(a, p, api), b ? control(b, p, api) : null]); }
    // native place of other family members is taken from the main member; only the admin can change it
    kids.push(two('sn', 'nm'));
    if (isM || boss) kids.push(two('np', 'fh'), two('gd', 'dob')); else kids.push(two('fh', 'gd'), control('dob', p, api));
    kids.push(two('ms', 'edu'), two('mob', 'wa'), two('occ', 'biz'), control('oad', p, api));
    // what the age asks for; the member link does not get saved dates, only adult and young
    function ages() {
      var a = null; try { a = age(api.dob.get()); } catch (x) { }
      return a === null ? { adult: p.adult, young: p.young } : { adult: a >= ADULT, young: a < ASK_EDU };
    }
    function asked() { var g = ages(), n = p.need.slice(); if (!boss) { if (g.adult || (isM && g.adult !== false)) n.push('ms'); if (g.young) n.push('edu'); } return Object.keys(LABEL).filter(function (k) { return n.indexOf(k) >= 0; }); }
    function byAge() {
      var n = asked(), g = ages();
      ['ms', 'edu'].forEach(function (k) {
        var s = api[k].input.closest('.field').querySelector('label').lastElementChild, on = n.indexOf(k) >= 0;
        s.className = on ? 'star' : 'opt'; s.textContent = on ? ' *' : ' (if any)';
      });
      api.edu.input.closest('.field').hidden = !(g.young || boss || (p.f.edu && g.young !== false));
    }
    api.dob.input.closest('.field').addEventListener('change', byAge); byAge();
    var all, others = (o.family || []).filter(function (m) { return m.id !== p.id && !m.expired && m.fam === p.fam; });
    if (isM) {
      var ad = [el('h3', { text: 'Address' }), control('hs', p, api), control('st', p, api)].concat(area(p, api));
      if (others.length) { all = el('input', { type: 'checkbox' }); ad.push(el('label', { class: 'check' }, [all, 'Use this address for the other ' + others.length + ' membership number' + (others.length > 1 ? 's' : '') + ' in this family'])); }
      kids.push(el('div', { class: 'sub' }, ad));
    }
    if (isNew && o.who) {
      var tell = function () {
        var u = under.options[under.selectedIndex].text.replace(/ \([^(]*\)$/, ''), r = api.rel.input.value, n = api.nm.input.value.trim(), of = r ? r + ' of ' + u : '';
        o.who(n ? (n + ' ' + api.sn.input.value.trim()).trim() : of || 'New family member', n && of ? of : 'Write this person\u2019s details, not those of ' + u + '.');
      };
      [api.rel.input, under].forEach(function (x) { x.addEventListener('change', tell); });
      [api.sn.input, api.nm.input].forEach(function (x) { x.addEventListener('input', tell); });
      tell();
    }
    var err = el('p', { class: 'err', role: 'alert', hidden: true }), btn = el('button', { class: 'btn', type: 'submit', text: isNew ? 'Add to family' : o.fresh ? 'Save and continue' : 'Save details' });
    function fail(x) { err.textContent = x.message; err.hidden = false; if (!form.querySelector('.miss')) err.scrollIntoView({ block: 'nearest' }); else toast(x.message); }
    kids.push(err, el('div', { class: 'acts' }, [btn,
      isNew || o.fresh ? el('button', { class: 'btn quiet', type: 'button', text: 'Cancel', onclick: o.cancel }) : null,
      !isM && !isNew ? el('button', { class: 'btn quiet', type: 'button', text: 'Remove from family', onclick: function (e) {
        if (!confirm('Remove ' + p.f.nm + ' ' + p.f.sn + ' from this family?')) return;
        busy(e.target, true, 'Removing…'); call('remove', { id: p.id }).then(function () { toast('Removed'); o.removed(p); }).catch(function (x) { fail(x); busy(e.target, false); });
      } }) : null]));
    var form = el('form', { class: 'body', novalidate: true, oninput: function (ev) { var n = ev.target.closest('.miss'); if (n) n.classList.remove('miss'); }, onsubmit: function (ev) {
      ev.preventDefault(); err.hidden = true;
      var ch, kinSend, kinAt, rel = api.rel && api.rel.input.value;
      try {
        form.querySelectorAll('.miss').forEach(function (n) { n.classList.remove('miss'); });
        ch = gather(api);
        var empty = asked().filter(function (k) { return !api[k].get() && !(p.has.indexOf(k) >= 0 && !(k in p.f)); });
        if (kinMust && kin && !kin.value) { kin.closest('.field').classList.add('miss'); if (!empty.length) kin.focus(); }
        if (!isM && !rel) { api.rel.input.focus(); throw new Error('Choose the relation.'); }
        if (empty.length) {
          empty.forEach(function (k) { api[k].input.closest('.field').classList.add('miss'); });
          api[empty[0]].input.focus();
          throw new Error('Please fill: ' + (form.querySelector('.miss select[id^=kin]') ? ['Relation in the family'] : []).concat(empty.map(function (k) { return LABEL[k]; })).join(', ') + '.');
        }
        if (kinMust && kin && !kin.value) throw new Error('Please fill: Relation in the family.');
        if (kin && !kin.value && p.rel && !boss) kin.value = p.rel;
        if (kin) { kinSend = kin.value; kinAt = kin.value && kin.value !== KIN[0] ? kinTo.value : ''; }
      } catch (x) { return fail(x); }
      if (o.fresh) { busy(btn, true); o.fresh(ch).catch(function (x) { if (x.message) fail(x); busy(btn, false); }); return; }
      if (!isNew && !Object.keys(ch).length && rel === (isM ? undefined : p.rel) && !(all && all.checked) && (!kin || (kinSend === (p.rel || '') && kinAt === (p.relto || '')))) return toast('Nothing to save. No box was changed.');
      busy(btn, true);
      call('save', { id: p.id, changes: ch, rel: isM ? kinSend : rel, relto: kinAt, under: under && under.value }).then(function (r) {
        var out = r.member || r.relative; out.fam = out.fam || p.fam;
        if (!(all && all.checked)) return [out];
        var ac = {}; ['hs', 'st', 'ar', 'pin', 'city'].forEach(function (k) { ac[k] = out.f[k]; });
        return others.reduce(function (pr, m) { return pr.then(function (l) { return call('save', { id: m.id, changes: ac }).then(function (z) { z.member.fam = z.member.fam || m.fam; l.push(z.member); return l; }); }); }, Promise.resolve([out]));
      }).then(function (l) { toast(isNew ? l[0].f.nm + ' added' : 'Saved'); l.forEach(function (x, i) { o.saved(x, i > 0); }); }).catch(function (x) { fail(x); busy(btn, false); });
    } }, kids);
    return form;
  }
  function missing(p) { var m = p.id.charAt(0) === 'M', n = (m ? NEED : NEED_REL).slice(); if (p.adult || (m && p.adult !== false)) n.push('ms'); if (p.young) n.push('edu'); n = n.filter(function (k) { return p.has.indexOf(k) < 0; }); return p.linked && !p.rel ? ['rel'].concat(n) : n; }
  function relation(p, list) { var m = p.relto && list.filter(function (x) { return x.mno === p.relto; })[0]; return !p.rel ? '' : p.relto ? p.rel + ' of ' + (m ? m.f.nm + ' (' + no(p.relto) + ')' : no(p.relto)) : p.rel; }
  function full(p) { return ((p.f.sn || '') + ' ' + (p.f.nm || '') + (p.f.fh ? ' ' + p.f.fh : '')).trim(); }

  /* the register of one family: open an entry to fill it */
  function register(o) {
    var box = el('div'), open = o.open || '', adding = false;
    function draw() {
      var ms = o.data.members, rs = o.data.relatives, live = ms.filter(function (m) { return !m.expired; }), rows = [];
      function put(list, x) { var i = list.findIndex(function (y) { return y.id === x.id; }); if (i < 0) list.push(x); else list[i] = x; }
      function row(p, no, sub) {
        var left = missing(p), isOpen = open === p.id, dead = p.expired;
        rows.push(el('div', { class: 'entry' + (isOpen && !dead ? ' now' + (p.under ? ' other' : '') : ''), 'data-id': p.id }, [el('div', { class: 'no' }, no), el('div', {}, [
          el('button', { class: 'head', type: 'button', 'aria-expanded': String(isOpen), disabled: dead, onclick: function () { open = isOpen ? '' : p.id; adding = false; draw(); if (open) { var n = box.querySelector('[data-id="' + open + '"]'); n && n.scrollIntoView({ block: 'start' }); window.scrollBy(0, -64); } } }, [
            el('div', {}, [isOpen ? el('small', { text: p.under ? 'Now filling another family member' : 'Now filling' }) : null, el('b', { text: full(p) }), el('span', { text: sub })]),
            el('span', { class: 'tag ' + (dead ? '' : left.length ? 'wait' : 'ok'), text: dead ? 'Expired' : left.length ? left.length + ' left' : 'Complete' })]),
          isOpen && !dead ? personForm({ p: p, family: live, under: live, saved: function (x, quiet) { put(x.id.charAt(0) === 'M' ? ms : rs, x); if (!quiet) open = ''; draw(); o.changed && o.changed(); }, removed: function (x) { rs.splice(rs.findIndex(function (y) { return y.id === x.id; }), 1); open = ''; draw(); } }) : null])]));
      }
      ms.forEach(function (m) {
        row(m, noCell(m.mno), [relation(m, ms), m.f.hs ? [m.f.hs, m.f.ar].filter(Boolean).join(', ') : 'Address not filled'].filter(Boolean).join('. '));
        rs.filter(function (r) { return r.under === m.mno; }).forEach(function (r) { row(r, ['–'], r.rel + ' of ' + m.f.nm + ' (' + no(m.mno) + ')'); });
      });
      var wb = el('b'), ws = el('span');
      var add = adding ? el('div', { class: 'entry now other' }, [el('div', { class: 'no' }, ['+']), el('div', {}, [el('div', { class: 'head', 'aria-live': 'polite' }, [el('div', {}, [el('small', { text: 'Now filling another family member' }), wb, ws])]), personForm({
        who: function (a, z) { wb.textContent = a; ws.textContent = z; },
        p: { id: 'new', f: { sn: live[0].f.sn }, has: [] }, under: live, family: live, cancel: function () { adding = false; draw(); },
        saved: function (x) { rs.push(x); adding = false; draw(); o.changed && o.changed(); }
      })])]) : null;
      if (add) rows.push(add);
      fill(box, [el('div', { class: 'sheet reg' }, rows), !adding && live.length ? el('div', { class: 'acts' }, [el('button', { class: 'btn line', type: 'button', text: 'Add a family member', onclick: function () { adding = true; open = ''; draw(); var e = box.querySelector('.reg').lastChild; e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -64); } })]) : null]);
    }
    draw();
    return { node: box, draw: draw };
  }
  Object.assign(App, { KIN: KIN, personForm: personForm, no: no, isNo: isNo, noCell: noCell, register: register, control: control, area: area, gather: gather, missing: missing, relation: relation, full: full });
})();
