'use strict';
(function () {
  var el = App.el, main = App.$('main'), out = App.$('out'), data, tab = 'todo', find = '', me = '';
  var RES = ['Completed', 'Call back', 'No answer', 'Wrong number', 'Refused'], DONE = ['Completed', 'Refused', 'Filled by member'];
  function enter(note) {
    out.hidden = true;
    App.fill(main, [App.entry({ title: 'Caller entry', lead: 'Enter your own mobile number. The admin must have added it as a caller.', mobileLabel: 'Your mobile number', button: 'Open my list', action: 'callerEnter', note: note, done: load })]);
  }
  out.addEventListener('click', function () { App.signOut(); enter(); });
  function load() {
    out.hidden = false;
    App.fill(main, [el('p', { class: 'none', text: 'Opening your list…' })]);
    App.call('open').then(function (d) { data = d; list(); }).catch(function (x) { if (x.code !== 'login') App.fill(main, [el('p', { class: 'err', text: x.message }), el('div', { class: 'acts' }, [el('button', { class: 'btn', text: 'Try again', onclick: load })])]); });
  }
  function groups() {
    var g = {}, o = [];
    data.members.forEach(function (m) { if (!g[m.grp]) { g[m.grp] = { id: m.grp, ms: [], rs: [] }; o.push(g[m.grp]); } g[m.grp].ms.push(m); });
    o.forEach(function (x) { x.live = x.ms.filter(function (m) { return !m.expired; }); x.st = (x.live[0] || x.ms[0]).call; x.back = (x.live[0] || x.ms[0]).back; x.note = (x.live[0] || x.ms[0]).note; });
    return o.filter(function (x) { return x.live.length; });
  }
  function kind(g) { return DONE.indexOf(g.st) >= 0 ? 'done' : g.st === 'Call back' ? 'back' : 'todo'; }
  function when(s) { if (!s) return ''; var d = new Date(s.slice(0, 10) + 'T00:00:00'); return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) + (s.length > 10 ? ', ' + s.slice(11) : ''); }
  function tag(st, back) { return el('span', { class: 'tag ' + (st === 'Completed' || st === 'Filled by member' ? 'ok' : st === 'Not called' ? '' : st === 'Call back' || st === 'No answer' ? 'wait' : 'bad'), text: st + (st === 'Call back' ? ' ' + when(back) : '') }); }
  function list() {
    var gs = groups(), n = { todo: 0, back: 0, done: 0 }; gs.forEach(function (g) { n[kind(g)]++; });
    var box = el('div'), q = el('input', { type: 'search', placeholder: 'Search name, M.No or mobile', 'aria-label': 'Search', value: find, oninput: function () { find = q.value; rows(); } });
    function rows() {
      var k = find.trim().toLowerCase(), hit = gs.filter(function (g) { return k ? g.ms.some(function (m) { return m.mno === k || (App.full(m) + ' ' + m.listed + ' ' + (m.f.mob || '')).toLowerCase().indexOf(k) >= 0; }) : kind(g) === tab; });
      if (tab === 'back' && !k) hit.sort(function (a, b) { return a.back < b.back ? -1 : 1; });
      App.fill(box, [hit.length ? el('div', { class: 'sheet reg' }, hit.map(function (g) {
        var a = g.live[0];
        return el('div', { class: 'entry' }, [el('div', { class: 'no' }, [el('small', { text: 'M.No' }), a.mno]), el('button', { class: 'head', type: 'button', onclick: function () { family(g); } }, [
          el('div', {}, [el('b', { text: App.full(a) }), el('span', { text: (g.live.length > 1 ? 'With M.No ' + g.live.slice(1).map(function (m) { return m.mno; }).join(', ') + '. ' : '') + (a.f.ar || 'No address') + (g.live.some(function (m) { return m.f.mob; }) ? '' : '. No mobile number') })]), tag(g.st, g.back)])]);
      })) : el('p', { class: 'sheet none', text: k ? 'No family in your list matches this search.' : gs.length ? { todo: 'No families left to call here. Check Call back.', back: 'No call-backs are set.', done: 'Nothing completed yet.' }[tab] : 'No membership numbers are assigned to you yet. Please ask the admin.' })]);
    }
    App.fill(main, [el('h2', { text: 'My calls' }), el('p', { class: 'lead', text: n.done + ' of ' + gs.length + ' families done' }),
      q, el('div', { class: 'tabs', role: 'tablist' }, [['todo', 'To call'], ['back', 'Call back'], ['done', 'Done']].map(function (t) { return el('button', { role: 'tab', type: 'button', 'aria-selected': String(tab === t[0]), text: t[1] + ' (' + n[t[0]] + ')', onclick: function () { tab = t[0]; find = ''; list(); } }); })), box]);
    rows(); window.scrollTo(0, 0);
  }
  function family(g) {
    var ids = {}; g.ms.forEach(function (m) { ids[m.mno] = 1; });
    var mine = { members: g.ms, relatives: data.relatives.filter(function (r) { return ids[r.under]; }) };
    function sync() {
      g.ms.forEach(function (m) { data.members[data.members.findIndex(function (x) { return x.id === m.id; })] = m; });
      data.relatives = data.relatives.filter(function (r) { return !ids[r.under]; }).concat(mine.relatives);
    }
    var ph = {}, phones = el('div', { class: 'phones' });
    g.ms.forEach(function (m) { if (m.f.mob) (ph[m.f.mob] = ph[m.f.mob] || []).push(m); });
    Object.keys(ph).forEach(function (p) { var live = ph[p].filter(function (m) { return !m.expired; }); phones.appendChild(el('a', { class: 'btn small' + (live.length ? '' : ' line'), href: 'tel:+91' + p, text: 'Call ' + (live[0] || ph[p][0]).f.nm + (live.length ? '' : ' (expired) number') + ': ' + p })); });
    if (!phones.children.length) phones.appendChild(el('span', { text: 'No mobile number in the list for this family.' }));
    var st = el('select', { id: 'res' }, [el('option', { value: '', text: 'Choose' })].concat(RES.map(function (r) { return el('option', { value: r, text: r, selected: r === g.st }); })));
    var day = el('input', { type: 'date', id: 'bday', value: (g.back || '').slice(0, 10) }), tm = el('input', { type: 'time', id: 'btime', value: (g.back || '').slice(11) }), note = el('input', { id: 'bnote', maxlength: 150, value: g.note || '' });
    var bk = el('div', { class: 'two keep' }, [el('div', { class: 'field' }, [el('label', { for: 'bday', text: 'Call back on' }), day]), el('div', { class: 'field' }, [el('label', { for: 'btime' }, ['Time', el('span', { class: 'opt', text: ' (if told)' })]), tm])]);
    function flip() { bk.hidden = st.value !== 'Call back'; } st.addEventListener('change', flip); flip();
    var err = el('p', { class: 'err', role: 'alert', hidden: true });
    var save = el('button', { class: 'btn', type: 'button', text: 'Save call result', onclick: function () {
      var left = st.value === 'Completed' ? g.live.filter(function (m) { return App.missing(m).length; }).concat(mine.relatives.filter(function (m) { return App.missing(m).length; })) : [];
      err.hidden = true;
      if (left.length && !confirm('Some details are still empty for ' + left.map(function (m) { return m.f.nm; }).join(', ') + '. Mark this call as completed anyway?')) return;
      App.busy(save, true);
      var b = day.value + (tm.value ? ' ' + tm.value : '');
      App.call('callStatus', { grp: g.id, status: st.value, back: b, note: note.value }).then(function () { g.ms.forEach(function (m) { m.call = st.value; m.back = st.value === 'Call back' ? b : ''; m.note = note.value; }); sync(); App.toast('Call result saved'); list(); }).catch(function (x) { err.textContent = x.message; err.hidden = false; App.busy(save, false); });
    } });
    var reg = App.register({ data: mine, changed: function () { g.ms.forEach(function (m) { m.call = m.call || g.st; }); g.live = g.ms.filter(function (m) { return !m.expired; }); sync(); } });
    App.fill(main, [el('button', { class: 'back', type: 'button', text: 'Back to my calls', onclick: function () { sync(); list(); } }), el('h2', { text: App.full(g.live[0]) + (g.live.length > 1 ? ' and family' : '') }), phones,
      el('p', { class: 'lead', text: 'Fill the details below, then save the call result.' }), reg.node,
      el('div', { class: 'callbar' }, [el('div', { class: 'two' }, [el('div', { class: 'field' }, [el('label', { for: 'res', text: 'Result of the call' }), st]), el('div', { class: 'field' }, [el('label', { for: 'bnote' }, ['Note', el('span', { class: 'opt', text: ' (if any)' })]), note])]), bk, err, el('div', { class: 'acts' }, [save])])]);
    window.scrollTo(0, 0);
  }
  App.header();
  if (App.session('fd-caller', enter)) load(); else enter();
})();
