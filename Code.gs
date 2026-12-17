/**
 * House Chores sync backend (Google Apps Script web app).
 *
 * Setup: create a Google Sheet, open Extensions > Apps Script, paste this
 * whole file over Code.gs, then Deploy > New deployment > Web app
 * (Execute as: Me, Who has access: Anyone). Paste the /exec URL into
 * SCRIPT_URL in index.html.
 *
 * Tabs it uses (created automatically on first call):
 *   Log  : one row per check off, skip or carry over
 *   Meta : key/value pairs (boardWeek, carried, lastReset, resetBy)
 *
 * All calls are GET with URL parameters (avoids CORS preflight):
 *   ?action=read&weekOf=YYYY-MM-DD
 *   ?action=log&id=..&choreId=..&choreName=..&act=done|skip&who=..&weekOf=..&ts=..
 *   ?action=remove&id=..
 *   ?action=newWeek&fromBoard=..&board=..&carried=[json]&who=..
 */

var LOG = 'Log';
var META = 'Meta';
var LOG_HEADERS = ['id', 'timestamp', 'weekOf', 'choreId', 'choreName', 'action', 'who', 'note'];
var MAX_EVENTS = 600;

function doGet(e) {
  var p = (e && e.parameter) || {};
  var out;
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    out = handle_(p);
  } catch (err) {
    out = { ok: false, error: String(err) };
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
  return ContentService.createTextOutput(JSON.stringify(out))
    .setMimeType(ContentService.MimeType.JSON);
}

function handle_(p) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var log = ensureSheet_(ss, LOG, LOG_HEADERS);
  var meta = ensureSheet_(ss, META, ['key', 'value']);
  var action = p.action || 'read';

  if (action === 'ping') return { ok: true, pong: new Date().toISOString() };

  if (action === 'log') {
    if (!p.id || !p.choreId) return { ok: false, error: 'missing id or choreId' };
    if (!findRow_(log, p.id)) {
      log.appendRow([
        p.id,
        p.ts || new Date().toISOString(),
        p.weekOf || '',
        p.choreId,
        p.choreName || '',
        p.act || 'done',
        p.who || '',
        p.note || ''
      ]);
    }
    return readAll_(log, meta, p);
  }

  if (action === 'remove') {
    var row = findRow_(log, p.id);
    if (row) log.deleteRow(row);
    return readAll_(log, meta, p);
  }

  if (action === 'newWeek') {
    var m = readMeta_(meta);
    if (m.boardWeek && p.fromBoard && m.boardWeek !== p.fromBoard) {
      var already = readAll_(log, meta, p);
      already.conflict = true;
      return already;
    }
    setMeta_(meta, 'boardWeek', p.board || '');
    setMeta_(meta, 'carried', p.carried || '[]');
    setMeta_(meta, 'lastReset', new Date().toISOString());
    setMeta_(meta, 'resetBy', p.who || '');
    return readAll_(log, meta, p);
  }

  return readAll_(log, meta, p);
}

function readAll_(log, meta, p) {
  var m = readMeta_(meta);
  if (!m.boardWeek && p.weekOf) {
    setMeta_(meta, 'boardWeek', p.weekOf);
    m.boardWeek = p.weekOf;
  }
  var events = [];
  var last = log.getLastRow();
  if (last > 1) {
    var start = Math.max(2, last - MAX_EVENTS + 1);
    var vals = log.getRange(start, 1, last - start + 1, LOG_HEADERS.length).getValues();
    for (var i = 0; i < vals.length; i++) {
      var r = vals[i];
      if (!r[0]) continue;
      events.push({
        id: String(r[0]),
        ts: asIso_(r[1]),
        weekOf: asDay_(r[2]),
        choreId: String(r[3]),
        choreName: String(r[4]),
        action: String(r[5]),
        who: String(r[6]),
        note: String(r[7])
      });
    }
  }
  var carried = [];
  try { carried = JSON.parse(m.carried || '[]'); } catch (x) {}
  return {
    ok: true,
    meta: { boardWeek: m.boardWeek || '', carried: carried, lastReset: m.lastReset || '', resetBy: m.resetBy || '' },
    events: events
  };
}

function ensureSheet_(ss, name, headers) {
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
    // Keep everything as plain text so dates and ids are never reformatted
    sh.getRange(1, 1, sh.getMaxRows(), headers.length).setNumberFormat('@');
  }
  return sh;
}

function findRow_(sh, id) {
  if (!id || sh.getLastRow() < 2) return 0;
  var hit = sh.getRange(2, 1, sh.getLastRow() - 1, 1)
    .createTextFinder(String(id)).matchEntireCell(true).findNext();
  return hit ? hit.getRow() : 0;
}

function readMeta_(meta) {
  var out = {};
  var last = meta.getLastRow();
  if (last < 2) return out;
  var vals = meta.getRange(2, 1, last - 1, 2).getValues();
  vals.forEach(function (r) { if (r[0]) out[String(r[0])] = r[1] instanceof Date ? asDay_(r[1]) : String(r[1]); });
  return out;
}

function setMeta_(meta, key, value) {
  var last = meta.getLastRow();
  if (last >= 2) {
    var keys = meta.getRange(2, 1, last - 1, 1).getValues();
    for (var i = 0; i < keys.length; i++) {
      if (String(keys[i][0]) === key) {
        meta.getRange(i + 2, 2).setValue(value);
        return;
      }
    }
  }
  meta.appendRow([key, value]);
}

function asDay_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(v || '');
}

function asIso_(v) {
  if (v instanceof Date) return v.toISOString();
  return String(v || '');
}
