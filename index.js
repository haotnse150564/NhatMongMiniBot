'use strict';
// ===== NMB-mini — bot nhỏ CHỈ ngồi phòng voice =====
// Bình thường service này TẮT. Bot chính (NhatMongBot) bật nó qua Railway API ngay trước khi reset lúc 3h sáng; nó vào phòng treo,
// giữ chỗ trong lúc bot chính khởi động lại, rồi khi thấy bot chính quay lại phòng ổn định thì tự rời phòng + đăng xuất (hiện offline).
// Bot chính sau đó tắt hẳn service này qua Railway API. Không có lệnh, không đọc tin nhắn, không HTTP — RAM rất nhỏ.
// Quy tắc: phòng luôn có ít nhất 1 bot -> chỉ rời khi THẤY bot chính đã ở lại phòng ổn định (xem logic.js); bot chính chưa về thì giữ phòng mãi.
// Chat "đấu ngai vị" với bot chính (chat.js) là tính năng cho vui, lỗi gì cũng bỏ qua, không ảnh hưởng việc giữ phòng.
// Lúc bot chính bận nạp dữ liệu sau deploy, 2 bot tám chuyện 30s/tin (banter.js) — bot nhỏ giữ phòng tới khi bot chính nạp xong.
// Chỉ đọc tin của BOT CHÍNH ở kênh chat (để AI đáp lại đúng lời nó); bot chính tag bot nhỏ nên không cần Message Content intent.
const { Client, GatewayIntentBits, Options, Events } = require('discord.js');
const { joinVoiceChannel, getVoiceConnection, VoiceConnectionStatus, entersState } = require('@discordjs/voice');
const { decideRelease } = require('./logic');
const { say, noteMainLine, noteMainMessage, waitMainLine } = require('./chat');
const banter = require('./banter');
const cooldown = require('./cooldown');
const { tease } = require('./tease');
const tts = require('./tts');

const TOKEN = process.env.DISCORD_TOKEN;
const HOME = String(process.env.VOICE_HOME_CHANNEL_ID || '').trim();
const MAIN_BOT_ID = String(process.env.MAIN_BOT_ID || '').trim();
const STABLE_MS = Number(process.env.STABLE_MS) > 0 ? Number(process.env.STABLE_MS) : 45_000;
const STRAY_MS = Number(process.env.STRAY_MS) > 0 ? Number(process.env.STRAY_MS) : 600_000;

if (!TOKEN || !/^\d{5,}$/.test(HOME) || !/^\d{5,}$/.test(MAIN_BOT_ID)) {
  console.error('Thiếu/sai ENV: cần DISCORD_TOKEN, VOICE_HOME_CHANNEL_ID, MAIN_BOT_ID (xem .env.example).');
  process.exit(1);
}

const log = (text) => console.log(`[${new Date().toISOString()}] ${text}`);
const msg = (e) => (e && e.message ? e.message : String(e));

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates, GatewayIntentBits.GuildMessages],
  makeCache: Options.cacheWithLimits({
    MessageManager: 0, ThreadManager: 0, PresenceManager: 0, GuildBanManager: 0, GuildInviteManager: 0,
    StageInstanceManager: 0, GuildScheduledEventManager: 0, AutoModerationRuleManager: 0, ReactionManager: 0,
  }),
});

const state = { released: false, joinedAt: 0, mainInRoom: false, mainSince: 0, seenMainLeft: false };
let guildId = '';
let loopTimer = null;
let failCount = 0;
let busy = false;

