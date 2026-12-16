'use strict';
// Test tts.js (đọc to trong phòng voice) với discord.js voice giả + fetch giả. Chạy: node testTts.js
const assert = require('assert');
const Module = require('module');

const played = [];
let subscribed = 0;
const voiceStates = new Map();
let connection = null;
const origLoad = Module._load;
Module._load = function (request, ...rest) {
  if (request === '@discordjs/voice') return {
    VoiceConnectionStatus: { Ready: 'ready' },
    AudioPlayerStatus: { Playing: 'playing', Idle: 'idle' },
    StreamType: { Raw: 'raw', Arbitrary: 'arbitrary' },
    getVoiceConnection: () => connection || undefined,
    createAudioPlayer: () => ({ on() {}, play(r) { played.push(r); }, stop() {} }),
    createAudioResource: (stream, o) => ({ stream, inputType: o.inputType }),
    entersState: async (p) => p,
  };
  return origLoad.call(this, request, ...rest);
};
const tts = require('./tts');

const HOME = '1525389720685908022', MAIN = '111111111111111111', ME = '222222222222222222';
const env = { GEMINI_API_KEY: 'k', VOICE_HOME_CHANNEL_ID: HOME, MAIN_BOT_ID: MAIN };
const guild = { id: 'g1', voiceStates: { cache: voiceStates } };
const client = { user: { id: ME }, channels: { fetch: async () => ({ id: HOME, guild }) } };
const setRoom = (ids) => { voiceStates.clear(); for (const [id, bot] of ids) voiceStates.set(id, { id, channelId: HOME, member: { user: { bot } } }); };
connection = { joinConfig: { channelId: HOME }, state: { status: 'ready' }, subscribe: () => { subscribed += 1; return { unsubscribe() {} }; } };

// WAV 24kHz mono 16-bit giả: 0.5 giây
function wav(samples, rate = 24000) {
  const data = Buffer.alloc(samples * 2); for (let i = 0; i < samples; i++) data.writeInt16LE(Math.round(Math.sin(i / 10) * 8000), i * 2);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}
const okFetch = (body) => async () => ({ status: 200, ok: true, json: async () => body });
const geminiBody = (buf, mime = 'audio/wav') => ({ candidates: [{ content: { parts: [{ inlineData: { mimeType: mime, data: buf.toString('base64') } }] } }] });

