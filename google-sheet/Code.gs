/**
 * Terapanth Sabha family details: the part that runs inside the Google Sheet.
 * Paste this whole file into Extensions > Apps Script, then follow SETUP.md.
 * The Sheet stays private. The web pages only ever receive what each person is allowed to see.
 */
var PERSON = [
  ['sn', 'Surname'], ['nm', 'Name'], ['np', 'Native Place'], ['fh', 'Father / Husband Name'], ['gd', 'Gender'],
  ['dob', 'Date of Birth'], ['ms', 'Marital Status'], ['edu', 'Education'], ['mob', 'Mobile'], ['wa', 'WhatsApp'], ['occ', 'Occupation'], ['biz', 'Company / Business'], ['oad', 'Office Address']
];
var LATER = ['Education', 'Office Address']; // columns added after the first version
var ADDRESS = [['hs', 'House & Building'], ['st', 'Street / Landmark'], ['ar', 'Area'], ['pin', 'Pincode'], ['city', 'City']];
var OPEN_TO_MEMBER = ['sn', 'nm', 'fh', 'hs', 'st', 'ar', 'pin', 'city']; // everything else is hidden on the member link
var NEEDED = ['sn', 'nm', 'np', 'fh', 'gd', 'dob', 'occ', 'hs', 'ar', 'pin', 'city']; // compulsory for every main member
var NEEDED_REL = ['sn', 'nm', 'gd', 'dob']; // compulsory for other family members
var ADULT = 18, ASK_EDU = 45; // marital status is compulsory from 18 years, education is asked below 45 years
var CHOICES = {
  gd: ['Male', 'Female'],
  edu: ['Not started school', 'School, below 10th', '10th pass', '12th pass', 'Diploma / ITI', 'Graduate', 'Post graduate', 'CA / CS / CMA', 'Doctor, engineer, lawyer or other professional', 'PhD', 'Other'],
  ms: ['Unmarried', 'Married', 'Widowed', 'Divorced', 'Separated'],
  occ: ['Student', 'Job', 'Business', 'Homemaker', 'Retired', 'Not working', 'Child (not in school)'],
  rel: ['Wife', 'Husband', 'Son', 'Daughter', 'Father', 'Mother']
};
var HEAD = 'Head of family', KIN = [HEAD].concat(CHOICES.rel, ['Brother', 'Sister']); // relation between two members who both have a membership number
var LISTED = 704; // the numbers of the first Sabha list: these can never be removed
var CALL = ['Not called', 'Completed', 'Call back', 'No answer', 'Wrong number', 'Refused'];
var DONE = ['Completed', 'Refused', 'Filled by member'];
var T = { M: 'Members', F: 'Family Members', C: 'Callers', H: 'History', S: 'Settings' };
var DAY = 86400000;

/* ---------- Sheet menu and first-time setup ---------- */
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Family Details')
    .addItem('1. Prepare this sheet', 'prepareSheet')
    .addItem('2. Set admin username and password', 'setAdminLogin')
    .addToUi();
}
function prepareSheet() {
  var ss = SpreadsheetApp.getActive(), p = PropertiesService.getScriptProperties();
  p.setProperty('SHEET_ID', ss.getId());
  if (!p.getProperty('SECRET')) p.setProperty('SECRET', Utilities.getUuid() + Utilities.getUuid());
  Object.keys(T).forEach(function (k) {
    var sh = ss.getSheetByName(T[k]);
    if (!sh) throw new Error('The tab "' + T[k] + '" is missing. Import Sabha Database.xlsx again.');
    sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).setNumberFormat('@');
    sh.setFrozenRows(1);
  });
  SpreadsheetApp.getUi().alert('The sheet is ready. Now set the admin username and password.');
}
// adds the newer columns to the sheet; safe to run again
function addNewColumns() {
  [T.M, T.F].forEach(function (n) { addCols_(table_(n), LATER); });
}
function setAdminLogin() {
  var ui = SpreadsheetApp.getUi();
  var u = ui.prompt('Admin username', ui.ButtonSet.OK_CANCEL);
  if (u.getSelectedButton() !== ui.Button.OK) return;
  var w = ui.prompt('Admin password (at least 8 characters)', ui.ButtonSet.OK_CANCEL);
  if (w.getSelectedButton() !== ui.Button.OK) return;
  var user = u.getResponseText().trim(), pass = w.getResponseText();
  if (!user || pass.length < 8) { ui.alert('Not saved. The username cannot be empty and the password needs at least 8 characters.'); return; }
  saveAdmin_(user, pass);
  ui.alert('Admin login saved. Anyone already logged in as admin must log in again.');
}
function saveAdmin_(user, pass) {
  var salt = Utilities.getUuid();
  PropertiesService.getScriptProperties().setProperties({ ADMIN_USER: user.toLowerCase(), ADMIN_SALT: salt, ADMIN_HASH: hash_(pass, salt) });
}
function hash_(pass, salt) {
  var h = salt + pass;
  for (var i = 0; i < 300; i++) h = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + h, Utilities.Charset.UTF_8));
  return h;
}

