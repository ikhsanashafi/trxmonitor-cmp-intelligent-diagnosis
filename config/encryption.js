// config/encryption.js
const CryptoJS = require("crypto-js");

const KEY = process.env.ENCRYPTION_KEY;
if (!KEY) {
  console.error("ERROR: ENCRYPTION_KEY not set in env");
  process.exit(1);
}

module.exports = {
  encrypt(obj) {
    const str = typeof obj === "string" ? obj : JSON.stringify(obj);
    return CryptoJS.AES.encrypt(str, KEY).toString();
  },
  decryptToString(ciphertext) {
    if (!ciphertext) return null;
    try {
      const bytes = CryptoJS.AES.decrypt(ciphertext, KEY);
      return bytes.toString(CryptoJS.enc.Utf8);
    } catch (e) {
      return null;
    }
  },
  decryptToJSON(ciphertext) {
    const s = module.exports.decryptToString(ciphertext);
    if (!s) return null;
    try { return JSON.parse(s); } catch (e) { return null; }
  }
};
