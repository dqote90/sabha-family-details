'use strict';
(function () {
  var el = App.el, main = App.$('main');
  function enter(note) {
    App.fill(main, [App.entry({ title: 'Fill your family details', lead: 'Enter the mobile number that the Sabha has for you.', button: 'Open my form', action: 'memberEnter', note: note, done: show }), el('div', { class: 'sheet enter addnew' }, [el('h3', { text: 'Not in our list, or no membership number?' }),
      el('p', { class: 'lead', text: 'You can still add yourself and your family.' }), el('button', { class: 'btn line full', type: 'button', text: 'Add new', onclick: function () { fresh(App.$('e-mob').value.replace(/\D/g, '').slice(-10)); } })])]);
  }
  function fresh(mob) {
    var form = App.personForm({ p: { id: 'Mnew', f: { mob: mob }, has: [] }, family: [], cancel: function () { enter(); window.scrollTo(0, 0); }, fresh: function (ch) {
      return App.call('addNew', { changes: Object.assign({ mob: mob }, ch) }).then(function (r) { App.signIn(r.token); App.toast('Your details are saved'); show(r); });
    } });
    App.fill(main, [el('h2', { text: 'Add new' }), el('p', { class: 'lead', text: 'Fill your own details first. After saving, you can add your family members. If someone in your family is already in the list, go back and open the form with their mobile number instead.' }),
      el('div', { class: 'sheet reg' }, [el('div', { class: 'entry now' }, [el('div', { class: 'no' }, ['+']), el('div', {}, [el('div', { class: 'head' }, [el('div', {}, [el('small', { text: 'Now filling' }), el('b', { text: 'Your own details' })])]), form])])])]);
    window.scrollTo(0, 0);
  }
  function show(d) {
    var foot = el('div'), reg = App.register({ data: d, changed: function () { foot.textContent = ''; foot.appendChild(end()); } });
    function end() {
      var msg = el('p', { class: 'err', role: 'alert', hidden: true });
      return el('div', { class: 'sub' }, [el('h3', { text: 'Is everyone in your family added?' }), el('p', { class: 'lead', text: 'Add your wife or husband, children and parents who live with you, then finish.' }), msg,
        el('button', { class: 'btn', type: 'button', text: 'Finish', onclick: function (e) {
          var part = d.relatives.filter(function (r) { return App.missing(r).length; });
          App.busy(e.target, true, 'Finishing…');
          App.call('finish').then(function (r) {
            App.busy(e.target, false);
            if (r.left.length) { msg.textContent = 'Some details are still empty for ' + r.left.map(App.no).join(', ') + '. What you filled is saved. Open the entry to complete it.'; msg.hidden = false; return; }
            if (part.length) { msg.textContent = 'Some details are still empty for ' + part.map(function (p) { return p.f.nm; }).join(', ') + '. What you filled is saved. Open the entry to complete it.'; msg.hidden = false; return; }
            done();
          }).catch(function (x) { App.busy(e.target, false); msg.textContent = x.message; msg.hidden = false; });
        } })]);
    }
    foot.appendChild(end());
    App.fill(main, [el('h2', { text: 'Your family' }), el('p', { class: 'lead', text: 'Open each entry, fill the empty boxes and save. For privacy, saved personal details are not shown here.' }), reg.node, foot]);
    window.scrollTo(0, 0);
  }
  function done() {
    App.signOut();
    App.fill(main, [el('div', { class: 'sheet enter' }, [el('h2', { text: 'Your family details are saved' }), el('p', { class: 'lead', text: 'Thank you. You can close this page. To change something later, open the same link again.' }), el('button', { class: 'btn line', type: 'button', text: 'Open the form again', onclick: function () { enter(); } })])]);
    window.scrollTo(0, 0);
  }
  App.header();
  if (App.session('fd-member', enter)) App.call('open').then(function (d) { if (!d.members.length) throw new Error(); show(d); }).catch(function () { App.signOut(); enter(); }); else enter();
})();