/* ---------- Requests ---------- */
function doGet() { return out_({ ok: true, message: 'Family details service is running.' }); }
function doPost(e) {
  try {
    var q = JSON.parse(e.postData.contents), f = API[q.action];
    if (!API.hasOwnProperty(q.action)) fail_('Unknown request.');
    var r = f(q); r.ok = true;
    return out_(r);
  } catch (x) {
    if (x && x.say) return out_({ ok: false, error: x.say, code: x.code || '' });
    console.error(x && x.stack || x);
    return out_({ ok: false, error: 'Something went wrong while saving. Please try again.', code: 'server' });
  }
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function fail_(msg, code) { throw { say: msg, code: code }; }

/* ---------- Sheet reading and writing ---------- */
var BOOK_;
function book_() { return BOOK_ || (BOOK_ = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('SHEET_ID'))); }
function table_(name) {
  var sh = book_().getSheetByName(name), v = sh.getDataRange().getDisplayValues(), head = v[0], col = {};
  head.forEach(function (h, i) { col[h] = i; });
  var rows = [];
  for (var i = 1; i < v.length; i++) if (v[i][0] !== '') rows.push({ row: i + 1, v: v[i] });
  return {
    sh: sh, col: col, rows: rows, head: head,
    get: function (r, h) { return r.v[col[h]] || ''; },
    set: function (r, h, x) { x = clean_(x); r.v[col[h]] = x; sh.getRange(r.row, col[h] + 1).setNumberFormat('@').setValue(x); }
  };
}
function append_(name, rows) {
  if (!rows.length) return;
  var sh = book_().getSheetByName(name), at = sh.getLastRow() + 1;
  rows = rows.map(function (r) { return r.map(clean_); });
  if (at + rows.length - 1 > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), rows.length + 200);
  sh.getRange(at, 1, rows.length, rows[0].length).setNumberFormat('@').setValues(rows);
}
// text only: never let typed text turn into a sheet formula
function clean_(x) { return String(x === null || x === undefined ? '' : x).replace(/[\u0000-\u001f]+/g, ' ').replace(/^[=+\-@\s]+/, '').trim().slice(0, 300); }
function now_() { return Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd HH:mm:ss'); }
function locked_(fn) {
  var l = LockService.getScriptLock();
  if (!l.tryLock(20000)) fail_('Many people are saving right now. Please try again in a few seconds.', 'busy');
  try { var r = fn(); SpreadsheetApp.flush(); return r; } finally { l.releaseLock(); }
}

/* ---------- Who is asking ---------- */
function sign_(o) {
  var body = Utilities.base64EncodeWebSafe(JSON.stringify(o), Utilities.Charset.UTF_8);
  return body + '.' + mac_(body);
}
function mac_(s) { return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(s, PropertiesService.getScriptProperties().getProperty('SECRET'))); }
function who_(q, role) {
  var p = String(q.token || '').split('.'), o;
  if (p.length !== 2 || mac_(p[0]) !== p[1]) fail_('Please enter your details again.', 'login');
  o = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(p[0])).getDataAsString());
  if (o.e < Date.now() || (role && o.r !== role)) fail_('Please enter your details again.', 'login');
  if (o.r === 'admin' && o.h !== adminMark_()) fail_('Please log in again.', 'login');
  if (o.r === 'caller' && !caller_(o.m)) fail_('This number is not active as a caller. Please contact the admin.', 'login');
  return o;
}
function adminMark_() { return String(PropertiesService.getScriptProperties().getProperty('ADMIN_HASH')).slice(0, 12); }
function caller_(mob) {
  var t = table_(T.C), r = t.rows.filter(function (x) { return digits_(t.get(x, 'Mobile')) === mob && t.get(x, 'Active') === 'Yes'; })[0];
  return r ? { mob: mob, name: t.get(r, 'Name') } : null;
}
function digits_(s) { s = String(s || '').replace(/\D/g, ''); return s.length > 10 ? s.slice(-10) : s; }
function limit_(key, max, minutes) {
  var c = CacheService.getScriptCache(), n = Number(c.get(key) || 0) + 1;
  c.put(key, String(n), minutes * 60);
  if (n > max) fail_('Too many attempts. Please wait ' + minutes + ' minutes and try again.', 'wait');
}
function enter_(q) {
  var mob = digits_(q.mobile), name = clean_(q.name).slice(0, 60);
  if (!/^[6-9]\d{9}$/.test(mob)) fail_('Enter a 10-digit mobile number.');
  if (name.length < 2) fail_('Enter your name.');
  return { mob: mob, name: name };
}

/* ---------- What must be filled ---------- */
// age in full years; when only the year is known, the year difference; null when not known
function age_(dob) {
  var m = /^(\d{4})(?:-(\d\d-\d\d))?$/.exec(dob || ''); if (!m) return null;
  var t = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
  return Number(t.slice(0, 4)) - Number(m[1]) - (m[2] && t.slice(5) < m[2] ? 1 : 0);
}
function needs_(main, dob) {
  var a = age_(dob), n = (main ? NEEDED : NEEDED_REL).slice();
  if (a === null ? main : a >= ADULT) n.push('ms');
  if (a !== null && a < ASK_EDU) n.push('edu');
  return Object.keys(titles_()).filter(function (k) { return n.indexOf(k) >= 0; }); // in the order of the form
}
function titles_() { var by = {}; PERSON.concat(ADDRESS).forEach(function (d) { by[d[0]] = d[1]; }); return by; }

