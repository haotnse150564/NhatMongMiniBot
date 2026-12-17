'use strict';
// ===== cooldown.js — giới hạn tần suất bot nhỏ chat "hả hê / chịu thua" khi bot chính chỉ đi nói (/noi, .câu) ở phòng khác =====
// Bot nhỏ bị tắt service sau mỗi lần ghé nên KHÔNG nhớ được gì trong bộ nhớ -> đọc lịch sử kênh chat tìm tin gần nhất của chính nó.
// ENV: CHAT_COOLDOWN_MIN (mặc định 150 = 2,5 tiếng; 0 = tắt giới hạn). Lỗi đọc kênh -> coi như KHÔNG giới hạn (chat như cũ).
const DEFAULT_CHANNEL = '1561280823947169893';

function cooldownMs(env = process.env) {
  const raw = env.CHAT_COOLDOWN_MIN;
  const n = raw === undefined || String(raw).trim() === '' ? 150 : Number(raw);
  return Number.isFinite(n) && n > 0 ? n * 60_000 : 0;
}

// true = bot nhỏ vừa chat trong kênh chưa quá cooldown -> lần này im lặng.
async function isCooling(client, { env = process.env, now = Date.now() } = {}) {
  const ms = cooldownMs(env);
  if (!ms) return false;
  try {
    const channel = await client.channels.fetch(String(env.CHAT_CHANNEL_ID || DEFAULT_CHANNEL).trim());
    if (!channel || !channel.messages) return false;
    const msgs = await channel.messages.fetch({ limit: 50 });
    const myId = client.user && client.user.id;
    return [...msgs.values()].some((m) => m.author && m.author.id === myId && now - m.createdTimestamp < ms);
  } catch (error) {
    console.warn('Không đọc được lịch sử kênh để tính cooldown — chat như bình thường:', error && error.message ? error.message : error);
    return false;
  }
}

module.exports = { isCooling, cooldownMs };