async function ensureInRoom() {
  const channel = await client.channels.fetch(HOME);
  if (!channel || !channel.isVoiceBased()) throw new Error(`VOICE_HOME_CHANNEL_ID (${HOME}) không phải kênh voice`);
  guildId = channel.guild.id;
  const existing = getVoiceConnection(guildId);
  if (existing && existing.state.status === VoiceConnectionStatus.Ready && existing.joinConfig.channelId === HOME) return;
  if (existing) existing.destroy();

  const connection = joinVoiceChannel({
    channelId: HOME,
    guildId,
    adapterCreator: channel.guild.voiceAdapterCreator,
    selfDeaf: true, // chỉ giữ chỗ, không nghe/phát gì
    selfMute: false,
  });
  connection.on(VoiceConnectionStatus.Disconnected, async () => {
    try {
      await Promise.race([
        entersState(connection, VoiceConnectionStatus.Signalling, 5_000),
        entersState(connection, VoiceConnectionStatus.Connecting, 5_000),
      ]);
    } catch {
      if (connection.state.status !== VoiceConnectionStatus.Destroyed) connection.destroy(); // vòng kiểm tra sẽ vào lại
    }
  });
  await entersState(connection, VoiceConnectionStatus.Ready, 30_000);
  if (!state.joinedAt) log(`✅ Đã vào phòng voice ${HOME} — giữ chỗ cho bot chính.`);
  const firstJoin = !state.joinedAt;
  state.joinedAt = state.joinedAt || Date.now();
  maybeVictory();
  if (firstJoin) startSelfTest();
}

// THỬ GIỌNG NHANH: đặt ENV TTS_SELFTEST=true rồi vào ngồi phòng treo -> bot nhỏ vào phòng và nói 1 câu thử (đợi tối đa 5 phút cho tới khi có người thật trong phòng).
// Chỉ để kiểm tra tiếng; xong thì xoá ENV này. Lỗi gì cũng bỏ qua, không ảnh hưởng việc giữ phòng.
function startSelfTest() {
  if (!/^(1|true|yes|on)$/i.test(String(process.env.TTS_SELFTEST || '').trim())) return;
  const startedAt = Date.now();
  const attempt = async () => {
    if (state.released) return;
    let ok = false;
    try { ok = await tts.speak(client, 'Alo alo, em là Tiểu Nhất đây. Cả nhà nghe rõ em nói không nè?', { env: process.env }); } catch { /* bỏ qua */ }
    if (ok) return log('🔊 TTS_SELFTEST: đã nói câu thử trong phòng.');
    if (Date.now() - startedAt < 5 * 60 * 1000) setTimeout(attempt, 5_000).unref();
    else log('🔇 TTS_SELFTEST: không nói được (phòng không có người thật, thiếu GEMINI_API_KEY hoặc quyền Speak) — xem log lỗi Gemini/phát tiếng phía trên.');
  };
  setTimeout(attempt, 3_000).unref();
}

async function tick() {
  loopTimer = null;
  if (state.released) return;
  busy = true;
  let delay = 30_000;
  try {
    await ensureInRoom();
    failCount = 0;
  } catch (error) {
    failCount += 1;
    delay = Math.min(5_000 * 2 ** (failCount - 1), 30_000);
    console.error(`Lỗi vào voice (lần ${failCount}, thử lại sau ${Math.round(delay / 1000)}s): ${msg(error)}`);
    const c = guildId && getVoiceConnection(guildId);
    if (c) { try { c.destroy(); } catch { /* bỏ qua */ } }
  } finally {
    busy = false;
  }
  if (!state.released) loopTimer = setTimeout(tick, delay);
}

// Theo dõi bot chính trong phòng treo.
function noteMain(inRoom) {
  const now = Date.now();
  if (inRoom && !state.mainInRoom) state.mainSince = now;
  if (!inRoom && state.mainInRoom) state.seenMainLeft = true;
  if (!inRoom && !state.joinedAt && !state.mainInRoom) state.seenMainLeft = true; // khởi động mà bot chính đang vắng sẵn
  state.mainInRoom = inRoom;
  maybeVictory();
}

