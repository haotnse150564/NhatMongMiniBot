'use strict';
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
const chatChannel = { send: async (p) => { chatSent.push(p.content); log.push('chat'); } };
const fakeClient = {
  user: { tag: 'mini#0001' },
  guilds: { cache: new Map([['g1', guild]]) },
  channels: { fetch: async (id) => (id === HOME ? homeChannel : chatChannel) },
  on(ev, fn) { handlers[ev] = fn; }, once(ev, fn) { onceHandlers[ev] = fn; },
  login: async () => {}, destroy: async () => { destroyed = true; log.push('client.destroy'); },
};
const origLoad = Module._load;
Module._load = function (request, parent, ...rest) {
  if (request === 'discord.js') return { Client: function () { return fakeClient; }, GatewayIntentBits: {}, Options: { cacheWithLimits: () => ({}) }, Events: { ClientReady: 'ready', VoiceStateUpdate: 'vsu' } };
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

const state = (inRoom) => { if (inRoom) voiceStates.set(MAIN, { channelId: HOME }); else voiceStates.delete(MAIN); };
const emitMain = (inRoom) => { state(inRoom); handlers.vsu(null, { id: MAIN, channelId: inRoom ? HOME : null }); };
const tickRelease = () => intervals.filter((i) => i.ms === 5_000).forEach((i) => i.fn());

(async () => {
  state(true); // bot chính đang ở phòng lúc bot nhỏ được bật
  await onceHandlers.ready();
  await sleep(100); // tick(): vào phòng
  assert(connection && connection.joinConfig.channelId === HOME, 'bot nhỏ đã vào phòng');
  console.log('ok - bot nhỏ vào phòng giữ chỗ');

  // Bot chính còn ở phòng nhưng chưa từng rời (chưa reset) -> không rời, không chat
  await sleep(400); tickRelease(); await sleep(50);
  assert(connection && !destroyed && chatSent.length === 0, 'chưa reset thì không rời, không chat');

  // Bot chính rời phòng (reset) -> bot nhỏ hả hê đúng 1 câu, KHÔNG rời dù đợi lâu
  emitMain(false); await sleep(50);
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

  // Bot chính về ổn định -> concede 1 câu rồi rời, đăng xuất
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