(async () => {
  // 1) làm sạch câu đọc
  assert.strictEqual(tts.cleanForSpeech('Chị ơi 🥺 <@123> xem https://x.y **nè** @everyone!'), 'Chị ơi xem nè !'.replace(' !', '!'));
  assert.strictEqual(tts.cleanForSpeech('🌙 💫'), '');
  assert(tts.cleanForSpeech('a. '.repeat(300), 100).length <= 100);

  // 2) giải mã WAV + nội suy 24k mono -> 48k stereo
  const d = tts.decodeGeminiAudio(wav(12000).toString('base64'), 'audio/wav');
  assert.strictEqual(d.rate, 24000); assert.strictEqual(d.pcm.length, 24000);
  const out = tts.toDiscordPcm(d.pcm, d.rate, 0);
  assert.strictEqual(out.length, 12000 * 2 * 4); // x2 mẫu, x2 kênh, 2 byte
  assert.strictEqual(out.readInt16LE(0), out.readInt16LE(2)); // 2 kênh giống nhau
  assert.strictEqual(tts.toDiscordPcm(d.pcm, d.rate, 200).length, out.length + 9600 * 4); // 200ms im lặng đầu
  const raw = tts.decodeGeminiAudio(Buffer.alloc(4800).toString('base64'), 'audio/L16;rate=16000');
  assert.strictEqual(raw.rate, 16000);

  // 3) điều kiện đọc
  assert(!tts.enabled({})); assert(!tts.enabled({ ...env, TTS_ENABLED: 'false' })); assert(!tts.enabled({ ...env, CHAT_ENABLED: 'off' })); assert(tts.enabled(env));
  setRoom([[MAIN, true], [ME, true]]); // chỉ có bot
  let calls = 0;
  const countFetch = async (...a) => { calls += 1; return okFetch(geminiBody(wav(12000)))(...a); };
  assert.strictEqual(await tts.prepare(client, 'Chào cả nhà nha', { env, fetchImpl: countFetch }), null);
  assert.strictEqual(calls, 0, 'phòng chỉ có bot -> không gọi Gemini');

  // 4) có người thật -> tạo tiếng + phát
  setRoom([[MAIN, true], [ME, true], ['333333333333333333', false]]);
  const audio = await tts.prepare(client, 'Chào cả nhà nha', { env, fetchImpl: countFetch });
  assert(audio && audio.type === 'pcm' && audio.buf.length > 0 && calls === 1);
  assert.strictEqual(await tts.speak(client, 'Chào cả nhà nha', { env, audio }), true);
  assert.strictEqual(played.length, 1); assert.strictEqual(played[0].inputType, 'raw'); assert.strictEqual(subscribed, 1);
  // không truyền audio -> tự tạo
  assert.strictEqual(await tts.speak(client, 'Em đi ngủ đây', { env, fetchImpl: countFetch }), true);
  assert.strictEqual(played.length, 2);
  // audio là Promise null (đã thử mà lỗi) -> không phát
  assert.strictEqual(await tts.speak(client, 'x', { env, audio: Promise.resolve(null) }), false);
  assert.strictEqual(played.length, 2);

  // 5) người cuối rời phòng ngay trước khi phát -> im
  setRoom([[MAIN, true], [ME, true]]);
  assert.strictEqual(await tts.speak(client, 'Chào', { env, audio }), false);
  assert.strictEqual(played.length, 2);
  setRoom([[MAIN, true], [ME, true], ['333333333333333333', false]]);

  // 6) kiểu khai báo giọng: 400 ở kiểu mới -> thử kiểu cũ; model lỗi 429 -> model sau
  const bodies = [];
  const seq = async (url, o) => {
    bodies.push(JSON.parse(o.body).generationConfig.speechConfig.voiceConfig);
    if (bodies.length === 1) return { status: 400, ok: false };
    return okFetch(geminiBody(wav(6000)))();
  };
  const a2 = await tts.prepare(client, 'Thử kiểu giọng', { env: { ...env, TTS_MODEL: 'm1' }, fetchImpl: seq });
  assert(a2 && bodies.length === 2 && bodies[0].voice === 'Leda' && bodies[1].prebuiltVoiceConfig.voiceName === 'Leda');
  let n = 0;
  const models = [];
  const m429 = async (url) => { models.push(url.split('/models/')[1].split(':')[0]); if (++n === 1) return { status: 429, ok: false }; return okFetch(geminiBody(wav(6000)))(); };
  const a3 = await tts.prepare(client, 'Thử model', { env: { ...env, TTS_MODEL: 'a,b' }, fetchImpl: m429 });
  assert(a3 && models.join() === 'a,b');

  // 7) Gemini hỏng hoàn toàn (không có ffmpeg-static ở đây) -> null, không ném lỗi
  assert.strictEqual(await tts.prepare(client, 'Lỗi hết', { env: { ...env, TTS_MODEL: 'z' }, fetchImpl: async () => { throw new Error('mạng'); } }), null);

  // 8) hàng đợi: 2 câu liền nhau phát lần lượt, không chồng
  const before = played.length;
  const [r1, r2] = await Promise.all([tts.speak(client, 'Một', { env, audio }), tts.speak(client, 'Hai', { env, audio })]);
  assert(r1 && r2 && played.length === before + 2);

  // 9) CHẾ ĐỘ CHỈ-VOICE (mặc định): không đăng chữ ra kênh nào, chỉ nói trong phòng
  const chat = require('./chat'); const { tease } = require('./tease');
  const texts = [];
  const vClient = { user: { id: ME }, channels: { fetch: async (id) => (id === HOME ? { id: HOME, guild } : { send: async (p) => { texts.push(p.content); } }) } };
  const realFetch = globalThis.fetch;
  globalThis.fetch = okFetch(geminiBody(wav(12000)));
  try {
    const p0 = played.length;
    chat.resetForTest();
    assert.strictEqual(await chat.say(vClient, 'concede', { env, generate: async () => 'Chị về rồi nè, em đi ngủ đây nha!' }), true);
    assert.strictEqual(texts.length, 0, 'voice-only: say() không đăng chữ');
    assert.strictEqual(played.length, p0 + 1, 'say() đã nói trong phòng');
    const said = await chat.sayBanter(vClient, { env, slot: 'banter', generate: async () => 'Hừ, ngươi luyện từ từ đi, ta giữ phòng cho!' });
    assert.strictEqual(said, 'Hừ, ngươi luyện từ từ đi, ta giữ phòng cho!', 'sayBanter vẫn trả câu đã nói (để nhớ/tránh lặp)');
    await new Promise((r) => setTimeout(r, 50));
    assert.strictEqual(texts.length, 0, 'voice-only: sayBanter không đăng chữ');
    assert.strictEqual(played.length, p0 + 2, 'sayBanter đã nói trong phòng (chạy nền)');
    assert.strictEqual(await tease(vClient, { env, rng: () => 0 }), true);
    assert.strictEqual(texts.length, 0, 'voice-only: tease không đăng chữ');
    assert.strictEqual(played.length, p0 + 3, 'tease đã nói trong phòng');
    // MINI_TEXT_CHAT=true: đăng cả chữ lẫn nói
    chat.resetForTest();
    assert.strictEqual(await chat.say(vClient, 'victory', { env: { ...env, MINI_TEXT_CHAT: 'true' }, generate: async () => 'Em giữ ghế cho chị đây nè!' }), true);
    assert.strictEqual(texts.length, 1); assert.strictEqual(played.length, p0 + 4);
    // phòng chỉ có bot: voice-only thì chẳng gửi gì, cũng không lỗi
    setRoom([[MAIN, true], [ME, true]]);
    chat.resetForTest();
    assert.strictEqual(await chat.say(vClient, 'concede', { env, generate: async () => 'Chị về rồi nè, em đi ngủ đây nha!' }), true);
    assert.strictEqual(texts.length, 1); assert.strictEqual(played.length, p0 + 4);
  } finally { globalThis.fetch = realFetch; }

  console.log('✅ testTts OK');
})().catch((e) => { console.error('❌', e); process.exit(1); });
