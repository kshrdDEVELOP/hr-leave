/**
 * 휴가·대휴 현황 — 접수/저장 서버 (Google Apps Script 웹 앱)
 *
 * 배포: 배포 > 새 배포 > 유형 "웹 앱" > 실행 계정 "나" > 액세스 "모든 사용자" > 배포
 *  - 직원 제출:  POST {v:2, name, hire, used, earn, plan}         (누구나)
 *  - 관리자 저장: POST {action:'admin', ops:[{put:{직원}}|{del:'id'}]}   (비밀번호 없음)
 *  - 읽기:       GET  → {subs, edits}
 * 저장 위치: 이 스크립트의 "스크립트 속성"
 */
var MAX_BYTES = 8800;          // 속성 1건 최대 크기(바이트)
var MAX_NAME = 30;

function bytes_(s) { return Utilities.newBlob(s).getBytes().length; }

function doGet(e) {
  var subs = {}, edits = {};
  var all = PropertiesService.getScriptProperties().getProperties();
  Object.keys(all).forEach(function (k) {
    try {
      if (k.indexOf('s:') === 0) subs[k.slice(2)] = JSON.parse(all[k]);
      else if (k.indexOf('e:') === 0) edits[k.slice(2)] = JSON.parse(all[k]);
    } catch (err) {}
  });
  return out_({ ok: true, subs: subs, edits: edits, now: Date.now() });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var raw = (e && e.postData && e.postData.contents) || '';
    if (!raw || raw.length > 60000) return out_({ ok: false, error: '내용이 너무 크거나 비어 있어요.' });
    var p = JSON.parse(raw);
    if (p && p.action === 'admin') return admin_(p);
    return submit_(p, raw);
  } catch (err) {
    return out_({ ok: false, error: '저장 중 오류가 났어요. 잠시 뒤 다시 시도해 주세요.' });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

function submit_(p, raw) {
  if (bytes_(raw) > MAX_BYTES) return out_({ ok: false, error: '내용이 너무 커요.' });
  if (!p || p.v !== 2 || typeof p.name !== 'string') return out_({ ok: false, error: '형식이 올바르지 않아요.' });
  var name = p.name.trim();
  if (!name || name.length > MAX_NAME || /[\n\r:]/.test(name)) return out_({ ok: false, error: '이름이 올바르지 않아요.' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(p.hire || ''))) return out_({ ok: false, error: '입사일이 올바르지 않아요.' });
  ['used', 'earn', 'plan'].forEach(function (k) { if (!Array.isArray(p[k])) p[k] = []; });
  if (p.used.length > 200 || p.earn.length > 200 || p.plan.length > 200) return out_({ ok: false, error: '항목이 너무 많아요.' });
  p.name = name;
  p.ts = Date.now();
  var props = PropertiesService.getScriptProperties();
  var cur = props.getProperty('s:' + name);
  if (cur) props.setProperty('p:' + name, cur);
  props.setProperty('s:' + name, JSON.stringify(p));
  return out_({ ok: true, ts: p.ts });
}

function admin_(p) {
  if (!Array.isArray(p.ops) || p.ops.length > 100) return out_({ ok: false, error: '형식이 올바르지 않아요.' });
  var props = PropertiesService.getScriptProperties();
  var ts = Date.now(), saved = [];
  for (var i = 0; i < p.ops.length; i++) {
    var op = p.ops[i];
    if (op && op.put && typeof op.put.id === 'string') {
      var v = JSON.stringify({ emp: op.put, ts: ts });
      if (bytes_(v) > 9000) return out_({ ok: false, error: '직원 한 명의 내용이 너무 커요: ' + op.put.name });
      props.setProperty('e:' + op.put.id, v); saved.push(op.put.id);
    } else if (op && typeof op.del === 'string') {
      props.setProperty('e:' + op.del, JSON.stringify({ deleted: true, ts: ts })); saved.push(op.del);
    } else if (op && typeof op.delsub === 'string') {      // 직원 제출 기록 삭제(정리용)
      props.deleteProperty('s:' + op.delsub); props.deleteProperty('p:' + op.delsub); saved.push('sub:' + op.delsub);
    } else if (op && typeof op.deledit === 'string') {     // 수정/삭제 표시 완전 제거(정리용)
      props.deleteProperty('e:' + op.deledit); saved.push('edit:' + op.deledit);
    }
  }
  return out_({ ok: true, ts: ts, saved: saved });
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
