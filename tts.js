'use strict';
// ===== Giọng nói (text-to-speech) của BOT NHỎ =====
// Bot nhỏ đọc to những câu nó vừa chat (câu đáp, câu chào cuối, câu trêu) ngay trong phòng voice nó đang ngồi (VOICE_HOME_CHANNEL_ID).
// Giọng nữ dễ thương: Gemini TTS (mặc định giọng "Leda" - trẻ trung). Gemini lỗi thì thử Google TTS (cần ffmpeg-static), cả hai lỗi thì bỏ qua tiếng.
// Chỉ đọc khi: TTS bật, có GEMINI_API_KEY, bot nhỏ đang Ready trong phòng treo và phòng có ÍT NHẤT 1 người thật (phòng chỉ có bot thì im lặng).
// Không bao giờ ném lỗi, có trần thời gian, không đụng việc giữ phòng. Cách làm: lấy PCM 24kHz -> nội suy ra 48kHz stereo -> phát dạng Raw (không cần ffmpeg).
// ENV: TTS_ENABLED=false để tắt; TTS_VOICE (mặc định Leda); TTS_MODEL (danh sách cách nhau dấu phẩy, thử lần lượt); TTS_STYLE (lời dặn giọng đọc); TTS_MAX_CHARS (mặc định 280).
const { Readable } = require('stream');

const DEFAULT_MODELS = 'gemini-3.8-flash-lite-tts,gemini-3.8-flash-tts,gemini-3.1-flash-tts-preview';
const DEFAULT_VOICE = 'Leda';
const DEFAULT_STYLE = 'Đọc bằng giọng nữ trẻ rất dễ thương, nhí nhảnh, tươi vui, nhẹ nhàng, hơi nũng nịu một chút';
const OUT_RATE = 48000;
const off = (v) => /^(0|false|no|off)$/i.test(String(v || '').trim());
const ICON_STRIP = /<a?:\w+:\d+>|[\p{Extended_Pictographic}️‍]/gu;

function enabled(env = process.env) {
  return !off(env.TTS_ENABLED) && !off(env.CHAT_ENABLED) && Boolean(String(env.GEMINI_API_KEY || '').trim());
}

