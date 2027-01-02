'use strict';
(function () {
  var el = App.el, main = App.$('main'), out = App.$('out'), D, tab = 'Overview', sel = {}, chosen = '', A = { q: '', show: '' }, F = { q: '', caller: '', call: '', form: '' }, limit = 60;
  var CALLS = ['Not called', 'Completed', 'Filled by member', 'Call back', 'No answer', 'Wrong number', 'Refused'], DONE = ['Completed', 'Refused', 'Filled by member'];
  function enter(note) { App.adminLogin(main, out, note, load); }
  out.addEventListener('click', function () { App.signOut(); enter(); });
  function load() {
    out.hidden = false; App.fill(main, [el('p', { class: 'none', text: 'Opening the register…' })]);
    return App.call('open').then(function (d) { D = d; draw(); }).catch(function (x) { if (x.code !== 'login') App.fill(main, [el('p', { class: 'err', text: x.message }), el('div', { class: 'acts' }, [el('button', { class: 'btn', text: 'Try again', onclick: load })])]); });
  }
  function groups() {
    var g = {}, o = [];
    D.members.forEach(function (m) { if (!g[m.grp]) { g[m.grp] = { id: m.grp, ms: [] }; o.push(g[m.grp]); } g[m.grp].ms.push(m); });
    o.forEach(function (x) { x.live = x.ms.filter(function (m) { return !m.expired; }); var a = x.live[0] || x.ms[0]; x.a = a; x.st = a.call; x.caller = a.caller; x.phone = x.ms.some(function (m) { return m.f.mob; }); });
    return o.filter(function (x) { return x.live.length; });
  }
  function cname(m) { var c = D.callers.filter(function (x) { return x.mob === m; })[0]; return c ? c.name : m; }
  function draw() {
    var body = el('div');
    App.fill(main, [el('div', { class: 'tabs', role: 'tablist' }, ['Overview', 'All members', 'Assign families', 'Callers', 'Edit history', 'Export'].map(function (t) { return el('button', { type: 'button', role: 'tab', 'aria-selected': String(t === tab), text: t, onclick: function () { tab = t; draw(); } }); })), body]);
    ({ Overview: overview, 'All members': everyone, 'Assign families': members, Callers: callers, 'Edit history': history, Export: exporter })[tab](body);
  }
  function overview(b) {
    var gs = groups(), live = D.members.filter(function (m) { return !m.expired; }), done = gs.filter(function (g) { return DONE.indexOf(g.st) >= 0; }).length;
    function fact(n, t) { return el('div', {}, [el('b', { text: n }), t]); }
    App.fill(b, [el('div', { class: 'sheet facts' }, [fact(live.length, 'Members to fill'), fact(live.filter(function (m) { return m.form === 'Complete'; }).length, 'Complete'), fact(D.relatives.length, 'Other family members added'), fact(D.members.filter(function (m) { return !App.isNo(m.mno); }).length, 'Added new, no number'), fact(gs.filter(function (g) { return !g.caller; }).length, 'Families without a caller'), fact(gs.filter(function (g) { return !g.phone; }).length, 'Families with no mobile')]),
      el('div', { class: 'sheet scroll' }, [el('table', {}, [el('thead', {}, [el('tr', {}, ['Call result', 'Families'].map(function (h, i) { return el('th', { text: h, class: i ? 'num' : '' }); }))]), el('tbody', {}, CALLS.map(function (c) { return el('tr', {}, [el('td', { text: c }), el('td', { class: 'num', text: gs.filter(function (g) { return g.st === c; }).length })]); }).concat([el('tr', {}, [el('th', { text: 'Total families' }), el('th', { class: 'num', text: gs.length })])]))])]),
      el('div', { class: 'acts' }, [el('button', { class: 'btn line', type: 'button', text: 'Refresh', onclick: load }), el('button', { class: 'btn line', type: 'button', text: 'Export to Excel', onclick: function () { tab = 'Export'; draw(); } })]),
      el('p', { class: 'lead', text: done + ' of ' + gs.length + ' families are done.' })]);
  }
  /* every membership number on its own row, as it is in the Sabha list, with corrections */
  function everyone(b) {
    var SHOW = { '': 'All members', live: 'Current members', exp: 'Expired', nomob: 'No mobile number', noadd: 'No address', fresh: 'Added new, no membership number' }, box = el('div'), n = el('p', { class: 'lead', 'aria-live': 'polite', style: 'margin:0 0 10px' });
    var q = el('input', { type: 'search', placeholder: 'Search name, M.No, mobile or address', 'aria-label': 'Search all members', value: A.q, oninput: function () { A.q = q.value; rows(); } });
    var s = el('select', { 'aria-label': 'Which members', onchange: function () { A.show = s.value; rows(); } }, Object.keys(SHOW).map(function (k) { return el('option', { value: k, text: SHOW[k], selected: A.show === k }); }));
    function rows() {
      var k = A.q.trim().toLowerCase(), h = D.members.filter(function (m) {
        if (A.show === 'live' && m.expired || A.show === 'exp' && !m.expired || A.show === 'nomob' && m.f.mob || A.show === 'noadd' && address(m) || A.show === 'fresh' && App.isNo(m.mno)) return false;
        return !k || m.mno.toLowerCase() === k || (!/^\d{1,3}$/.test(k) && [asWritten(m), App.full(m), m.listed, m.f.mob, address(m)].join(' ').toLowerCase().indexOf(k) >= 0);
      });
      n.textContent = 'Showing ' + h.length + ' of ' + D.members.length + ' members.';
      App.fill(box, [h.length ? el('div', { class: 'sheet all' }, h.map(function (m) {
        var nm = asWritten(m), kin = App.relation(m, D.members), was = !App.isNo(m.mno) || plain(nm) === plain(m.listed) ? '' : 'In the old list: ' + m.listed;
        return el('div', { class: 'mrow', 'data-mno': m.mno }, [el('div', { class: 'no' }, App.isNo(m.mno) ? [m.mno] : App.noCell(m.mno)), el('div', { class: 'who' }, [el('b', { text: nm }), m.expired ? el('span', { class: 'tag bad', text: 'Expired' }) : null, kin ? el('small', { text: kin }) : null, was ? el('small', { text: was }) : null]),
          el('div', { class: address(m) ? '' : 'gap', text: address(m) || 'No address' }), el('div', { class: 'num' + (m.f.mob ? '' : ' gap'), text: m.f.mob || 'No mobile' }),
          el('button', { class: 'btn line small', type: 'button', 'aria-label': 'Correct ' + App.no(m.mno), text: 'Correct', onclick: function () { correct(m); } })]);
      })) : el('p', { class: 'sheet none', text: 'No member matches. Change the search.' })]);
    }
    App.fill(b, [el('div', { class: 'bar' }, [q, s, el('button', { class: 'btn', type: 'button', text: 'Add new', onclick: addNew })]), n, box]); rows();
  }
  /* a member who is not in the list, with or without a membership number */
  function addNew() {
    var mno = el('input', { id: 'nmno', inputmode: 'numeric', maxlength: 5, autocomplete: 'off' }), dlg = el('dialog', { 'aria-label': 'Add new', onclose: function () { dlg.remove(); } });
    function send(ch, sure) {
      return App.call('addNew', { by: 'admin', changes: ch, mno: mno.value.trim(), sure: sure }).then(function (r) {
        D.members.push(r.member); dlg.close(); App.toast(r.member.f.nm + ' added as ' + App.no(r.member.mno)); draw();
        openFamily(groups().filter(function (g) { return g.id === r.member.grp; })[0]);
      }).catch(function (x) { if (x.code === 'exists' && !sure) { if (confirm(x.message + ' Add this person anyway?')) return send(ch, true); throw new Error(x.message); } throw x; });
    }
    dlg.appendChild(el('div', { class: 'in' }, [el('div', { class: 'acts', style: 'margin:0;justify-content:space-between' }, [el('h2', { text: 'Add new' }), el('button', { class: 'btn line small', type: 'button', text: 'Close', onclick: function () { dlg.close(); } })]),
      el('p', { class: 'lead', text: 'For a person who is not in the list. After saving, you can add the family members.' }),
      el('div', { class: 'sheet plainform' }, [App.personForm({ p: { id: 'Mnew', f: {}, has: [] }, family: [], cancel: function () { dlg.close(); }, fresh: send,
        top: el('div', { class: 'field' }, [el('label', { for: 'nmno' }, ['Membership number', el('span', { class: 'opt', text: ' (if any)' })]), mno, el('span', { class: 'opt', text: 'Leave empty if there is none. You can give it later.' })]) })])]));
    document.body.appendChild(dlg); dlg.showModal();
  }
  function plain(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
  function asWritten(m) { return [m.f.nm, m.f.fh, m.f.sn].filter(Boolean).join(' '); }
  function address(m) { return [m.f.hs, m.f.st, m.f.ar, [m.f.city, m.f.pin].filter(Boolean).join(' - ')].filter(Boolean).join(', '); }
  function correct(m) {
    var api = {}, p = { id: m.id, f: m.f, has: m.has }, g = groups().filter(function (x) { return x.id === m.grp; })[0], err = el('p', { class: 'err', role: 'alert', hidden: true }), btn = el('button', { class: 'btn', type: 'submit', text: 'Save correction' });
    var dlg = el('dialog', { 'aria-label': 'Correct ' + App.no(m.mno), onclose: function () { dlg.remove(); } }), st = el('select', { id: 'stat' }, [App.isNo(m.mno) ? 'Member' : 'New', 'Expired'].concat(!App.isNo(m.mno) || Number(m.mno) > 704 ? ['Removed'] : []).map(function (x) { return el('option', { value: x, text: x === 'Removed' ? 'Remove this entry' : x, selected: (x === 'Expired') === !!m.expired && x !== 'Removed' }); }));
    var num = App.isNo(m.mno) ? null : el('input', { id: 'cmno', inputmode: 'numeric', maxlength: 5, autocomplete: 'off' });
    function c(k) { return App.control(k, p, api); }
    function two(a, z) { return el('div', { class: 'two' }, [a, z]); }
    var kids = [el('div', { class: 'acts', style: 'margin:0;justify-content:space-between' }, [el('h2', { text: App.no(m.mno) }), el('button', { class: 'btn line small', type: 'button', text: 'Close', onclick: function () { dlg.close(); } })]),
      el('p', { class: 'lead', style: 'margin-bottom:0', text: num ? 'Added new on ' + (m.at || '').slice(0, 10) + ' by ' + (m.by || '') : 'In the old list: ' + m.listed }), num ? el('div', { class: 'field' }, [el('label', { for: 'cmno' }, ['Give a membership number', el('span', { class: 'opt', text: ' (if any)' })]), num]) : null, two(c('sn'), c('nm')), two(c('fh'), c('mob')), c('hs'), c('st')].concat(App.area(p, api), [el('div', { class: 'field' }, [el('label', { for: 'stat', text: 'Status' }), st]), err,
      el('div', { class: 'acts' }, [btn, g ? el('button', { class: 'btn line', type: 'button', text: 'Open full family form', onclick: function () { dlg.close(); openFamily(g); } }) : null, g ? el('button', { class: 'btn line', type: 'button', text: 'Link with another M.No', onclick: function () { dlg.close(); openFamily(g, true); } }) : null])]);
    api.stat = { get: function () { return st.value; }, old: m.expired ? 'Expired' : num ? 'New' : 'Member', input: st };
    if (num) api.mno = { get: function () { return num.value.trim(); }, old: '', input: num };
    dlg.appendChild(el('form', { class: 'in', novalidate: true, onsubmit: function (e) {
      e.preventDefault(); err.hidden = true; var ch;
      try { ch = App.gather(api); if (ch.sn === '' || ch.nm === '') throw new Error('Surname and name cannot be empty.'); } catch (x) { err.textContent = x.message; err.hidden = false; return; }
      if (!Object.keys(ch).length) return App.toast('Nothing to save. No box was changed.');
      if (ch.stat === 'Removed' && !confirm('Remove ' + asWritten(m) + ' and the family members added under this entry? You can put it back from Edit history.')) return;
      App.busy(btn, true);
      App.call('save', { id: m.id, changes: ch, fix: true }).then(function (r) {
        var y = window.scrollY; dlg.close(); App.toast(App.no(r.member.mno) + (ch.stat === 'Removed' ? ' removed' : ' corrected'));
        if (ch.stat === 'Removed' || ch.mno) return load().then(function () { window.scrollTo(0, y); });
        D.members[D.members.findIndex(function (x) { return x.id === m.id; })] = r.member; draw(); window.scrollTo(0, y);
      }).catch(function (x) { err.textContent = x.message; err.hidden = false; err.scrollIntoView({ block: 'nearest' }); App.busy(btn, false); });
    } }, kids));
    document.body.appendChild(dlg); dlg.showModal();
  }
  function members(b) {
    var gs = groups(), box = el('div'), foot = el('div');
    function pick(k, label, opts) { return el('select', { 'aria-label': label, onchange: function (e) { F[k] = e.target.value; limit = 60; rows(); } }, [el('option', { value: '', text: label })].concat(opts.map(function (o) { return el('option', { value: o[0], text: o[1], selected: F[k] === o[0] }); }))); }
    var q = el('input', { type: 'search', placeholder: 'Search name, M.No, mobile or area', 'aria-label': 'Search', value: F.q, oninput: function () { F.q = q.value; limit = 60; rows(); } });
    function hits() {
      var k = F.q.trim().toLowerCase();
      return gs.filter(function (g) {
        if (k && !g.ms.some(function (m) { return m.mno.toLowerCase() === k || (!/^\d{1,3}$/.test(k) && (App.full(m) + ' ' + m.listed + ' ' + (m.f.mob || '') + ' ' + (m.f.ar || '')).toLowerCase().indexOf(k) >= 0); })) return false;
        if (F.caller && (F.caller === 'none' ? g.caller : g.caller !== F.caller)) return false;
        if (F.call && g.st !== F.call) return false;
        if (F.form === 'nomob' ? g.phone : F.form && !g.live.some(function (m) { return m.form === F.form; })) return false;
        return true;
      });
    }
    function bar() {
      var n = Object.keys(sel).length;
      var on = D.callers.filter(function (c) { return c.active; });
      if (!on.length) return App.fill(foot, [el('div', { class: 'assign' }, [el('span', { text: 'Add a caller first. Then you can assign families here.' }), el('button', { class: 'btn small line', type: 'button', text: 'Add a caller', onclick: function () { tab = 'Callers'; draw(); } })])]);
      var s = el('select', { 'aria-label': 'Caller', onchange: function () { chosen = s.value; } }, [el('option', { value: '', text: 'Choose a caller' })].concat(on.map(function (c) { return el('option', { value: c.mob, text: c.name, selected: c.mob === chosen }); }), [el('option', { value: 'none', text: 'Remove caller' })]));
      App.fill(foot, [el('div', { class: 'assign' }, [el('span', { text: n ? n + (n > 1 ? ' families' : ' family') + ' selected' : 'Tick families below, then assign' }), s, el('button', { class: 'btn small go', type: 'button', text: 'Assign', disabled: !n, onclick: function (e) {
        if (!s.value) return s.focus();
        var plan = {}; Object.keys(sel).forEach(function (g) { plan[g] = s.value === 'none' ? '' : s.value; });
        App.busy(e.target, true, 'Assigning…'); App.call('assign', { plan: plan }).then(function () { apply(plan); sel = {}; App.toast(Object.keys(plan).length + (s.value === 'none' ? ' without a caller now' : ' assigned to ' + cname(s.value))); draw(); }).catch(function (x) { App.toast(x.message); App.busy(e.target, false); });
      } }), n ? el('button', { class: 'btn small line', type: 'button', text: 'Clear', onclick: function () { sel = {}; rows(); } }) : null])]);
    }
    function rows() {
      var h = hits(), all = el('input', { type: 'checkbox', onchange: function () { h.forEach(function (g) { if (all.checked) sel[g.id] = 1; else delete sel[g.id]; }); rows(); } }); all.checked = h.length > 0 && h.every(function (g) { return sel[g.id]; });
      App.fill(box, [el('label', { class: 'check', style: 'margin:0 0 10px 14px' }, [all, 'Select all ' + h.length + ' families shown by this search']),
        h.length ? el('div', { class: 'sheet' }, h.slice(0, limit).map(function (g) {
          var c = el('input', { type: 'checkbox', 'aria-label': 'Select ' + App.full(g.a), onchange: function () { if (c.checked) sel[g.id] = 1; else delete sel[g.id]; bar(); } }); c.checked = !!sel[g.id];
          return el('div', { class: 'grp' }, [el('label', {}, [c]), el('button', { class: 'head', type: 'button', onclick: function () { openFamily(g); } }, [el('div', {}, [el('b', { text: App.full(g.a) }), el('span', { text: (App.isNo(g.ms[0].mno) ? 'M.No ' : '') + g.ms.map(function (m) { return (App.isNo(m.mno) ? m.mno : App.no(m.mno)) + (g.ms.length > 1 ? ' ' + m.f.nm + (m.expired ? ' (expired)' : '') : ''); }).join(', ') + (g.a.f.ar ? ', ' + g.a.f.ar : '') + (g.phone ? '' : ', no mobile') }), el('span', { text: g.caller ? 'Caller: ' + cname(g.caller) : 'No caller' })]), el('span', { class: 'tag ' + (DONE.indexOf(g.st) >= 0 && g.st !== 'Refused' ? 'ok' : g.st === 'Not called' ? '' : 'wait'), text: g.st })])]);
        })) : el('p', { class: 'sheet none', text: 'No family matches. Change the search or filters.' }),
        h.length > limit ? el('div', { class: 'acts' }, [el('button', { class: 'btn line', type: 'button', text: 'Show more (' + (h.length - limit) + ' left)', onclick: function () { limit += 100; rows(); } })]) : null]);
      bar();
    }
    App.fill(b, [el('div', { class: 'bar' }, [q, pick('caller', 'All callers', [['none', 'No caller']].concat(D.callers.map(function (c) { return [c.mob, c.name]; }))), pick('call', 'All call results', CALLS.map(function (c) { return [c, c]; })), pick('form', 'All forms', [['Not started', 'Not started'], ['Partly filled', 'Partly filled'], ['Complete', 'Complete'], ['nomob', 'No mobile number']])]), el('p', { class: 'lead', style: 'margin:0 0 10px', text: 'Connected members are shown together, so each family gets one call. For one member at a time, use All members.' }), foot, box]);
    foot.className = 'stick'; foot.style.top = document.querySelector('.top').offsetHeight + 'px';
    rows();
  }
  function apply(plan) { D.members.forEach(function (m) { if (m.grp in plan) m.caller = plan[m.grp]; }); }
  function openFamily(g, toLink) {
    var ids = {}; g.ms.forEach(function (m) { ids[m.mno] = 1; });
    var mine = { members: g.ms, relatives: D.relatives.filter(function (r) { return ids[r.under]; }) }, hist = el('div');
    var dlg = el('dialog', { onclose: function () { g.ms.forEach(function (m) { D.members[D.members.findIndex(function (x) { return x.id === m.id; })] = m; }); D.relatives = D.relatives.filter(function (r) { return !ids[r.under]; }).concat(mine.relatives); dlg.remove(); draw(); } });
    var link = App.linkBox(g, function () { return D; }, function (mno) { dlg.close(); load().then(function () { var x = groups().filter(function (y) { return y.ms.some(function (m) { return m.mno === mno; }); })[0]; if (x) openFamily(x); }); });
    dlg.appendChild(el('div', { class: 'in' }, [el('div', { class: 'acts', style: 'margin:0 0 10px;justify-content:space-between' }, [el('h2', { text: App.full(g.a) }), el('button', { class: 'btn line small', type: 'button', text: 'Close', onclick: function () { dlg.close(); } })]),
      el('p', { class: 'lead', text: 'Call result: ' + g.st + (g.a.back ? ' on ' + g.a.back : '') + (g.a.note ? '. Note: ' + g.a.note : '') + (g.a.by ? '. Last filled by ' + g.a.by + ' on ' + g.a.at : '') }),
      App.register({ data: mine }).node, link, el('div', { class: 'sub' }, [el('h3', { text: 'Edit history of this family' }), hist])]));
    document.body.appendChild(dlg); dlg.showModal(); if (toLink) { link.scrollIntoView({ block: 'start' }); link.querySelector('#lq').focus(); }
    App.fill(hist, [el('p', { class: 'lead', text: 'Loading…' })]);
    Promise.all(g.ms.map(function (m) { return App.call('history', { mno: m.mno }); })).then(function (l) { var r = []; l.forEach(function (x) { r = r.concat(x.rows); }); r.sort(function (a, c) { return c.row - a.row; }); App.fill(hist, [htable(r, function () { dlg.close(); load(); })]); }).catch(function (x) { App.fill(hist, [el('p', { class: 'err', text: x.message })]); });
  }
  function callers(b) {
    var gs = groups(), m = el('input', { id: 'cm', type: 'tel', inputmode: 'numeric', maxlength: 14 }), n = el('input', { id: 'cn', maxlength: 60 }), err = el('p', { class: 'err', role: 'alert', hidden: true }), add = el('button', { class: 'btn', type: 'submit', text: 'Add caller' });
    var free = gs.filter(function (g) { return !g.caller && g.phone && DONE.indexOf(g.st) < 0; }), on = D.callers.filter(function (c) { return c.active; });
    App.fill(b, [el('form', { class: 'bar', onsubmit: function (e) {
      e.preventDefault(); App.busy(add, true, 'Adding…');
      App.call('addCaller', { mobile: m.value, name: n.value }).then(function (r) { D.callers = r.callers; App.toast('Caller added'); draw(); }).catch(function (x) { err.textContent = x.message; err.hidden = false; App.busy(add, false); });
    } }, [el('div', { style: 'flex:1 1 180px' }, [el('label', { class: 'lab', for: 'cn', text: 'Caller name' }), n]), el('div', { style: 'flex:1 1 180px' }, [el('label', { class: 'lab', for: 'cm', text: 'Mobile number' }), m]), el('div', { style: 'align-self:flex-end' }, [add])]), err,
    free.length && on.length ? el('div', { class: 'callbar' }, [free.length + ' families have a mobile number but no caller.', el('div', { class: 'acts' }, [el('button', { class: 'btn', type: 'button', text: 'Share them equally between ' + on.length + ' caller' + (on.length > 1 ? 's' : ''), onclick: function (e) {
      if (!confirm('Share ' + free.length + ' families between ' + on.length + ' callers?')) return;
      var load_ = on.map(function (c) { return { c: c.mob, n: gs.filter(function (g) { return g.caller === c.mob; }).length }; }), plan = {};
      free.forEach(function (g) { load_.sort(function (a, z) { return a.n - z.n; }); plan[g.id] = load_[0].c; load_[0].n++; });
      App.busy(e.target, true, 'Sharing…'); App.call('assign', { plan: plan }).then(function () { apply(plan); App.toast('Families shared'); draw(); }).catch(function (x) { App.toast(x.message); App.busy(e.target, false); });
    } })])]) : null,
    D.callers.length ? el('div', { class: 'sheet scroll' }, [el('table', {}, [el('thead', {}, [el('tr', {}, [['Caller'], ['Assigned', 1], ['Done', 1], ['Progress'], ['']].map(function (h) { return el('th', { text: h[0], class: h[1] ? 'num' : '' }); }))]), el('tbody', {}, D.callers.map(function (c) {
      var mine = gs.filter(function (g) { return g.caller === c.mob; }), d = mine.filter(function (g) { return DONE.indexOf(g.st) >= 0; }).length, bar = el('i'); bar.style.width = (mine.length ? d / mine.length * 100 : 0) + '%';
      return el('tr', {}, [el('td', {}, [c.name + (c.active ? '' : ' (stopped)'), el('div', { class: 'opt', text: c.mob })]), el('td', { class: 'num', text: mine.length }), el('td', { class: 'num', text: d }), el('td', {}, [el('div', { class: 'meter' }, [bar])]), el('td', {}, [el('button', { class: 'btn line small', type: 'button', text: c.active ? 'Stop access' : 'Allow again', onclick: function (e) { App.busy(e.target, true); App.call('setCaller', { mobile: c.mob, active: !c.active }).then(function (r) { D.callers = r.callers; draw(); }).catch(function (x) { App.toast(x.message); App.busy(e.target, false); }); } })])]);
    }))])]) : el('p', { class: 'sheet none', text: 'Add the callers first. Then share the families between them.' }),
    el('p', { class: 'lead', text: 'Caller link: ' + location.href.replace(/admin\.html.*$/, 'caller.html') })]);
  }
  function htable(rows, after) {
    if (!rows.length) return el('p', { class: 'none', text: 'No changes yet.' });
    return el('div', { class: 'sheet scroll' }, [el('table', {}, [el('thead', {}, [el('tr', {}, ['Time', 'Changed by', 'M.No and person', 'Field', 'Old', 'New', ''].map(function (h) { return el('th', { text: h }); }))]), el('tbody', {}, rows.map(function (r) {
      var v = r.v, can = v[5] && ['Call Status', 'Caller'].indexOf(v[7]) < 0 && v[7].indexOf('Added ') !== 0 && v[7].indexOf('Link') !== 0 && v[7] !== 'Membership Number';
      return el('tr', {}, [el('td', { text: v[0] }), el('td', {}, [v[1], el('div', { class: 'opt', text: [v[3], v[2]].filter(Boolean).join(' ') })]), el('td', { text: [v[4], v[6]].filter(Boolean).join(' ') }), el('td', { text: v[7] }), el('td', { text: v[8] }), el('td', { text: v[9] }), el('td', {}, [can ? el('button', { class: 'btn line small', type: 'button', text: 'Put old value back', onclick: function (e) { if (!confirm('Change ' + v[7] + ' of ' + v[6] + ' back to “' + (v[8] || 'empty') + '”?')) return; App.busy(e.target, true); App.call('restore', { row: r.row }).then(function () { App.toast('Old value is back'); after(); }).catch(function (x) { App.toast(x.message); App.busy(e.target, false); }); } }) : null])]);
    }))])]);
  }
  function history(b) {
    var box = el('div'), t, q = el('input', { type: 'search', placeholder: 'Search a name, mobile or field', 'aria-label': 'Search history', oninput: function () { clearTimeout(t); t = setTimeout(get, 500); } });
    function get() { App.fill(box, [el('p', { class: 'none', text: 'Loading…' })]); App.call('history', { find: q.value }).then(function (r) { App.fill(box, [htable(r.rows, get)]); }).catch(function (x) { App.fill(box, [el('p', { class: 'err', text: x.message })]); }); }
    App.fill(b, [el('div', { class: 'bar' }, [q]), el('p', { class: 'lead', text: 'Latest 300 changes. The full record is in the History tab of the Google Sheet.' }), box]); get();
  }
  function exporter(b) { App.exportTab(b, { data: function () { return D; }, cname: cname, refresh: function () { return App.call('open').then(function (d) { D = d; }); } }); }
  App.header();
  if (App.session('fd-admin', enter)) load(); else enter();
})();
