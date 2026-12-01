'use strict';
// ===== Tám chuyện của BOT NHỎ lúc bot chính đang bận nạp dữ liệu (tính năng cho vui) =====
// Bot chính (monitoring/bootBanter.js bên NhatMongBot) là nhạc trưởng: nó nói 1 câu, tag bot nhỏ, gửi IM LẶNG (SuppressNotifications).
// Bot nhỏ thấy tin im lặng đó -> đáp lại ĐÚNG lúc (tin của bot chính + 30 giây) => 2 tin liền nhau bất kỳ luôn cách nhau >= 30s.
//   - Tin im lặng của bot chính  = câu tám chuyện -> hẹn giờ đáp. Tin mới đến trước khi tới giờ -> hẹn lại theo tin mới.
//   - Tin THƯỜNG của bot chính (không im lặng; vd câu đòi lại ngai vị) sau khi đã tám chuyện = bot chính nạp xong -> huỷ lượt đáp đang chờ,
//     bật cờ `done` (index.js coi như "đã thấy bot chính đòi lại" -> chịu thua rồi rời phòng).
//   - Đang tám chuyện (holding) thì index.js KHÔNG cho bot nhỏ tự rời phòng (bot chính còn bận, bot nhỏ phải giữ phòng).
//     Phòng hờ bot chính chết giữa chừng: quá STALE_MS không thấy tin tám chuyện nào thì thôi giữ.
// Chỉ gửi tin / hẹn giờ, không đụng tới việc giữ phòng. Lỗi gì cũng bỏ qua. Tắt: CHAT_ENABLED=false (chung với chat đấu ngai vị).
const chat = require('./chat');

const SILENT_FLAG = chat.SILENT_FLAG;
const VISIT_FLAG = chat.VISIT_FLAG;
const STALE_MS = 5 * 60 * 1000;
const HISTORY_KEEP = 6;

// visit: tin im lặng gần nhất của bot chính có cờ "ghé chơi" (bot chính gọi dậy giữa ngày để khịa nhau, KHÔNG phải lúc nạp dữ liệu).
const st = { lastMainMsgId: '', visit: false, active: false, done: false, doneAt: 0, firstAt: 0, lastMainAt: 0, lastOwnAt: 0, timer: null, history: [], recent: [], replies: 0, busy: false };

let gapOverride = null; // chỉ để test
function gapMs(env = process.env) {
  if (gapOverride != null) return gapOverride;
  const n = Number(env.BANTER_GAP_MS);
  return Math.max(30_000, Number.isFinite(n) && n > 0 ? n : 30_000); // không cho dưới 30 giây
}

// Tin này gửi im lặng? (discord.js: m.flags là MessageFlagsBitField)
function isSilent(m) {
  try {
    const f = m && m.flags;
    if (!f) return false;
    if (typeof f.has === 'function') return Boolean(f.has(SILENT_FLAG));
    const bits = typeof f === 'object' ? Number(f.bitfield) : Number(f);
    return Number.isFinite(bits) && (bits & SILENT_FLAG) === SILENT_FLAG;
  } catch { return false; }
}

// Tin này có cờ "ghé chơi" (SuppressEmbeds) không?
function hasFlag(m, flag) {
  try {
    const f = m && m.flags;
    if (!f) return false;
    if (typeof f.has === 'function') return Boolean(f.has(flag));
    const bits = typeof f === 'object' ? Number(f.bitfield) : Number(f);
    return Number.isFinite(bits) && (bits & flag) === flag;
  } catch { return false; }
}

function pushHistory(who, text) {
  const t = String(text || '').trim();
  if (!t) return;
  st.history.push({ who, text: t });
  while (st.history.length > HISTORY_KEEP) st.history.shift();
}

function clearTimer() { if (st.timer) { clearTimeout(st.timer); st.timer = null; } }

