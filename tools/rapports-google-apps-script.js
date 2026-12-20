// Script Google Apps Script : reçoit les rapports de bug du jeu et les ajoute à la feuille.
// À coller dans la feuille « La Tour des Âges brisés : rapports de bug »
// (Extensions → Apps Script), puis à déployer en « Application Web ».

function doPost(e) {
  var json = (e && e.postData && e.postData.contents) || '';
  if (json.length > 400000) return ContentService.createTextOutput('trop gros');
  var r;
  try { r = JSON.parse(json); } catch (err) { return ContentService.createTextOutput('illisible'); }
  if (!r || r.v !== 1) return ContentService.createTextOutput('inconnu');
  // un texte qui commence par = + - @ serait lu comme une formule : on le neutralise
  var safe = function (s) { s = String(s == null ? '' : s); return /^[=+\-@]/.test(s) ? "'" + s : s; };
  var parts = [];
  for (var i = 0; i < json.length && parts.length < 8; i += 45000) parts.push(safe(json.slice(i, i + 45000)));
  var d = r.device || {};
  var row = [new Date(), safe(r.date), safe(r.build), safe(r.category), safe(String(r.text || '').slice(0, 3000)),
    safe(d.viewport), d.touch ? 'oui' : 'non', (r.errors || []).length, safe(r.game && r.game.scene)].concat(parts);
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try { SpreadsheetApp.getActiveSpreadsheet().getSheets()[0].appendRow(row); } finally { lock.releaseLock(); }
  return ContentService.createTextOutput('ok');
}

function doGet() {
  return ContentService.createTextOutput('La Tour des Âges brisés : réception des rapports active.');
}