// Bot chính đã rời phòng và bot nhỏ đang giữ phòng -> hả hê 1 câu (chỉ 1 lần mỗi lần chạy).
let victorySaid = false;
let quietRun = false; // true = lần này bot chính chỉ đi nói ở phòng khác và bot nhỏ vừa chat chưa lâu -> bỏ cả câu hả hê lẫn câu chịu thua
function maybeVictory() {
  if (victorySaid || state.released || !state.joinedAt || state.mainInRoom || !state.seenMainLeft || banter.isVisit()) return; // lượt "ghé chơi": bot chính chỉ chớp rớt kết nối thì không hả hê
  victorySaid = true;
  (async () => {
    // Bot chính nói câu "thua hiệp này" ngay trước khi thoát nên tin có thể tới trễ hơn sự kiện voice 1 chút -> đợi tối đa 1.5s để đáp đúng lời nó.
    const mainLine = await waitMainLine({ since: state.joinedAt, maxAgeMs: 3 * 60 * 1000 });
    // Có câu của bot chính = reset/deploy (kịch bản chính) -> chat như thường. Không có = bot chính chỉ đi nói ở phòng khác -> áp cooldown.
    if (!mainLine && (await cooldown.isCooling(client))) {
      quietRun = true;
      log(`🤫 Bot chính chỉ đi nói ở phòng khác và mình mới chat chưa tới ${Math.round(cooldown.cooldownMs() / 60000)} phút — giữ phòng im lặng.`);
      return;
    }
    await say(client, 'victory', { context: () => mainLine });
  })().catch(() => {});
}

// Phòng hờ lỡ mất sự kiện VoiceStateUpdate: đối chiếu lại với cache voice state của server mỗi vòng kiểm tra.
function syncMainFromCache() {
  try {
    const guild = guildId && client.guilds.cache.get(guildId);
    if (!guild) return;
    const vs = guild.voiceStates.cache.get(MAIN_BOT_ID);
    const inRoom = Boolean(vs && vs.channelId === HOME);
    if (inRoom !== state.mainInRoom) noteMain(inRoom);
  } catch { /* bỏ qua */ }
}

// Ghi lại câu của bot chính ở kênh chat để AI đáp lại (bỏ qua tin của người khác, kênh khác).
const CHAT_CHANNEL = String(process.env.CHAT_CHANNEL_ID || '1561280823947169893').trim();
client.on(Events.MessageCreate, (m) => {
  try {
    if (!m || !m.author || m.author.id !== MAIN_BOT_ID || m.channelId !== CHAT_CHANNEL) return;
    noteMainLine(m.content);
    noteMainMessage(m.id, m.createdTimestamp || Date.now()); // để các câu say() (hả hê/chịu thua/chào cuối) reply đúng tin của bot chính
    // Tám chuyện lúc bot chính bận nạp dữ liệu (banter.js): tin im lặng của bot chính -> đáp lại đúng 30s sau; tin thường sau đó = bot chính nạp xong,
    // đòi lại ngai vị -> coi như "đã thấy bot chính quay lại" để bot nhỏ chịu thua rồi rời phòng (logic.js R1) — sau khi bot chính ở lại ổn định STABLE_MS.
    banter.onMainMessage(m, client, { onDone: () => { state.seenMainLeft = true; } });
  } catch { /* bỏ qua */ }
});

// LỆNH THỬ GIỌNG: gõ "@minibot test" hoặc "@minibot test <câu muốn đọc>". Tin có tag bot nên đọc được mà không cần Message Content intent.
client.on(Events.MessageCreate, async (m) => {
  try {
    if (!m || !m.guild || !m.author || m.author.bot || !m.mentions.users.has(client.user.id)) return;
    const hit = String(m.content || '').replace(/<@!?\d+>/g, '').trim().match(/^test(?:\s+([\s\S]+))?$/i);
    if (!hit) return;
    const say1 = (content) => m.reply({ content, allowedMentions: { parse: [], repliedUser: false } });
    if (state.released || !getVoiceConnection(m.guild.id)) return await say1('Em chưa ở trong phòng voice.');
    if (m.member?.voice?.channelId !== HOME) return await say1(`Vào phòng <#${HOME}> rồi gõ lại nha.`);
    const ok = await tts.speak(client, hit[1] || 'Alo alo, em là Tiểu Nhất đây. Nghe rõ em không nè?', { env: process.env });
    await say1(ok ? '🔊 Em nói xong rồi đó.' : '🔇 Không phát được, xem Deploy Logs của minibot (GEMINI_API_KEY, quyền Speak, TTS có đang tắt không).');
  } catch (error) { console.warn('Lỗi lệnh test giọng:', msg(error)); }
});