/* ---------- Turning rows into what each person may see ---------- */
function memberRow_(t, r, hide) {
  var o = { id: 'M' + t.get(r, 'M.No'), mno: t.get(r, 'M.No'), listed: t.get(r, 'Name in List'), status: t.get(r, 'List Status'), expired: t.get(r, 'List Status') === 'Expired', form: form_(t, r), linked: linked_(t, r), rel: t.get(r, 'Relation'), relto: t.get(r, 'Related To M.No') };
  fields_(o, t, r, PERSON.concat(ADDRESS), hide); ages_(o, t, r);
  if (!hide) {
    o.fam = t.get(r, 'Family No'); o.grp = t.get(r, 'Call Group'); o.caller = digits_(t.get(r, 'Caller Mobile')); o.call = t.get(r, 'Call Status') || 'Not called';
    o.back = t.get(r, 'Call Back On'); o.note = t.get(r, 'Call Note'); o.by = t.get(r, 'Filled By'); o.via = t.get(r, 'Filled Through'); o.at = t.get(r, 'Last Updated');
  }
  return o;
}
// more than one living member in the same family: then each one's relation is needed
function linked_(t, r) {
  if (!t.kin) { t.kin = {}; t.rows.forEach(function (x) { if (t.get(x, 'List Status') !== 'Expired') { var f = t.get(x, 'Family No'); t.kin[f] = (t.kin[f] || 0) + 1; } }); }
  return t.get(r, 'List Status') !== 'Expired' && t.kin[t.get(r, 'Family No')] > 1;
}
function form_(t, r) { var s = t.get(r, 'Form Status'); return s === 'Complete' && (linked_(t, r) && !t.get(r, 'Relation') || formStatus_(t, r) !== 'Complete') ? 'Partly filled' : s; }
// the pages only need to know which boxes to ask, also where the date of birth itself is hidden
function ages_(o, t, r) { var a = age_(t.get(r, 'Date of Birth')); o.adult = a === null ? null : a >= ADULT; o.young = a === null ? null : a < ASK_EDU; }
// newer columns are added at the end of a tab the first time they are needed
function addCols_(t, list) {
  list.forEach(function (h) {
    if (h in t.col) return;
    var c = t.sh.getLastColumn() + 1;
    if (c > t.sh.getMaxColumns()) t.sh.insertColumnsAfter(t.sh.getMaxColumns(), 1);
    t.sh.getRange(1, 1).copyTo(t.sh.getRange(1, c), { formatOnly: true });
    t.sh.getRange(1, c).setValue(h); t.col[h] = c - 1; t.head[c - 1] = h;
  });
}
function kin_(d, w, r, q, mno, log) {
  var t = d.m, was = t.get(r, 'Relation'), to0 = t.get(r, 'Related To M.No'), rel = q.rel === undefined || q.rel === null ? was : clean_(q.rel), to = clean_(q.relto);
  if (!rel) { if (w.r === 'member') return 0; to = ''; }
  else if (KIN.indexOf(rel) < 0) fail_('Please choose the relation from the list.');
  if (rel === HEAD) to = '';
  else if (rel && !(q.rel === undefined || q.rel === null)) { if (!to || to === mno) fail_('Choose whose ' + rel.toLowerCase() + ' this member is.'); mayEdit_(d, w, to); }
  else if (rel) to = to0;
  if (rel === was && to === to0) return 0;
  addCols_(t, ['Relation', 'Related To M.No']);
  var who = t.get(r, 'Name in List');
  if (rel !== was) { t.set(r, 'Relation', rel); log.push(hist_(w, mno, 'M' + mno, who, 'Relation', was, rel)); }
  if (to !== to0) { t.set(r, 'Related To M.No', to); log.push(hist_(w, mno, 'M' + mno, who, 'Related To M.No', to0, to)); }
  return 1;
}
function relRow_(t, r, hide) {
  var o = { id: 'F' + t.get(r, 'ID'), under: t.get(r, 'Added Under M.No'), rel: t.get(r, 'Relation') };
  fields_(o, t, r, PERSON, hide); ages_(o, t, r);
  return o;
}
function fields_(o, t, r, list, hide) {
  o.f = {}; o.has = [];
  list.forEach(function (d) {
    var v = t.get(r, d[1]);
    if (v) o.has.push(d[0]);
    if (!hide || OPEN_TO_MEMBER.indexOf(d[0]) >= 0) o.f[d[0]] = v;
    else if (d[0] === 'mob' && v) o.mask = 'xxxxxxxx' + v.slice(-2);
  });
}
// an entry that the admin removed stays in the sheet but is never shown or used
function load_() {
  var d = { m: table_(T.M), f: table_(T.F) };
  d.m.all = d.m.rows; d.m.rows = d.m.all.filter(function (r) { return d.m.get(r, 'List Status') !== 'Removed'; });
  return d;
}
function mno_(d, v) {
  v = clean_(v);
  if (!/^[1-9]\d{0,4}$/.test(v)) fail_('The membership number must be a number, like 705.');
  if (find_({ rows: d.m.all, get: d.m.get }, 'M.No', v)) fail_('Membership number ' + v + ' is already used.');
  return v;
}
// people without a membership number are kept as N1, N2, N3...
function nextNew_(d) { return 'N' + (d.m.all.reduce(function (n, r) { var x = /^N(\d+)$/.exec(d.m.get(r, 'M.No')); return x ? Math.max(n, Number(x[1])) : n; }, 0) + 1); }
// a new entry gets its membership number later: change it everywhere
function number_(d, r, to, w, log) {
  var from = d.m.get(r, 'M.No');
  if (!/^N\d+$/.test(from)) fail_('This member already has a membership number.');
  to = mno_(d, to);
  d.m.all.forEach(function (x) { ['Family No', 'Call Group', 'Related To M.No'].forEach(function (h) { if (h in d.m.col && d.m.get(x, h) === from) d.m.set(x, h, to); }); });
  d.f.rows.forEach(function (x) { if (d.f.get(x, 'Added Under M.No') === from) d.f.set(x, 'Added Under M.No', to); });
  d.m.set(r, 'M.No', to); if (d.m.get(r, 'List Status') === 'New') d.m.set(r, 'List Status', 'Member');
  log.push(hist_(w, to, 'M' + to, d.m.get(r, 'Name in List'), 'Membership Number', from, to));
  return to;
}
// the numbers that a mobile opens on the member link
function keys_(d, mob) {
  var k = [];
  d.m.rows.forEach(function (r) { if (d.m.get(r, 'Mobile') === mob) k.push(d.m.get(r, 'M.No')); });
  d.f.rows.forEach(function (r) { if (d.f.get(r, 'Mobile') === mob && d.f.get(r, 'Removed') !== 'Yes') k.push(d.f.get(r, 'Added Under M.No')); });
  return k;
}
function people_(d, pick, hide) {
  var ok = {}, ms = [], np = {};
  d.m.rows.forEach(function (r) { if (pick(r)) { ok[d.m.get(r, 'M.No')] = 1; np[d.m.get(r, 'M.No')] = d.m.get(r, 'Native Place'); ms.push(memberRow_(d.m, r, hide)); } });
  var fs = d.f.rows.filter(function (r) { return ok[d.f.get(r, 'Added Under M.No')] && d.f.get(r, 'Removed') !== 'Yes'; }).map(function (r) { var o = relRow_(d.f, r, hide); if (!hide && !o.f.np) o.f.np = np[o.under]; return o; }); // native place: same as the main member
  return { members: ms, relatives: fs };
}
// member link: the M.Nos of this mobile, and their father/mother/husband/wife/son/daughter in the list
function memberPick_(d, w) {
  var fam = {};
  d.m.rows.forEach(function (r) { if (w.k.indexOf(d.m.get(r, 'M.No')) >= 0) fam[d.m.get(r, 'Family No')] = 1; });
  return function (r) { return fam[d.m.get(r, 'Family No')] && d.m.get(r, 'List Status') !== 'Expired'; };
}
function pickFor_(d, w) {
  if (w.r === 'admin') return function () { return true; };
  if (w.r === 'caller') return function (r) { return digits_(d.m.get(r, 'Caller Mobile')) === w.m; };
  return memberPick_(d, w);
}

