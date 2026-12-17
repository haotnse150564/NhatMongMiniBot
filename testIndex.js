'use strict';
process.env.MINI_TEXT_CHAT = 'true'; // các test cũ kiểm chứng việc đăng chữ; chế độ chỉ-voice có test riêng ở testTts.js
process.env.CHAT_ICONS = process.env.CHAT_ICONS || 'off'; // test cũ so khớp đúng câu chữ -> tắt icon; test icon bật riêng bằng iconEnv
// Test luồng thật của index.js (bot nhỏ) với discord.js / @discordjs/voice giả — không cần token/mạng. Chạy: node testIndex.js
const assert = require('assert');
const Module = require('module');

process.env.DISCORD_TOKEN = 'x';
process.env.VOICE_HOME_CHANNEL_ID = '1525389720685908022';
process.env.MAIN_BOT_ID = '111111111111111111';
process.env.STABLE_MS = '300';
process.env.STRAY_MS = '600000';
const HOME = process.env.VOICE_HOME_CHANNEL_ID, MAIN = process.env.MAIN_BOT_ID;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const handlers = {}; const onceHandlers = {};
const chatSent = []; const log = [];
const voiceStates = new Map();
let connection = null;
let destroyed = false;
const intervals = [];

const guild = { id: 'g1', voiceStates: { cache: voiceStates }, voiceAdapterCreator: () => {} };
const homeChannel = { id: HOME, guild, isVoiceBased: () => true };
const chatFlags = [];
const chatChannel = { send: async (p) => { chatSent.push(p.content); chatFlags.push(p.flags); log.push('chat'); } };
const fakeClient = {
  user: { tag: 'mini#0001' },
  guilds: { cache: new Map([['g1', guild]]) },
  channels: { fetch: async (id) => (id === HOME ? homeChannel : chatChannel) },
  on(ev, fn) { handlers[ev] = fn; }, once(ev, fn) { onceHandlers[ev] = fn; },
  login: async () => {}, destroy: async () => { destroyed = true; log.push('client.destroy'); },
};
const origLoad = Module._load;
Module._load = function (request, parent, ...rest) {
  if (request === 'discord.js') return { Client: function () { return fakeClient; }, GatewayIntentBits: {}, Options: { cacheWithLimits: () => ({}) }, Events: { ClientReady: 'ready', VoiceStateUpdate: 'vsu', MessageCreate: 'msg' } };
  if (request === '@discordjs/voice') return {
    VoiceConnectionStatus: { Ready: 'ready', Disconnected: 'dc', Signalling: 'sig', Connecting: 'con', Destroyed: 'destroyed' },
    entersState: async (c) => c,
    getVoiceConnection: () => connection || undefined,
    joinVoiceChannel: ({ channelId }) => { connection = { state: { status: 'ready' }, joinConfig: { channelId }, on() {}, destroy() { connection = null; log.push('conn.destroy'); } }; return connection; },
  };
  return origLoad.call(this, request, parent, ...rest);
};
const realSetInterval = global.setInterval;
global.setInterval = (fn, ms) => { const h = { unref() { return h; } }; intervals.push({ fn, ms }); return h; };

require('./index.js');
const banter = require('./banter');
banter._setGapForTest(150); // thu nhỏ 30s -> 150ms để test chạy nhanh

const state = (inRoom) => { if (inRoom) voiceStates.set(MAIN, { channelId: HOME }); else voiceStates.delete(MAIN); };
const emitMain = (inRoom) => { state(inRoom); handlers.vsu(null, { id: MAIN, channelId: inRoom ? HOME : null }); };
const tickRelease = () => intervals.filter((i) => i.ms === 5_000).forEach((i) => i.fn());