async function replyNow(client, opts) {
  st.timer = null;
  if (st.done || st.busy) return;
  st.busy = true;
  try {
    const lastMain = [...st.history].reverse().find((h) => h.who === 'main');
    const text = await chat.sayBanter(client, { ...opts, slot: st.visit ? 'visitBanter' : 'banter', replyToId: st.lastMainMsgId, history: st.history.slice(), context: lastMain ? lastMain.text : '', avoid: st.recent.slice() });
    if (text) {
      st.lastOwnAt = Date.now();
      st.replies += 1;
      st.recent.push(text); while (st.recent.length > 8) st.recent.shift();
      pushHistory('mini', text);
    }
  } catch { /* bỏ qua */ } finally { st.busy = false; }
}

// Gọi cho MỌI tin của bot chính ở kênh chat (index.js đã lọc đúng tác giả + kênh).
// opts.onDone(): gọi 1 lần khi bot chính chốt (tin thường sau khi đã tám chuyện). opts.env / opts.now: để test.
function onMainMessage(m, client, opts = {}) {
  try {
    const env = opts.env || process.env;
    if (/^(0|false|no|off)$/i.test(String(env.CHAT_ENABLED || '').trim())) return;
    const ts = m.createdTimestamp || Date.now();
    if (!isSilent(m)) {
      // Câu thường của bot chính: nếu đang tám chuyện thì đó là câu chốt.
      if (st.active && !st.done) {
        st.done = true;
        st.doneAt = ts;
        clearTimer();
        if (typeof opts.onDone === 'function') { try { opts.onDone(); } catch { /* bỏ qua */ } }
      }
      return;
    }
    if (!st.active) { st.active = true; st.firstAt = ts; }
    st.visit = hasFlag(m, VISIT_FLAG); // mỗi tin tự quyết: tin tám chuyện lúc nạp dữ liệu không có cờ này nên không bị nhầm
    st.done = false;
    st.lastMainAt = ts;
    st.lastMainMsgId = String(m.id || '');
    pushHistory('main', chat.sanitizeLine(m.content));
    // Hẹn đáp lúc (tin của bot chính + 30s), và cũng cách >= 30s so với tin gần nhất của chính mình.
    clearTimer();
    const now = opts.now != null ? opts.now : Date.now();
    const due = Math.max(ts, st.lastOwnAt) + gapMs(env);
    st.timer = setTimeout(() => { replyNow(client, opts).catch(() => {}); }, Math.max(0, due - now));
    if (st.timer && typeof st.timer.unref === 'function') st.timer.unref();
  } catch { /* bỏ qua */ }
}

// Đang tám chuyện (bot chính còn bận) -> bot nhỏ không được tự rời phòng.
function holding(now = Date.now()) {
  return st.active && !st.done && now - st.lastMainAt < STALE_MS;
}
const wasActive = () => st.active;
const isVisit = () => st.visit; // đang là lượt "ghé chơi" giữa ngày (bot chính vẫn ở phòng, không có reset/deploy)
// Đợi đủ 30s kể từ tin gần nhất (câu chốt của bot chính / tin của chính mình) — để câu chịu thua cũng không dồn tin. Không bao giờ ném lỗi.
async function waitGap(env = process.env) {
  const ms = Math.max(st.doneAt, st.lastOwnAt) + gapMs(env) - Date.now();
  if (st.active && ms > 0) await new Promise((resolve) => setTimeout(resolve, ms));
}
const firstAt = () => st.firstAt;
function stop() { clearTimer(); st.done = true; } // bot nhỏ sắp rời/tắt: huỷ lượt đáp đang chờ
function resetForTest() { clearTimer(); gapOverride = null; Object.assign(st, { lastMainMsgId: '', visit: false, active: false, done: false, doneAt: 0, firstAt: 0, lastMainAt: 0, lastOwnAt: 0, history: [], recent: [], replies: 0, busy: false }); }

module.exports = { onMainMessage, holding, wasActive, isVisit, firstAt, waitGap, stop, isSilent, gapMs, resetForTest, _setGapForTest: (ms) => { gapOverride = ms; }, _state: st };