client.on(Events.VoiceStateUpdate, (_old, next) => {
  if (state.released || next.id !== MAIN_BOT_ID) return;
  noteMain(next.channelId === HOME);
});

async function release(reason) {
  if (state.released) return;
  state.released = true;
  banter.stop(); // huỷ lượt tám chuyện đang chờ (nếu có)
  log(`👋 Rời phòng và tắt: ${reason}.`);
  if (loopTimer) { clearTimeout(loopTimer); loopTimer = null; }
  if (banter.wasActive()) await banter.waitGap(); // đã tám chuyện: câu chịu thua cũng cách câu chốt của bot chính >= 30s
  if (state.seenMainLeft && !quietRun) await say(client, banter.isVisit() ? 'visitEnd' : 'concede', { context: () => waitMainLine({ since: state.mainSince }, 2000) }); // chịu thua 1 câu trước khi đi (tối đa ~4 giây, không bao giờ ném lỗi); vẫn đang ở phòng trong lúc nói
  // Ghé chơi xong thì trêu cả kênh chat chung (TEASE_CHANNEL_ID, mặc định 1472424393215840374). Để sau câu chào; khác kênh với kênh đấu ngai vị nên bot chính không tưởng đây là câu đáp của mình.
  if (banter.isVisit()) await tease(client, {});
  try { const c = guildId && getVoiceConnection(guildId); if (c) c.destroy(); } catch { /* bỏ qua */ }
  await new Promise((r) => setTimeout(r, 1500));
  try { await client.destroy(); } catch { /* bỏ qua */ } // đăng xuất -> bot hiện offline; tiến trình chờ bot chính tắt service
  setInterval(() => {}, 60 * 60 * 1000); // giữ tiến trình sống tới khi service bị dừng (không tự thoát để Railway khỏi bật lại)
}

client.once(Events.ClientReady, async () => {
  log(`Đã đăng nhập: ${client.user.tag}`);
  try {
    const channel = await client.channels.fetch(HOME);
    const vs = channel && channel.guild ? channel.guild.voiceStates.cache.get(MAIN_BOT_ID) : null;
    noteMain(Boolean(vs && vs.channelId === HOME));
    if (state.mainInRoom) state.mainSince = Date.now();
  } catch (error) { console.error('Không đọc được trạng thái bot chính lúc khởi động:', msg(error)); }
  tick();
  setInterval(() => {
    syncMainFromCache();
    const reason = decideRelease(state, Date.now(), { stableMs: STABLE_MS, strayMs: STRAY_MS });
    // Đang tám chuyện = bot chính còn bận nạp dữ liệu -> chưa rời (kể cả luật phòng hờ STRAY_MS). Bot chính chốt (đòi ngai vị) hoặc im >5 phút thì hết giữ.
    if (reason && !banter.holding()) release(reason).catch(() => {});
  }, 5_000).unref();
});

function shutdownNow(signal) {
  log(`Nhận ${signal} — rời voice và thoát.`);
  try { const c = guildId && getVoiceConnection(guildId); if (c) c.destroy(); } catch { /* bỏ qua */ }
  client.destroy().catch(() => {}).finally(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGTERM', () => shutdownNow('SIGTERM'));
process.on('SIGINT', () => shutdownNow('SIGINT'));
process.on('unhandledRejection', (e) => console.error('unhandledRejection:', msg(e)));

client.login(TOKEN).catch((error) => { console.error('Đăng nhập thất bại:', msg(error)); process.exit(1); });