/* ---------- Checking what was typed ---------- */
function check_(k, v) {
  v = clean_(v);
  if (!v) return '';
  var name = {}; PERSON.concat(ADDRESS).forEach(function (d) { name[d[0]] = d[1]; });
  if (k === 'mob') { v = digits_(v); if (!/^[6-9]\d{9}$/.test(v)) fail_('Mobile must be a 10-digit number.'); }
  if (k === 'wa' && v !== 'Same as mobile') { v = digits_(v); if (!/^[6-9]\d{9}$/.test(v)) fail_('WhatsApp number must be a 10-digit number.'); }
  if (k === 'pin' && !/^[1-9]\d{5}$/.test(v)) fail_('Pincode must be 6 digits.');
  if (k === 'dob') {
    var m = v.match(/^(\d{4})(?:-(\d\d)-(\d\d))?$/), y = m && Number(m[1]), today = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
    if (!m || y < 1900) fail_('Date of birth is not correct.');
    if (m[2]) { var dt = new Date(Date.UTC(y, m[2] - 1, m[3])); if (dt.getUTCMonth() !== m[2] - 1 || dt.getUTCDate() !== Number(m[3])) fail_('That date does not exist. Please check the date of birth.'); }
    if (v > today.slice(0, v.length)) fail_('Date of birth cannot be in the future.');
  }
  if (CHOICES[k] && CHOICES[k].indexOf(v) < 0) fail_('Please choose ' + (name[k] || 'the relation') + ' from the list.');
  return v.slice(0, 150);
}
function changes_(q, allowed) {
  var o = {}, c = q.changes || {};
  allowed.forEach(function (d) { if (Object.prototype.hasOwnProperty.call(c, d[0])) o[d[0]] = check_(d[0], c[d[0]]); });
  return o;
}
// compulsory boxes: filled now, or already saved. Address-only changes are not stopped.
function must_(t, r, ch, main, w) {
  if (!PERSON.some(function (d) { return d[0] in ch; })) return;
  var by = titles_(), val = function (k) { var old = r ? t.get(r, by[k]) : ''; return k in ch ? ch[k] || (w.r === 'member' ? old : '') : old; };
  var miss = (w.r === 'admin' ? ['sn', 'nm'] : needs_(main, val('dob'))).filter(function (k) { return !val(k); }); // the admin may save a half-filled form
  if (miss.length) fail_('Please fill: ' + miss.map(function (k) { return by[k]; }).join(', ') + '.', 'missing');
}
function hist_(w, mno, pid, person, field, a, b) {
  return [now_(), w.n, w.m || '', { member: 'Member link', caller: 'Caller', admin: 'Admin' }[w.r], mno, pid, person, field, a, b];
}
function find_(t, h, v) { return t.rows.filter(function (r) { return t.get(r, h) === String(v); })[0]; }
function formStatus_(t, r) {
  var by = titles_();
  return needs_(true, t.get(r, by.dob)).every(function (k) { return t.get(r, by[k]); }) ? 'Complete' : 'Partly filled';
}
function apply_(t, r, list, ch, w, mno, pid, log) {
  var n = 0, person = pid.charAt(0) === 'M' ? t.get(r, 'Name in List') : (t.get(r, 'Name') + ' ' + t.get(r, 'Surname')).trim();
  list.forEach(function (d) {
    if (!(d[0] in ch)) return;
    var old = t.get(r, d[1]), v = ch[d[0]];
    if (v === old || (w.r === 'member' && v === '')) return; // on the member link an empty box never removes saved details
    t.set(r, d[1], v); n++;
    log.push(hist_(w, mno, pid, person, d[1], old, v));
  });
  return n;
}
// other family members have the native place of the main member
function sameNative_(d, mno, log, w) {
  var r = find_(d.m, 'M.No', mno), np = r && d.m.get(r, 'Native Place'); if (!np) return;
  d.f.rows.forEach(function (x) {
    if (d.f.get(x, 'Added Under M.No') !== String(mno) || d.f.get(x, 'Removed') === 'Yes' || d.f.get(x, 'Native Place')) return;
    d.f.set(x, 'Native Place', np); log.push(hist_(w, mno, 'F' + d.f.get(x, 'ID'), (d.f.get(x, 'Name') + ' ' + d.f.get(x, 'Surname')).trim(), 'Native Place', '', np));
  });
}
// a correction or an undo must not make an untouched form look like it was filled
function keepForm_(t, r) {
  var s = formStatus_(t, r);
  if (s === 'Complete' || t.get(r, 'Form Status') !== 'Not started') t.set(r, 'Form Status', s);
}
function stamp_(t, r, w) {
  t.set(r, 'Form Status', formStatus_(t, r)); t.set(r, 'Filled By', w.n);
  t.set(r, 'Filled Through', { member: 'Member link', caller: 'Caller', admin: 'Admin' }[w.r]); t.set(r, 'Last Updated', now_());
}
function mayEdit_(d, w, mno) {
  var r = find_(d.m, 'M.No', mno);
  if (!r || !pickFor_(d, w)(r)) fail_('You cannot open this membership number.', 'denied');
  return r;
}

