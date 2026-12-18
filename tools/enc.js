// 사용법: node tools/enc.js encrypt <평문.json> <출력.enc.json> <비밀번호파일>
//        node tools/enc.js decrypt <입력.enc.json> <평문.json> <비밀번호파일>
const fs = require("fs");
const [mode, src, dst, passFile] = process.argv.slice(2);
const pass = fs.readFileSync(passFile, "utf8").trim();
const ITER = 600000, c = globalThis.crypto, s = c.subtle;
const b64 = u => Buffer.from(u).toString("base64");
const ub64 = t => new Uint8Array(Buffer.from(t, "base64"));
async function key(salt) {
  const m = await s.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
  return s.deriveKey({ name: "PBKDF2", salt, iterations: ITER, hash: "SHA-256" }, m,
    { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
(async () => {
  if (mode === "encrypt") {
    const salt = c.getRandomValues(new Uint8Array(16)), iv = c.getRandomValues(new Uint8Array(12));
    const ct = await s.encrypt({ name: "AES-GCM", iv }, await key(salt), fs.readFileSync(src));
    fs.writeFileSync(dst, JSON.stringify({ v: 1, iter: ITER, salt: b64(salt), iv: b64(iv), ct: b64(new Uint8Array(ct)) }));
  } else {
    const e = JSON.parse(fs.readFileSync(src, "utf8"));
    const pt = await s.decrypt({ name: "AES-GCM", iv: ub64(e.iv) }, await key(ub64(e.salt)), ub64(e.ct));
    fs.writeFileSync(dst, Buffer.from(pt));
  }
  console.log(mode, "ok");
})().catch(e => { console.error("실패:", e.message); process.exit(1); });