(async () => {
  state(true); // bot chính đang ở phòng lúc bot nhỏ được bật
  await onceHandlers.ready();
  await sleep(100); // tick(): vào phòng
  assert(connection && connection.joinConfig.channelId === HOME, 'bot nhỏ đã vào phòng');
  console.log('ok - bot nhỏ vào phòng giữ chỗ');

  if (process.argv[2] === 'visit') { // kịch bản "ghé chơi" giữa ngày (node testIndex.js visit): bot chính vẫn ở phòng suốt, gọi bot nhỏ dậy khịa nhau
    const chatMod = require('./chat');
    const CHAT_CH = '1561280823947169893';
    const mainMsg = (content, silent) => ({ author: { id: MAIN }, channelId: CHAT_CH, content, createdTimestamp: Date.now(), flags: silent ? { has: (f) => f === 4096 || f === 4 } : undefined });
    const persona = chatMod.personaOf();
    const n0 = chatSent.length;
    handlers.msg(mainMsg('Nhóc nhỏ ơi dậy đi, chị lớn rảnh nên gọi ra khịa chơi nè!', true));
    await sleep(80); assert.strictEqual(chatSent.length, n0, 'chưa tới GAP thì chưa đáp');
    await sleep(150); assert.strictEqual(chatSent.length, n0 + 1, 'đáp 1 câu sau GAP');
    assert(chatMod.LINES.visitBanter[persona].includes(chatSent[n0]), 'câu đáp lấy từ kho ghé chơi');
    assert.strictEqual(chatFlags[chatFlags.length - 1], 4096, 'gửi im lặng');
    // bot chính ở phòng ổn định lâu hơn STABLE_MS nhưng còn đang khịa -> không rời; rớt kết nối chớp nhoáng cũng KHÔNG hả hê
    await sleep(400); tickRelease(); await sleep(50);
    assert(connection && !destroyed, 'đang ghé chơi -> chưa rời');
    emitMain(false); await sleep(20); emitMain(true); await sleep(60);
    assert.strictEqual(chatSent.length, n0 + 1, 'bot chính chớp rớt phòng trong lúc ghé chơi: không nói câu victory');
    handlers.msg(mainMsg('Chị lớn làm việc cả ngày mà vẫn xinh, nhóc ngủ cả ngày thì biết gì!', true));
    await sleep(250); assert.strictEqual(chatSent.length, n0 + 2, 'đáp lượt 2');
    // câu kết (tin thường) -> bot nhỏ chào cuối bằng câu visitEnd (cách >= GAP) rồi rời phòng + đăng xuất
    const nPre = chatSent.length; const tDone = Date.now();
    handlers.msg(mainMsg('Hết giờ chơi rồi nhóc, đi ngủ lại đi nha, lần sau chị gọi tiếp!', false));
    await sleep(400); tickRelease(); await sleep(60);
    await sleep(500);
    assert.strictEqual(chatSent.length, nPre + 2, 'chào cuối 1 câu + 1 câu trêu cả kênh (tease.js)');
    assert(require('./tease').LINES.includes(chatSent[nPre + 1]) && !/<@/.test(chatSent[nPre + 1]), 'câu trêu cả kênh lấy từ kho tease, không tag ai');
    assert(chatMod.LINES.visitEnd[persona].includes(chatSent[nPre]), 'chào cuối lấy từ kho visitEnd (không phải câu chịu thua ngai vị)');
    assert(chatFlags[nPre] !== 4096, 'chào cuối là tin thường');
    assert(Date.now() - tDone >= 145, 'chào cuối cách câu kết >= GAP');
    await sleep(2000);
    assert(connection === null && destroyed, 'chào cuối xong thì rời phòng + đăng xuất');
    console.log('ok - ghé chơi: đáp đúng nhịp, không hả hê khi bot chính chớp rớt, câu kết -> chào cuối -> rời phòng');
    console.log('Test index.js bot nhỏ (ghé chơi) đạt.');
    process.exit(0);
  }

  // Bot chính còn ở phòng nhưng chưa từng rời (chưa reset) -> không rời, không chat
  await sleep(400); tickRelease(); await sleep(50);
  assert(connection && !destroyed && chatSent.length === 0, 'chưa reset thì không rời, không chat');

  // Bot chính rời phòng (reset) -> bot nhỏ hả hê đúng 1 câu, KHÔNG rời dù đợi lâu
  emitMain(false); await sleep(1700);
  assert.strictEqual(chatSent.length, 1, 'victory 1 câu');
  emitMain(false); state(false); await sleep(50);
  assert.strictEqual(chatSent.length, 1, 'không nói lại');
  await sleep(700); for (let i = 0; i < 5; i += 1) tickRelease();
  await sleep(50);
  assert(connection && !destroyed, 'bot chính vắng -> bot nhỏ GIỮ PHÒNG, không rời');
  console.log('ok - bot chính vắng: chat victory 1 lần, bot nhỏ giữ phòng mãi');

  // Bot chính về nhưng chưa đủ ổn định -> chưa rời
  emitMain(true); tickRelease(); await sleep(50);
  assert(connection && !destroyed, 'mới về chưa ổn định thì chưa rời');
  // Rớt rồi về lại giữa chừng -> đếm lại
  await sleep(200); emitMain(false); await sleep(20); emitMain(true); await sleep(200); tickRelease(); await sleep(50);
  assert(connection && !destroyed, 'rớt rồi về lại thì phải đếm lại 300ms');
  console.log('ok - bot chính về chưa ổn định / rớt-về lại: bot nhỏ chưa rời');

  // Mất sự kiện: bot chính thực ra đã rời (cache đổi nhưng không có event) -> sync phát hiện, KHÔNG rời
  await sleep(400); state(false); tickRelease(); await sleep(50);
  assert(connection && !destroyed, 'cache nói bot chính đã vắng -> không rời dù event cũ nói ở phòng');
  console.log('ok - đối chiếu cache chống mất sự kiện');

  if (process.argv[2] === 'banter') { // kịch bản tám chuyện (chạy riêng: node testIndex.js banter) — dùng chung phần dựng ở trên
  // ===== Tám chuyện: bot chính về phòng nhưng còn BẬN nạp dữ liệu (gửi tin im lặng) -> bot nhỏ đáp đúng sau GAP và KHÔNG rời =====
  const CHAT_CH = '1561280823947169893';
  const mainMsg = (content, silent) => ({ author: { id: MAIN }, channelId: CHAT_CH, content, createdTimestamp: Date.now(), flags: silent ? { has: (f) => f === 4096 } : undefined });
  emitMain(true);
  const nBefore = chatSent.length;
  handlers.msg({ author: { id: '999' }, channelId: CHAT_CH, content: 'người khác nói', createdTimestamp: Date.now() }); // tin người khác -> bỏ qua
  handlers.msg({ author: { id: MAIN }, channelId: '123456789012345678', content: 'kênh khác', createdTimestamp: Date.now(), flags: { has: () => true } }); // kênh khác -> bỏ qua
  await sleep(100); assert.strictEqual(chatSent.length, nBefore, 'tin người khác / kênh khác không kích hoạt tám chuyện');
  const t0 = Date.now();
  handlers.msg(mainMsg('Chị lớn đang đọc dữ liệu nè, nhóc ngồi ghế êm không?', true));
  await sleep(80); assert.strictEqual(chatSent.length, nBefore, 'chưa tới GAP thì chưa đáp');
  await sleep(150); assert.strictEqual(chatSent.length, nBefore + 1, 'đáp 1 câu sau GAP');
  assert(Date.now() - t0 >= 145, 'đáp không sớm hơn GAP'); assert.strictEqual(chatFlags[chatFlags.length - 1], 4096, 'tin tám chuyện gửi im lặng');
  // bot chính ổn định lâu hơn STABLE_MS nhưng còn tám chuyện -> KHÔNG rời
  await sleep(400); tickRelease(); await sleep(50);
  assert(connection && !destroyed, 'đang tám chuyện (bot chính bận) -> bot nhỏ giữ phòng dù bot chính đã ở phòng ổn định');
  handlers.msg(mainMsg('Nhóc nhỏ ơi, chị còn đọc tiếp nè, đừng có ngủ quên nha!', true));
  await sleep(250); assert.strictEqual(chatSent.length, nBefore + 2, 'đáp lượt 2');
  await sleep(300); tickRelease(); await sleep(50);
  assert(connection && !destroyed, 'vẫn giữ phòng');
  console.log('ok - tám chuyện: đáp đúng nhịp, im lặng, bỏ qua tin lạ, bot nhỏ giữ phòng khi bot chính còn bận');

  // Bot chính nạp xong, gửi câu thường (đòi lại ngai vị) -> huỷ lượt đáp, bot nhỏ chịu thua (cách câu chốt >= GAP) rồi rời
  const nPre = chatSent.length;
  const tDone = Date.now();
  handlers.msg(mainMsg('Chị lớn nạp xong rồi, nhóc xuống ghế đi nha!', false));
  await sleep(30); tickRelease(); await sleep(60);
  assert.strictEqual(chatSent.length, nPre, 'chưa tới GAP thì chưa chịu thua');
  assert(connection && !destroyed, 'đang đợi đủ GAP trước câu chịu thua');
  await sleep(400);
  assert.strictEqual(chatSent.length, nPre + 1, 'concede 1 câu');
  assert(chatFlags[chatFlags.length - 1] !== 4096, 'câu chịu thua là tin thường (không im lặng)');
  assert(Date.now() - tDone >= 145, 'câu chịu thua cách câu chốt >= GAP');
  await sleep(2000);
  assert(connection === null && destroyed, 'chịu thua xong thì rời phòng + đăng xuất');
  console.log('ok - bot chính nạp xong (tin thường): bot nhỏ chịu thua sau GAP rồi rời phòng');
  console.log('Test index.js bot nhỏ (tám chuyện) đạt.');
  process.exit(0);
  }

  // Bot chính về ổn định -> concede 1 câu rồi rời, đăng xuất (kịch bản KHÔNG tám chuyện)
  emitMain(true); await sleep(400); tickRelease();
  await sleep(2300);
  assert.strictEqual(chatSent.length, 2, 'concede 1 câu');
  const iConcede = log.indexOf('chat', 1), iLeave = log.indexOf('conn.destroy');
  assert(iConcede !== -1 && iLeave > iConcede, 'chịu thua TRƯỚC khi rời phòng');
  assert(connection === null && destroyed, 'đã rời phòng + đăng xuất');
  console.log('ok - bot chính ổn định: bot nhỏ chịu thua rồi rời phòng + đăng xuất');
  console.log('Test index.js bot nhỏ đạt.');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