/* ---------- What the pages can ask for ---------- */
var API = {
  settings: function () {
    var t = table_(T.S), o = {};
    t.rows.forEach(function (r) { o[r.v[0]] = r.v[1]; });
    return { heading: o['Heading'] || 'Family Details', support: digits_(o['Support WhatsApp']) };
  },
  memberEnter: function (q) {
    var p = enter_(q), d = load_(), k = keys_(d, p.mob);
    var w = { r: 'member', m: p.mob, n: p.name, k: k, e: Date.now() + DAY };
    var got = k.length ? people_(d, memberPick_(d, w), true) : { members: [] };
    if (!got.members.length) { limit_('miss', 150, 10); fail_('This mobile number is not in our list. Check the number, or press Add new below.', 'notfound'); }
    append_(T.H, [hist_(w, k.join(', '), '', '', 'Opened the form', '', '')]);
    got.token = sign_(w);
    return got;
  },
  // someone who is not in the list. On the member link no login is needed; the admin may also give a membership number.
  addNew: function (q) {
    var boss = q.by === 'admin', w = boss ? who_(q, 'admin') : null, all = PERSON.concat(ADDRESS), ch = changes_(q, all), by = titles_();
    var miss = (boss ? ['sn', 'nm'] : needs_(true, ch.dob).concat(['mob'])).filter(function (k) { return !ch[k]; });
    if (miss.length) fail_('Please fill: ' + miss.map(function (k) { return by[k]; }).join(', ') + '.', 'missing');
    if (!boss) { limit_('new' + ch.mob, 5, 10); limit_('new', 60, 10); w = { r: 'member', m: ch.mob, n: (ch.nm + ' ' + ch.sn).slice(0, 60), e: Date.now() + DAY }; }
    return locked_(function () {
      var d = load_(), t = d.m; addCols_(t, LATER); var k = ch.mob ? keys_(d, ch.mob) : [], same;
      if (k.length && !(boss && q.sure === true)) {
        same = t.rows.filter(memberPick_(d, { k: k }))[0];
        if (same && !boss) fail_('This mobile number is already in our list. Go back, open your form with it and use Add a family member.', 'exists');
        if (same) fail_('This mobile number is already with ' + t.get(same, 'Name in List') + ' (' + t.get(same, 'M.No') + ').', 'exists');
      }
      var no = boss && clean_(q.mno) ? mno_(d, q.mno) : nextNew_(d), full = [ch.nm, ch.fh, ch.sn].filter(Boolean).join(' '), v = {};
      all.forEach(function (x) { v[x[1]] = ch[x[0]] || ''; });
      v['M.No'] = no; v['Name in List'] = full; v['List Status'] = no.charAt(0) === 'N' ? 'New' : 'Member'; v['Family No'] = no; v['Call Group'] = no;
      v['Form Status'] = needs_(true, ch.dob).every(function (x) { return ch[x]; }) ? 'Complete' : 'Partly filled'; v['Call Status'] = 'Not called';
      v['Filled By'] = w.n; v['Filled Through'] = boss ? 'Admin' : 'Member link'; v['Last Updated'] = now_();
      append_(T.M, [t.head.map(function (h) { return v[h] || ''; })]);
      append_(T.H, [hist_(w, no, 'M' + no, full, 'Added new', '', full)]);
      SpreadsheetApp.flush();
      d = load_();
      if (boss) return { member: memberRow_(d.m, find_(d.m, 'M.No', no), false) };
      w.k = [no];
      var got = people_(d, memberPick_(d, w), true); got.token = sign_(w);
      return got;
    });
  },
  callerEnter: function (q) {
    var p = enter_(q);
    limit_('caller' + p.mob, 30, 10);
    if (!caller_(p.mob)) fail_('This number is not added as a caller. Please contact the admin.', 'notfound');
    var w = { r: 'caller', m: p.mob, n: p.name, e: Date.now() + 30 * DAY };
    append_(T.H, [hist_(w, '', '', '', 'Opened the caller list', '', '')]);
    return { token: sign_(w), name: p.name };
  },
  adminEnter: function (q) {
    var p = PropertiesService.getScriptProperties();
    limit_('admin', 10, 15);
    if (!p.getProperty('ADMIN_HASH')) fail_('The admin login is not set yet. Set it from the Family Details menu in the Google Sheet.');
    if (clean_(q.username).toLowerCase() !== p.getProperty('ADMIN_USER') || hash_(String(q.password || ''), p.getProperty('ADMIN_SALT')) !== p.getProperty('ADMIN_HASH')) fail_('Username or password is not correct.');
    CacheService.getScriptCache().remove('admin');
    return { token: sign_({ r: 'admin', n: 'Admin (' + p.getProperty('ADMIN_USER') + ')', h: adminMark_(), e: Date.now() + DAY / 2 }) };
  },
  open: function (q) {
    var w = who_(q), d = load_(), o = people_(d, pickFor_(d, w), w.r === 'member');
    if (w.r === 'admin') o.callers = callers_();
    return o;
  },
  save: function (q) {
    var w = who_(q);
    return locked_(function () {
      var d = load_(), log = [], id = String(q.id || ''), hide = w.r === 'member', r, mr;
      addCols_(id.charAt(0) === 'M' ? d.m : d.f, LATER);
      if (id.charAt(0) === 'M') {
        mr = mayEdit_(d, w, id.slice(1));
        var all = PERSON.concat(ADDRESS), ch = changes_(q, all);
        var fix = w.r === 'admin' && q.fix === true, stat = fix && q.changes && q.changes.stat, was = d.m.get(mr, 'List Status');
        var isNew = id.charAt(1) === 'N', may = [isNew ? 'New' : 'Member', 'Expired'].concat(isNew || Number(id.slice(1)) > LISTED ? ['Removed'] : []);
        if (stat && may.indexOf(stat) < 0) fail_('Choose the status from the list.');
        if (!fix) must_(d.m, mr, ch, true, w);
        if (w.r !== 'admin' && linked_(d.m, mr) && !clean_(q.rel) && !d.m.get(mr, 'Relation') && PERSON.some(function (x) { return x[0] in ch; })) fail_('Please fill: Relation in the family. If you cannot see this box, refresh the page once.', 'missing');
        var kin = fix ? 0 : kin_(d, w, mr, q, id.slice(1), log);
        var n = kin + apply_(d.m, mr, all, ch, w, id.slice(1), id, log);
        if (stat && stat !== was) { d.m.set(mr, 'List Status', stat); d.m.kin = null; n++; log.push(hist_(w, id.slice(1), id, d.m.get(mr, 'Name in List'), 'List Status', was, stat)); }
        if (fix && q.changes && clean_(q.changes.mno)) { number_(d, mr, q.changes.mno, w, log); n++; }
        if (n && fix) { keepForm_(d.m, mr); d.m.set(mr, 'Last Updated', now_()); } else if (n) stamp_(d.m, mr, w);
        sameNative_(d, d.m.get(mr, 'M.No'), log, w);
        append_(T.H, log);
        return { member: memberRow_(d.m, mr, hide) };
      }
      var under, c = changes_(q, PERSON);
      if (id === 'new') {
        under = String(q.under); mayEdit_(d, w, under);
        var rel = check_('rel', q.rel);
        if (!rel) fail_('Choose the relation.');
        must_(null, null, c, false, w);
        if (!c.sn || !c.nm) fail_('Surname and name are needed.');
        var nid = Utilities.getUuid().slice(0, 8);
        var nv = { 'ID': nid, 'Added Under M.No': under, 'Relation': rel, 'Added By': w.n, 'Last Updated': now_() };
        PERSON.forEach(function (x) { nv[x[1]] = c[x[0]] || ''; });
        if (!nv['Native Place']) nv['Native Place'] = d.m.get(find_(d.m, 'M.No', under), 'Native Place');
        append_(T.F, [d.f.head.map(function (h) { return nv[h] || ''; })]);
        log.push(hist_(w, under, 'F' + nid, c.nm + ' ' + c.sn, 'Added as ' + rel, '', c.nm + ' ' + c.sn));
        append_(T.H, log);
        SpreadsheetApp.flush();
        var t = table_(T.F);
        return { relative: relRow_(t, find_(t, 'ID', nid), hide) };
      }
      r = find_(d.f, 'ID', id.slice(1));
      if (!r || d.f.get(r, 'Removed') === 'Yes') fail_('This person was not found. Please reload.', 'denied');
      under = d.f.get(r, 'Added Under M.No'); mayEdit_(d, w, under);
      must_(d.f, r, c, false, w);
      if (q.rel && check_('rel', q.rel) !== d.f.get(r, 'Relation')) { log.push(hist_(w, under, id, d.f.get(r, 'Name'), 'Relation', d.f.get(r, 'Relation'), q.rel)); d.f.set(r, 'Relation', q.rel); }
      if (w.r !== 'admin') delete c.np;
      if (apply_(d.f, r, PERSON, c, w, under, id, log) || log.length) d.f.set(r, 'Last Updated', now_());
      sameNative_(d, under, log, w);
      append_(T.H, log);
      return { relative: relRow_(d.f, r, hide) };
    });
  },
  remove: function (q) {
    var w = who_(q);
    return locked_(function () {
      var d = load_(), r = find_(d.f, 'ID', String(q.id).slice(1));
      if (!r) fail_('This person was not found. Please reload.');
      var under = d.f.get(r, 'Added Under M.No'); mayEdit_(d, w, under);
      d.f.set(r, 'Removed', 'Yes'); d.f.set(r, 'Last Updated', now_());
      append_(T.H, [hist_(w, under, q.id, (d.f.get(r, 'Name') + ' ' + d.f.get(r, 'Surname')).trim(), 'Removed', 'No', 'Yes')]);
      return {};
    });
  },
  // admin: this member (and everyone already connected with him) joins the family of another membership number
  link: function (q) {
    var w = who_(q, 'admin');
    return locked_(function () {
      var d = load_(), t = d.m, a = find_(t, 'M.No', String(q.id || '').slice(1)), b = find_(t, 'M.No', clean_(q.to)), log = [];
      if (!a || !b) fail_('This membership number was not found.');
      var an = t.get(a, 'M.No'), bn = t.get(b, 'M.No'), F = 'Family No', G = 'Call Group';
      if (an === bn) fail_('Choose two different membership numbers.');
      if (!clean_(q.rel) || clean_(q.rel) === HEAD) fail_('Choose the relation.');
      var af = t.get(a, F), ag = t.get(a, G), bf = t.get(b, F), bg = t.get(b, G);
      if (af === bf && ag === bg) fail_('These two are already in the same family.');
      kin_(d, w, a, { rel: q.rel, relto: bn }, an, log);
      t.rows.forEach(function (r) { if (af !== bf && t.get(r, F) === af) t.set(r, F, bf); if (ag !== bg && t.get(r, G) === ag) t.set(r, G, bg); });
      t.kin = null;
      // one family has one caller and one call result: a family that still needs a call stays open
      var all = t.rows.filter(function (r) { return t.get(r, G) === bg; }), C = 'Caller Mobile', S = 'Call Status';
      var caller = t.get(b, C) || t.get(a, C), open = all.filter(function (r) { return t.get(r, 'List Status') !== 'Expired' && DONE.indexOf(t.get(r, S)) < 0; });
      var from = open.filter(function (r) { return t.get(r, S) !== 'Not called'; })[0] || open[0] || b, st = {};
      [S, 'Call Back On', 'Call Note'].forEach(function (h) { st[h] = t.get(from, h); });
      all.forEach(function (r) {
        var no = t.get(r, 'M.No');
        if (t.get(r, C) !== caller) { log.push(hist_(w, no, 'M' + no, t.get(r, 'Name in List'), 'Caller', t.get(r, C), caller)); t.set(r, C, caller); }
        if (t.get(r, S) !== st[S]) log.push(hist_(w, no, 'M' + no, t.get(r, 'Name in List'), S, t.get(r, S), st[S]));
        Object.keys(st).forEach(function (h) { if (t.get(r, h) !== st[h]) t.set(r, h, st[h]); });
      });
      log.push(hist_(w, an, 'M' + an, t.get(a, 'Name in List'), 'Linked', '', clean_(q.rel) + ' of ' + t.get(b, 'Name in List') + ' (' + bn + ')'));
      append_(T.H, log);
      return {};
    });
  },
  // admin: take one member out of the family; nothing that was filled is lost
  unlink: function (q) {
    var w = who_(q, 'admin');
    return locked_(function () {
      var d = load_(), t = d.m, a = find_(t, 'M.No', String(q.id || '').slice(1)), log = [], used = {}, R = 'Relation', L = 'Related To M.No';
      if (!a) fail_('This membership number was not found.');
      var no = t.get(a, 'M.No'), mates = t.rows.filter(function (r) { return r !== a && (t.get(r, 'Family No') === t.get(a, 'Family No') || t.get(r, 'Call Group') === t.get(a, 'Call Group')); });
      if (!mates.length) fail_('This member is not linked with anyone.');
      d.m.all.forEach(function (r) { if (r !== a) { used[t.get(r, 'Family No')] = 1; used[t.get(r, 'Call Group')] = 1; } });
      var id = no, i = 0; while (used[id]) id = no + '-' + (++i);
      t.set(a, 'Family No', id); t.set(a, 'Call Group', id); t.kin = null;
      [a].concat(mates.filter(function (r) { return t.get(r, L) === no; })).forEach(function (r) {
        if (!t.get(r, R) && !t.get(r, L)) return;
        var n = t.get(r, 'M.No'); log.push(hist_(w, n, 'M' + n, t.get(r, 'Name in List'), R, t.get(r, R), '')); t.set(r, R, ''); t.set(r, L, '');
      });
      log.push(hist_(w, no, 'M' + no, t.get(a, 'Name in List'), 'Link removed', mates.map(function (r) { return t.get(r, 'M.No'); }).join(', '), ''));
      append_(T.H, log);
      return {};
    });
  },
  // same person holding two membership numbers: copy details without showing them
  copy: function (q) {
    var w = who_(q);
    return locked_(function () {
      var d = load_(); addCols_(d.m, LATER); var a = mayEdit_(d, w, q.from), b = mayEdit_(d, w, q.to), log = [], ch = {}, all = PERSON.concat(ADDRESS);
      if (d.m.get(a, 'Name in List') !== d.m.get(b, 'Name in List')) fail_('Details can be copied only between two numbers with the same name.');
      all.forEach(function (x) { if (d.m.get(a, x[1])) ch[x[0]] = d.m.get(a, x[1]); });
      if (apply_(d.m, b, all, ch, w, String(q.to), 'M' + q.to, log)) stamp_(d.m, b, w);
      append_(T.H, log);
      return { member: memberRow_(d.m, b, w.r === 'member') };
    });
  },
  finish: function (q) {
    var w = who_(q, 'member');
    return locked_(function () {
      var d = load_(), pick = memberPick_(d, w), mine = d.m.rows.filter(pick), grp = {}, log = [];
      var left = mine.filter(function (r) { return form_(d.m, r) !== 'Complete'; }).map(function (r) { return d.m.get(r, 'M.No'); });
      mine.forEach(function (r) { grp[d.m.get(r, 'Call Group')] = 1; });
      if (!left.length) d.m.rows.forEach(function (r) {
        if (!grp[d.m.get(r, 'Call Group')] || d.m.get(r, 'List Status') === 'Expired') return;
        if (form_(d.m, r) !== 'Complete') delete grp[d.m.get(r, 'Call Group')];
      });
      if (!left.length) d.m.rows.forEach(function (r) {
        if (!grp[d.m.get(r, 'Call Group')] || DONE.indexOf(d.m.get(r, 'Call Status')) >= 0) return;
        log.push(hist_(w, d.m.get(r, 'M.No'), 'M' + d.m.get(r, 'M.No'), d.m.get(r, 'Name in List'), 'Call Status', d.m.get(r, 'Call Status'), 'Filled by member'));
        d.m.set(r, 'Call Status', 'Filled by member');
      });
      append_(T.H, log);
      return { left: left };
    });
  },
  callStatus: function (q) {
    var w = who_(q);
    if (w.r === 'member') fail_('Not allowed.', 'denied');
    if (CALL.indexOf(q.status) < 0) fail_('Choose the result of the call.');
    var back = q.status === 'Call back' ? clean_(q.back) : '', note = clean_(q.note);
    if (q.status === 'Call back' && !/^\d{4}-\d\d-\d\d( \d\d:\d\d)?$/.test(back)) fail_('Choose the date to call back.');
    return locked_(function () {
      var d = load_(), pick = pickFor_(d, w), log = [], hit = d.m.rows.filter(function (r) { return pick(r) && d.m.get(r, 'Call Group') === String(q.grp); });
      if (!hit.length) fail_('This family is no longer assigned to you. Please reload.', 'denied');
      hit.forEach(function (r) {
        log.push(hist_(w, d.m.get(r, 'M.No'), 'M' + d.m.get(r, 'M.No'), d.m.get(r, 'Name in List'), 'Call Status', d.m.get(r, 'Call Status'), q.status + (back ? ' on ' + back : '') + (note ? ' (' + note + ')' : '')));
        d.m.set(r, 'Call Status', q.status); d.m.set(r, 'Call Back On', back); d.m.set(r, 'Call Note', note);
      });
      append_(T.H, log);
      return {};
    });
  },
  addCaller: function (q) {
    var w = who_(q, 'admin'), p = enter_(q);
    return locked_(function () {
      var t = table_(T.C), r = t.rows.filter(function (x) { return digits_(t.get(x, 'Mobile')) === p.mob; })[0];
      if (r) { t.set(r, 'Name', p.name); t.set(r, 'Active', 'Yes'); } else append_(T.C, [[p.mob, p.name, 'Yes', now_()]]);
      append_(T.H, [hist_(w, '', '', p.name, 'Caller added', '', p.mob)]);
      SpreadsheetApp.flush();
      return { callers: callers_() };
    });
  },
  setCaller: function (q) {
    var w = who_(q, 'admin');
    return locked_(function () {
      var t = table_(T.C), r = t.rows.filter(function (x) { return digits_(t.get(x, 'Mobile')) === digits_(q.mobile); })[0];
      if (!r) fail_('Caller not found.');
      t.set(r, 'Active', q.active ? 'Yes' : 'No');
      append_(T.H, [hist_(w, '', '', t.get(r, 'Name'), 'Caller access', q.active ? 'No' : 'Yes', q.active ? 'Yes' : 'No')]);
      return { callers: callers_() };
    });
  },
  // plan: { 'call group': 'caller mobile' or '' }
  assign: function (q) {
    var w = who_(q, 'admin'), plan = q.plan || {}, on = {};
    callers_().forEach(function (c) { if (c.active) on[c.mob] = c.name; });
    Object.keys(plan).forEach(function (g) { if (plan[g] && !on[plan[g]]) fail_('Choose an active caller.'); });
    return locked_(function () {
      var t = table_(T.M), c = t.col['Caller Mobile'], log = [], n = 0, col = [];
      var last = t.sh.getLastRow(); for (var i = 2; i <= last; i++) col.push(['']);
      t.rows.forEach(function (r) {
        var g = t.get(r, 'Call Group'), old = t.get(r, 'Caller Mobile');
        if (Object.prototype.hasOwnProperty.call(plan, g) && plan[g] !== old) {
          log.push(hist_(w, t.get(r, 'M.No'), 'M' + t.get(r, 'M.No'), t.get(r, 'Name in List'), 'Caller', old, plan[g])); r.v[c] = plan[g]; n++;
        }
        col[r.row - 2][0] = r.v[c] || '';
      });
      if (n) t.sh.getRange(2, c + 1, col.length, 1).setNumberFormat('@').setValues(col);
      append_(T.H, log);
      return { changed: n };
    });
  },
  history: function (q) {
    who_(q, 'admin');
    var t = table_(T.H), key = clean_(q.find).toLowerCase(), rows = [];
    for (var i = t.rows.length - 1; i >= 0 && rows.length < 300; i--) {
      var v = t.rows[i].v;
      if (q.mno ? v[4].split(', ').indexOf(String(q.mno)) < 0 : (key && v.join(' ').toLowerCase().indexOf(key) < 0)) continue;
      rows.push({ row: t.rows[i].row, v: v });
    }
    return { rows: rows };
  },
  restore: function (q) {
    var w = who_(q, 'admin');
    return locked_(function () {
      var h = table_(T.H), x = h.rows.filter(function (r) { return r.row === Number(q.row); })[0];
      if (!x) fail_('This change was not found.');
      var pid = h.get(x, 'Person ID'), field = h.get(x, 'Field'), old = h.get(x, 'Old Value');
      var t = table_(pid.charAt(0) === 'M' ? T.M : T.F), r = find_(t, pid.charAt(0) === 'M' ? 'M.No' : 'ID', pid.slice(1));
      var can = PERSON.concat(ADDRESS).map(function (d) { return d[1]; }).concat(['Relation', 'Related To M.No', 'Removed', 'List Status']);
      if (!r || can.indexOf(field) < 0 || !(field in t.col)) fail_('This entry cannot be restored.');
      var cur = t.get(r, field); if (field === 'Removed' && old === 'No') old = '';
      t.set(r, field, old);
      if (pid.charAt(0) === 'M') keepForm_(t, r);
      append_(T.H, [hist_(w, h.get(x, 'M.No'), pid, h.get(x, 'Person'), field, cur, old)]);
      return {};
    });
  }
};
function callers_() {
  var t = table_(T.C);
  return t.rows.map(function (r) { return { mob: digits_(t.get(r, 'Mobile')), name: t.get(r, 'Name'), active: t.get(r, 'Active') === 'Yes' }; });
}
