const axios = require("axios");
const db = require("../config/db");

function getConfig(key) {
  return new Promise((resolve) => {
    db.get("SELECT value FROM config WHERE key = ? LIMIT 1", [key], (err, row) => {
      if (err) return resolve(null);
      resolve(row ? row.value : null);
    });
  });
}

function logTelegram(message, response) {
  return new Promise((resolve) => {
    db.run(
      "INSERT INTO telegram_log (message, response) VALUES (?, ?)",
      [message, response],
      (err) => {
        if (err) console.error("Log Telegram Error:", err);
        resolve();
      }
    );
  });
}

async function sendMessageToChat(chatId, text) {
  const token = await getConfig("bot_token");

  if (!token || !chatId) {
    const reason = !token ? "bot_token missing" : "chat_id missing";
    await logTelegram(text, reason);
    return { ok: false, message: `telegram config missing: ${reason}` };
  }

  const url = `https://api.telegram.org/bot${token}/sendMessage`;

  try {
    await axios.post(url, { chat_id: chatId, text, parse_mode: "HTML" });
    await logTelegram(text, "OK");
    return { ok: true };
  } catch (err) {
    const errorMessage = err.response?.data?.description || err.message || String(err);
    await logTelegram(text, errorMessage);
    return { ok: false, message: errorMessage };
  }
}

async function sendMessage(text) {
  const chatId = await getConfig("chat_id"); // Ambil chat_id global

  if (!chatId) {
    await logTelegram(text, "Global chat_id not configured");
    return { ok: false, message: "Global chat_id not configured" };
  }
  try {
    // Menggunakan fungsi yang sudah ada untuk mengirim ke chat_id global
    return await sendMessageToChat(chatId, text);
  } catch (err) {
    await logTelegram(text, err.message || String(err));
    return { ok: false, message: err.message || String(err) };
  }
}

async function testTelegram() {
  const token = await getConfig("bot_token");
  const chatId = await getConfig("chat_id");
  if (!token || !chatId) return { ok: false, message: "bot_token/chat_id not set" };
  return { ok: true, message: "Config present" };
}

module.exports = { sendMessage, testTelegram, sendMessageToChat };
