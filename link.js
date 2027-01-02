'use strict';
/* Admin: connect a membership number with another family, or take it out again */
(function () {
  var el = App.el;
  function name(m) { return [m.f.nm, m.f.fh, m.f.sn].filter(Boolean).join(' '); }
  function short(m) { return (m.f.nm + ' ' + m.f.sn).trim(); }
  // g: the family that is open; data(): latest data; done(mno): reload and open the family of this member
  App.linkBox = function (g, data, done) {
    var ids = {}, picked = null, err = el('p', { class: 'err', role: 'alert', hidden: true }), list = el('ul', { role: 'listbox', 'aria-label': 'Members found', hidden: true }), next = el('div');
    g.ms.forEach(function (m) { ids[m.mno] = 1; });
    var q = el('input', { id: 'lq', type: 'text', autocomplete: 'off', placeholder: 'Type M.No, name or mobile', oninput: find, onfocus: find, onblur: function () { list.hidden = true; } });
    function fail(x, b) { err.textContent = x.message; err.hidden = false; if (b) App.busy(b, false); }
    function find() {
      picked = null; App.fill(next, []); err.hidden = true;
      var k = q.value.trim().toLowerCase().replace(/^m\.?\s*no\.?\s*/, '');
      if (!k) { list.hidden = true; return; }
      var h = data().members.filter(function (m) { return !ids[m.mno] && (/^\d{1,4}$/.test(k) ? m.mno === k : (name(m) + ' ' + App.full(m) + ' ' + m.listed + ' ' + (m.f.mob || '') + ' ' + App.no(m.mno)).toLowerCase().indexOf(k) >= 0); }).slice(0, 30);
      App.fill(list, h.length ? h.map(function (m) { return el('li', { role: 'option', onmousedown: function (e) { e.preventDefault(); choose(m); } }, [name(m) + (m.expired ? ' (expired)' : ''), el('span', { text: App.no(m.mno) + (m.f.ar ? ', ' + m.f.ar : '') })]); }) : [el('li', { class: 'nohit', text: 'No other member found.' })]);
      list.hidden = false;
    }
    q.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !list.hidden) { e.preventDefault(); list.hidden = true; } if (e.key === 'Enter') { e.preventDefault(); var f = list.querySelector('[role=option]'); if (!list.hidden && f && list.children.length === 1) f.dispatchEvent(new MouseEvent('mousedown', { cancelable: true })); } });
    function choose(m) {
      picked = m; q.value = name(m) + ' (' + App.no(m.mno) + ')'; list.hidden = true;
      var with_ = data().members.filter(function (x) { return x.id !== m.id && (x.grp === m.grp || x.fam === m.fam); });
      var rel = el('select', { id: 'lrel', onchange: function () { err.hidden = true; } }, [el('option', { value: '', text: 'Choose' })].concat(App.KIN.slice(1).map(function (x) { return el('option', { value: x, text: x }); })));
      var to = el('select', { id: 'lto' }, g.ms.map(function (x) { return el('option', { value: x.mno, text: short(x) + ' (' + App.no(x.mno) + ')' + (x.expired ? ', expired' : '') }); }));
      var b = el('button', { class: 'btn', type: 'button', text: 'Link to this family', onclick: function () {
        err.hidden = true; if (!rel.value) { rel.focus(); return fail(new Error('Choose how ' + short(m) + ' is related.')); }
        if (with_.length && !confirm(short(m) + ' is already connected with ' + with_.map(function (x) { return short(x) + ' (' + App.no(x.mno) + ')'; }).join(', ') + '. All of them will join this family. Continue?')) return;
        App.busy(b, true, 'Linking\u2026');
        App.call('link', { id: m.id, to: to.value, rel: rel.value }).then(function () { App.toast(App.no(m.mno) + ' linked'); done(m.mno); }).catch(function (x) { fail(x, b); });
      } });
      App.fill(next, [el('div', { class: 'two' }, [el('div', { class: 'field' }, [el('label', { for: 'lrel', text: short(m) + ' is the' }), rel]), el('div', { class: 'field' }, [el('label', { for: 'lto', text: 'of' }), to])]), el('div', { class: 'acts' }, [b])]);
      rel.focus();
    }
    return el('div', { class: 'sub linkbox' }, [el('h3', { text: 'Linked membership numbers' }),
      g.ms.length > 1 ? el('div', { class: 'sheet' }, g.ms.map(function (m) {
        return el('div', { class: 'lrow' }, [el('div', {}, [el('b', { text: short(m) }), el('span', { text: App.no(m.mno) + (m.expired ? ', expired' : '') })]), el('button', { class: 'btn line small', type: 'button', 'aria-label': 'Remove link of ' + App.no(m.mno), text: 'Remove link', onclick: function (e) {
          if (!confirm('Take ' + short(m) + ' (' + App.no(m.mno) + ') out of this family? The details stay saved. The relation will be cleared.')) return;
          App.busy(e.target, true, 'Removing\u2026'); App.call('unlink', { id: m.id }).then(function () { App.toast('Link removed'); done(g.ms.filter(function (x) { return x.id !== m.id; })[0].mno); }).catch(function (x) { fail(x, e.target); });
        } })]);
      })) : el('p', { class: 'lead', text: 'This member is not linked with any other membership number.' }),
      el('div', { class: 'field' }, [el('label', { for: 'lq', text: 'Link with another membership number' }), el('div', { class: 'pick' }, [q, list])]), next, err]);
  };
})();
