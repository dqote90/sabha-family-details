'use strict';
/* Export tab of the admin page. The Excel file is made on the admin's own device. */
(function () {
  var el = App.el, X = { who: '', caller: '' };
  var WHO = { '': 'All members', live: 'Current members', exp: 'Expired members', done: 'Forms complete', left: 'Forms not complete', nomob: 'No mobile number', fresh: 'Added new, no membership number' };
  var P = [['sn', 'Surname', 16], ['nm', 'Name', 18], ['np', 'Native Place', 16], ['fh', 'Father / Husband Name', 22], ['gd', 'Gender', 10], ['dob', 'Date of Birth', 14], ['ms', 'Marital Status', 14], ['edu', 'Education', 20], ['mob', 'Mobile', 14], ['wa', 'WhatsApp', 14], ['occ', 'Occupation', 16], ['biz', 'Company / Business', 26], ['oad', 'Office Address', 34]];
  var AD = [['hs', 'House & Building', 34], ['st', 'Street / Landmark', 34], ['ar', 'Area', 18], ['pin', 'Pincode', 10], ['city', 'City', 14]];
  var END = [['List Status', 12], ['Form Status', 14], ['Caller', 18], ['Call Result', 18], ['Call Note', 26], ['Filled By', 18], ['Last Updated', 20]];

  App.exportTab = function (b, ctx) {
    var who = el('select', { id: 'xw', onchange: function () { X.who = who.value; count(); } }, Object.keys(WHO).map(function (k) { return el('option', { value: k, text: WHO[k], selected: X.who === k }); }));
    var cal = el('select', { id: 'xc', onchange: function () { X.caller = cal.value; count(); } }, [['', 'All callers'], ['none', 'No caller']].concat(ctx.data().callers.map(function (c) { return [c.mob, c.name]; })).map(function (o) { return el('option', { value: o[0], text: o[1], selected: X.caller === o[0] }); }));
    var n = el('p', { class: 'lead', 'aria-live': 'polite', style: 'margin:0' }), err = el('p', { class: 'err', role: 'alert', hidden: true });
    var btn = el('button', { class: 'btn', type: 'button', text: 'Download Excel file', onclick: function () {
      err.hidden = true; App.busy(btn, true, 'Getting the latest details\u2026');
      ctx.refresh().then(function () {
        var h = pick(ctx.data()); count();
        if (!h.length) throw new Error('No member matches. Change the choice above.');
        save(book(h, ctx), 'SJSTS Member Family Details ' + today() + '.xlsx'); App.toast('Excel file downloaded'); App.busy(btn, false); count();
      }).catch(function (x) { if (x.code === 'login') return; err.textContent = x.message; err.hidden = false; App.busy(btn, false); });
    } });
    function count() { var h = pick(ctx.data()), r = kin(ctx.data(), h).length; n.textContent = h.length + ' members and ' + r + ' other family members.'; btn.disabled = !h.length; }
    App.fill(b, [el('div', { class: 'sheet enter', style: 'max-width:560px' }, [el('h2', { text: 'Export to Excel' }), el('p', { class: 'lead', text: 'Choose what you need. The file always has the latest details from the Google Sheet.' }),
      el('div', { class: 'field' }, [el('label', { for: 'xw', text: 'Which members' }), who]), el('div', { class: 'field' }, [el('label', { for: 'xc', text: 'Caller' }), cal]), n, err, el('div', { class: 'acts' }, [btn]),
      el('p', { class: 'lead', style: 'margin:14px 0 0', text: 'The file has three sheets: members with their families, members only, and other family members only. It has personal details, so please share it carefully.' })])]);
    count();
  };
  function pick(D) {
    return D.members.filter(function (m) {
      if (X.who === 'live' && m.expired || X.who === 'exp' && !m.expired || X.who === 'done' && (m.expired || m.form !== 'Complete') || X.who === 'left' && (m.expired || m.form === 'Complete') || X.who === 'nomob' && m.f.mob || X.who === 'fresh' && App.isNo(m.mno)) return false;
      return !X.caller || (X.caller === 'none' ? !m.caller : m.caller === X.caller);
    });
  }
  function kin(D, h) { var on = {}; h.forEach(function (m) { on[m.mno] = 1; }); return D.relatives.filter(function (r) { return on[r.under]; }); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }

  function book(h, ctx) {
    var D = ctx.data(), by = {}; D.members.forEach(function (m) { by[m.mno] = m; });
    function name(no) { return by[no] ? (by[no].f.nm || '') + ' ' + (by[no].f.sn || '') : ''; }
    function person(p) { return P.map(function (c) { var v = p.f[c[0]] || ''; return c[0] === 'wa' && v === 'Same as mobile' ? p.f.mob || '' : c[0] === 'dob' ? { d: v } : v; }); }
    function addr(m) { return AD.map(function (c) { return m.f[c[0]] || ''; }); }
    function main(m) { return [{ n: m.mno }, m.rel || '', m.relto ? { n: m.relto } : '', m.relto ? name(m.relto) : ''].concat(person(m), addr(m), [m.status || 'Member', m.form, m.caller ? ctx.cname(m.caller) : '', m.call, m.note || '', m.by || '', m.at || '']); }
    function rel(r) { var m = by[r.under]; return [{ n: r.under }, r.rel, { n: r.under }, name(r.under)].concat(person(r), addr(m)); }
    var ph = P.map(function (c) { return [c[1], c[2]]; }), ah = AD.map(function (c) { return [c[1], c[2]]; }), rh = [['Relation', 16], ['Related To M.No', 11], ['Related To', 22]];
    var ks = kin(D, h), all = [];
    h.forEach(function (m) { var r = main(m); r.splice(1, 0, App.isNo(m.mno) ? 'Member' : 'New member'); all.push(r); ks.forEach(function (k) { if (k.under === m.mno) { var z = rel(k); z.splice(1, 0, 'Family member'); all.push(z); } }); });
    return xlsx([
      { name: 'Members and families', head: [['M.No', 8], ['Type', 15]].concat(rh, ph, ah, END), rows: all },
      { name: 'Members only', head: [['M.No', 8]].concat(rh, ph, ah, END), rows: h.map(main) },
      { name: 'Other family members', head: [['Added Under M.No', 11]].concat(rh, ph, ah), rows: ks.map(rel) }]);
  }

  /* a small Excel writer: plain sheets, bold heading row, filter, real dates */
  function esc(s) { return String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function col(i) { var s = ''; for (i++; i; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; }
  function cell(v, ref, head) {
    if (v && v.n !== undefined) return /^\d+$/.test(v.n) ? '<c r="' + ref + '" s="2"><v>' + v.n + '</v></c>' : cell(v.n, ref);
    if (v && v.d !== undefined) { var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(v.d); return m ? '<c r="' + ref + '" s="3"><v>' + (Date.UTC(+m[1], m[2] - 1, +m[3]) / 864e5 + 25569) + '</v></c>' : cell(v.d, ref); }
    return v === '' || v === undefined || v === null ? '' : '<c r="' + ref + '" t="inlineStr" s="' + (head ? 1 : 0) + '"><is><t xml:space="preserve">' + esc(v) + '</t></is></c>';
  }
  function sheet(s, first) {
    var last = col(s.head.length - 1), rows = [s.head.map(function (h) { return h[0]; })].concat(s.rows);
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView' + (first ? ' tabSelected="1"' : '') + ' workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' +
      s.head.map(function (h, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + h[1] + '" customWidth="1"/>'; }).join('') + '</cols><sheetData>' +
      rows.map(function (r, y) { return '<row r="' + (y + 1) + '"' + (y ? '' : ' ht="32" customHeight="1"') + '>' + r.map(function (v, x) { return cell(v, col(x) + (y + 1), !y); }).join('') + '</row>'; }).join('') +
      '</sheetData><autoFilter ref="A1:' + last + rows.length + '"/><pageSetup paperSize="9" orientation="landscape"/></worksheet>';
  }
  function xlsx(list) {
    var R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', T = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', K = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    var f = [['[Content_Types].xml', T + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' + K + 'sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="' + K + 'styles+xml"/>' + list.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="' + K + 'worksheet+xml"/>'; }).join('') + '</Types>'],
      ['_rels/.rels', T + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="' + R + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', T + '<workbook xmlns="' + M + '" xmlns:r="' + R + '"><sheets>' + list.map(function (s, i) { return '<sheet name="' + esc(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets><definedNames>' + list.map(function (s, i) { return '<definedName name="_xlnm._FilterDatabase" localSheetId="' + i + '" hidden="1">\'' + s.name + '\'!$A$1:$' + col(s.head.length - 1) + '$' + (s.rows.length + 1) + '</definedName>'; }).join('') + '</definedNames></workbook>'],
      ['xl/_rels/workbook.xml.rels', T + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + list.map(function (s, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="' + R + '/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') + '<Relationship Id="rId' + (list.length + 1) + '" Type="' + R + '/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', T + '<styleSheet xmlns="' + M + '"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd\\-mm\\-yyyy"/></numFmts><fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1D3A5F"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="1" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>']];
    list.forEach(function (s, i) { f.push(['xl/worksheets/sheet' + (i + 1) + '.xml', sheet(s, !i)]); });
    return new Blob(zip(f), { type: K + 'sheet' });
  }
  function zip(files) {
    var t = [], e = new TextEncoder(), out = [], dir = [], at = 0;
    for (var i = 0; i < 256; i++) { var c = i; for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; }
    function crc(b) { var c = 0xffffffff; for (var i = 0; i < b.length; i++) c = t[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
    function pack(list) { var n = 0; list.forEach(function (p) { n += p[0]; }); var v = new DataView(new ArrayBuffer(n)), o = 0; list.forEach(function (p) { if (p[0] === 2) v.setUint16(o, p[1], true); else v.setUint32(o, p[1], true); o += p[0]; }); return new Uint8Array(v.buffer); }
    files.forEach(function (f) {
      var n = e.encode(f[0]), b = e.encode(f[1]), x = crc(b), same = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 33], [4, x], [4, b.length], [4, b.length], [2, n.length], [2, 0]];
      var h = pack([[4, 0x04034b50]].concat(same)); out.push(h, n, b);
      dir.push(pack([[4, 0x02014b50], [2, 20]].concat(same, [[2, 0], [2, 0], [2, 0], [4, 0], [4, at]])), n); at += h.length + n.length + b.length;
    });
    var len = dir.reduce(function (s, d) { return s + d.length; }, 0);
    return out.concat(dir, [pack([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, len], [4, at], [2, 0]])]);
  }
  function save(blob, name) { var u = URL.createObjectURL(blob), a = el('a', { href: u, download: name }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000); }
})();