// Bỏ emoji, tag, link, markdown; cắt gọn để đọc cho tự nhiên. Trả '' nếu chẳng còn gì đáng đọc.
function cleanForSpeech(text, max = 280) {
  let t = String(text || '')
    .replace(ICON_STRIP, ' ')
    .replace(/<[@#][!&]?\d+>/g, ' ')
    .replace(/@(everyone|here)/gi, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[*_~`|>]+/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([!?.,~…])/g, '$1')
    .trim();
  if (t.length > max) {
    const cut = t.slice(0, max);
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    t = end > 40 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, '');
  }
  return /\p{L}{2,}/u.test(t) ? t : '';
}

// PCM s16le mono `rate` Hz -> s16le STEREO 48kHz (nội suy tuyến tính). Chèn thêm `padMs` im lặng ở đầu để tiếng không bị cụt.
function toDiscordPcm(pcm, rate, padMs = 200) {
  const n = Math.floor(pcm.length / 2);
  const src = new Int16Array(n);
  for (let i = 0; i < n; i++) src[i] = pcm.readInt16LE(i * 2);
  const outFrames = Math.max(0, Math.floor((n * OUT_RATE) / rate));
  const pad = Math.floor((OUT_RATE * padMs) / 1000);
  const out = Buffer.alloc((pad + outFrames) * 4);
  const step = rate / OUT_RATE;
  for (let j = 0; j < outFrames; j++) {
    const pos = j * step;
    const i = Math.floor(pos);
    const frac = pos - i;
    const a = src[i];
    const b = i + 1 < n ? src[i + 1] : a;
    const v = Math.max(-32768, Math.min(32767, Math.round(a + (b - a) * frac)));
    const off4 = (pad + j) * 4;
    out.writeInt16LE(v, off4);
    out.writeInt16LE(v, off4 + 2);
  }
  return out;
}

// Gemini trả WAV (có header RIFF) hoặc PCM trần kèm mimeType "audio/L16;rate=24000". Trả { pcm, rate } hoặc null.
function decodeGeminiAudio(base64, mimeType) {
  const buf = Buffer.from(String(base64 || ''), 'base64');
  if (buf.length < 100) return null;
  let rate = Number((/rate=(\d+)/i.exec(String(mimeType || '')) || [])[1]) || 24000;
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE') {
    let p = 12;
    let channels = 1;
    while (p + 8 <= buf.length) {
      const id = buf.toString('ascii', p, p + 4);
      const size = buf.readUInt32LE(p + 4);
      if (id === 'fmt ') { channels = buf.readUInt16LE(p + 10); rate = buf.readUInt32LE(p + 12); }
      if (id === 'data') {
        let pcm = buf.subarray(p + 8, Math.min(buf.length, p + 8 + size));
        if (channels === 2) { // hiếm gặp: lấy kênh trái
          const mono = Buffer.alloc(Math.floor(pcm.length / 4) * 2);
          for (let i = 0; i < mono.length / 2; i++) mono.writeInt16LE(pcm.readInt16LE(i * 4), i * 2);
          pcm = mono;
        }
        return pcm.length ? { pcm, rate } : null;
      }
      p += 8 + size + (size % 2);
    }
    return null;
  }
  return { pcm: buf, rate };
}

async function geminiTts(text, env, fetchImpl) {
  const key = String(env.GEMINI_API_KEY || '').trim();
  const voice = String(env.TTS_VOICE || DEFAULT_VOICE).trim();
  const style = String(env.TTS_STYLE || DEFAULT_STYLE).trim();
  const models = String(env.TTS_MODEL || DEFAULT_MODELS).split(',').map((m) => m.trim()).filter(Boolean);
  const deadline = Date.now() + 12_000;
  // Hai cách khai báo giọng (bản mới: voice, bản cũ: prebuiltVoiceConfig.voiceName) -> thử lần lượt cho chắc.
  const shapes = [
    { voice },
    { prebuiltVoiceConfig: { voiceName: voice } },
  ];
  for (const model of models) {
    for (const voiceConfig of shapes) {
      const left = deadline - Date.now();
      if (left < 800) return null;
      try {
        const res = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: `${style}: ${text}` }] }],
            generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig } },
          }),
          signal: AbortSignal.timeout(left),
        });
        if (res.status === 400) continue; // sai kiểu khai báo giọng / model không nhận -> thử kiểu kế
        if (!res.ok) { console.warn(`Gemini TTS ${model} lỗi ${res.status} — thử model khác.`); break; }
        const data = await res.json();
        const part = (data?.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData && p.inlineData.data);
        const audio = part && decodeGeminiAudio(part.inlineData.data, part.inlineData.mimeType);
        if (audio) return { type: 'pcm', buf: toDiscordPcm(audio.pcm, audio.rate) };
      } catch (error) {
        console.warn(`Gemini TTS ${model} thất bại:`, error && error.message ? error.message : error);
        break;
      }
    }
  }
  return null;
}

// Dự phòng: Google dịch đọc (mp3, tiếng Việt, giọng nữ). Cần ffmpeg-static; không có -> bỏ qua.
async function googleTts(text, fetchImpl) {
  try {
    require.resolve('ffmpeg-static');
    const q = text.length > 190 ? `${text.slice(0, 190).replace(/\s+\S*$/, '')}` : text;
    const res = await fetchImpl(`https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=vi&q=${encodeURIComponent(q)}`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > 500 ? { type: 'mp3', buf } : null;
  } catch { return null; }
}

// Phòng treo có người thật không? (bỏ bot nhỏ, bot chính và mọi bot khác). Trả { guild, connection } hoặc null.
async function roomReady(client, env) {
  try {
    const { getVoiceConnection, VoiceConnectionStatus } = require('@discordjs/voice');
    const home = String(env.VOICE_HOME_CHANNEL_ID || '').trim();
    if (!home) return null;
    const channel = await client.channels.fetch(home);
    if (!channel || !channel.guild) return null;
    const guild = channel.guild;
    const connection = getVoiceConnection(guild.id);
    if (!connection || connection.joinConfig.channelId !== home || connection.state.status !== VoiceConnectionStatus.Ready) return null;
    const mainId = String(env.MAIN_BOT_ID || '').trim();
    const myId = client.user && client.user.id;
    const humans = [...guild.voiceStates.cache.values()].filter((v) => v.channelId === home && v.id !== myId && v.id !== mainId && !(v.member && v.member.user && v.member.user.bot));
    return humans.length ? { guild, connection } : null;
  } catch { return null; }
}

// Tạo sẵn file tiếng (chạy song song với việc gửi chữ). Không bao giờ ném lỗi; trả { type, buf } hoặc null.
async function prepare(client, text, { env = process.env, fetchImpl = fetch } = {}) {
  try {
    if (!enabled(env)) return null;
    const clean = cleanForSpeech(text, Number(env.TTS_MAX_CHARS) > 0 ? Number(env.TTS_MAX_CHARS) : 280);
    if (!clean) return null;
    if (!(await roomReady(client, env))) return null;
    return (await geminiTts(clean, env, fetchImpl)) || (await googleTts(clean, fetchImpl));
  } catch (error) {
    console.warn('Không tạo được tiếng:', error && error.message ? error.message : error);
    return null;
  }
}

let player = null;
let chain = Promise.resolve();

async function playAudio(connection, audio, maxMs) {
  const v = require('@discordjs/voice');
  if (!player) {
    player = v.createAudioPlayer();
    player.on('error', (e) => console.warn('Lỗi phát tiếng:', e && e.message ? e.message : e));
  }
  const resource = v.createAudioResource(Readable.from([audio.buf]), { inputType: audio.type === 'pcm' ? v.StreamType.Raw : v.StreamType.Arbitrary });
  const sub = connection.subscribe(player);
  try {
    player.play(resource);
    await v.entersState(player, v.AudioPlayerStatus.Playing, 5000);
    await v.entersState(player, v.AudioPlayerStatus.Idle, maxMs);
  } finally {
    try { player.stop(true); } catch { /* bỏ qua */ }
    try { if (sub && sub.unsubscribe) sub.unsubscribe(); } catch { /* bỏ qua */ }
  }
}

// Đọc 1 câu trong phòng treo. opts.audio: kết quả prepare() (Promise hoặc giá trị) để khỏi tạo lại. Các câu xếp hàng nối đuôi nhau.
// Trả true nếu đã phát xong. Không bao giờ ném lỗi, tối đa opts.maxMs (mặc định 25s).
async function speak(client, text, opts = {}) {
  const env = opts.env || process.env;
  const maxMs = opts.maxMs || 25_000;
  const run = async () => {
    try {
      const audio = (await opts.audio) || (opts.audio === undefined ? await prepare(client, text, { env, fetchImpl: opts.fetchImpl }) : null);
      if (!audio) return false;
      const ready = await roomReady(client, env); // kiểm lại ngay trước khi phát: người cuối có thể đã rời
      if (!ready) return false;
      await playAudio(ready.connection, audio, maxMs);
      return true;
    } catch (error) {
      console.warn('Không phát được tiếng:', error && error.message ? error.message : error);
      return false;
    }
  };
  const mine = chain.then(run, run);
  chain = mine.then(() => {}, () => {});
  let timer;
  try {
    return await Promise.race([mine, new Promise((resolve) => { timer = setTimeout(() => resolve(false), maxMs); })]);
  } finally { if (timer) clearTimeout(timer); }
}

module.exports = { prepare, speak, enabled, cleanForSpeech, toDiscordPcm, decodeGeminiAudio, roomReady, DEFAULT_MODELS, DEFAULT_VOICE };
