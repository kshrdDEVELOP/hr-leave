/**
 * 휴가·대휴 현황 — 직원 제출 접수 서버 (Google Apps Script 웹 앱)
 *
 * 배포: 배포 > 새 배포 > 유형 "웹 앱" > 실행 계정 "나" > 액세스 "모든 사용자" > 배포
 *  - 직원이 입력 폼에서 [제출]을 누르면 POST 로 이 서버에 저장됩니다.
 *  - 대시보드·전체 현황은 GET 으로 최신 제출을 읽어 바로 반영해 보여줍니다.
 * 저장 위치: 이 스크립트의 "스크립트 속성"(직원 이름별 1건, 이전 값 1건 백업)
 */
var MAX_LEN = 8000;      // 한 건 최대 글자 수
var MAX_NAME = 30;

function doGet(e) {
  var subs = {};
  var all = PropertiesService.getScriptProperties().getProperties();
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('s:') === 0) {
      try { subs[k.slice(2)] = JSON.parse(all[k]); } catch (err) {}
    }
  });
  return out_({ ok: true, subs: subs, now: Date.now() });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var raw = (e && e.postData && e.postData.contents) || '';
    if (!raw || raw.length > MAX_LEN) return out_({ ok: false, error: '내용이 너무 크거나 비어 있어요.' });
    var p = JSON.parse(raw);
    if (!p || p.v !== 2 || typeof p.name !== 'string') return out_({ ok: false, error: '형식이 올바르지 않아요.' });
    var name = p.name.trim();
    if (!name || name.length > MAX_NAME || /[\n\r:]/.test(name)) return out_({ ok: false, error: '이름이 올바르지 않아요.' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(p.hire || ''))) return out_({ ok: false, error: '입사일이 올바르지 않아요.' });
    ['used', 'earn', 'plan'].forEach(function (k) { if (!Array.isArray(p[k])) p[k] = []; });
    if (p.used.length > 200 || p.earn.length > 200 || p.plan.length > 200) return out_({ ok: false, error: '항목이 너무 많아요.' });
    p.name = name;
    p.ts = Date.now();                     // 서버 시각 기준으로 최신 판단
    var props = PropertiesService.getScriptProperties();
    var cur = props.getProperty('s:' + name);
    if (cur) props.setProperty('p:' + name, cur);   // 직전 값 백업
    props.setProperty('s:' + name, JSON.stringify(p));
    return out_({ ok: true, ts: p.ts });
  } catch (err) {
    return out_({ ok: false, error: '저장 중 오류가 났어요. 잠시 뒤 다시 시도해 주세요.' });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
