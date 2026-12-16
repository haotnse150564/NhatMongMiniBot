'use strict';
// Bot nhỏ trêu CẢ KÊNH (mọi người) ở kênh chat chung, kiểu em út chọc các anh chị. Chỉ 1 lần mỗi lượt "ghé chơi", không ping ai.
// Kênh: TEASE_CHANNEL_ID (mặc định 1472424393215840374). Bot nhỏ cần quyền Xem kênh + Gửi tin nhắn ở kênh này.
// ENV: TEASE_ENABLED=false để tắt; có GEMINI_API_KEY thì câu trêu do AI viết mới mỗi lần (CHAT_AI=false để tắt AI), lỗi/quá 5s thì dùng câu có sẵn.
const ai = require('./ai');
const tts = require('./tts');

const DEFAULT_CHANNEL = '1472424393215840374';
const LINES = [
  'Mọi người ơi, em mới ngủ dậy mà thấy kênh im re, cả nhà đồng loạt đi tu hết rồi hả? 🤭',
  'Em điểm danh nha: ai đang online mà làm lơ em thì tự giác khai! 📣',
  'Nghe đồn trong kênh này có người hứa bao em trà sữa. Ai đồn hả? Em đồn đó!',
  'Cả bang ngồi im như tượng, em đi ngang qua chọc một cái rồi chạy đây. Hihi!',
  'Mọi người ơi, đố biết em đang nghĩ gì? Sai hết rồi, em chưa nghĩ gì á!',
  'Em chấm điểm cả kênh hôm nay: hiền thì có, siêng nói chuyện thì… cho 0 điểm nha 😝',
  'Suỵt… cả nhà đang tập trung lắm, để em phá cái: bí bo bí bo! 📣',
  'Ai đang đọc tin này mà không trả lời em thì em ghi sổ nha. Sổ em dày lắm đó!',
  'Mọi người ngồi lâu vậy lưng còn thẳng không đó? Đứng dậy vươn vai cái đi, em hỏi thăm thiệt mà!',
  'Cười một cái đi cả nhà, em tha cho rồi em đi ngủ tiếp! 😴',
];
const off = (v) => /^(0|false|no|off)$/i.test(String(v || '').trim());

const SYSTEM = 'Bạn là bot nhỏ tên "Tiểu Mộng" của bang game Nhất Mộng (kiếm hiệp), đóng vai em út nghịch ngợm. '
  + 'Hãy viết ĐÚNG 1 câu ngắn (tối đa 25 từ, tiếng Việt, tối đa 1 emoji) trêu cả kênh chat nói chung, gọi là "mọi người"/"cả nhà"/"cả bang". '
  + 'Trêu vui, dễ thương, không công kích cá nhân, không chê ngoại hình, không tục, không tag ai, không dùng @everyone/@here. Chỉ trả về câu đó, không giải thích.';

function clean(text) {
  const t = String(text || '').replace(/@(everyone|here)/gi, '').replace(/<@[!&]?\d+>/g, '').replace(/\s+/g, ' ').trim();
  return t && t.length <= 300 ? t : '';
}

async function pickLine(env, rng) {
  if (ai.aiEnabled(env)) {
    const text = clean(await ai.generate({ system: SYSTEM, user: 'Viết câu trêu mọi người trong kênh ngay bây giờ.' }, { env }));
    if (text) return text;
  }
  return LINES[Math.floor(rng() * LINES.length)];
}

// Trả true nếu đã trêu. Không bao giờ ném lỗi.
async function tease(client, { channelId, env = process.env, rng = Math.random } = {}) {
  try {
    if (off(env.TEASE_ENABLED) || off(env.CHAT_ENABLED)) return false;
    const textOn = /^(1|true|yes|on)$/i.test(String(env.MINI_TEXT_CHAT || '').trim()); // mặc định chỉ nói trong voice, không đăng chữ
    const id = String(channelId || env.TEASE_CHANNEL_ID || DEFAULT_CHANNEL).trim();
    const channel = textOn ? await client.channels.fetch(id) : null;
    if (textOn && (!channel || typeof channel.send !== 'function')) return false;
    const line = await pickLine(env, rng);
    const audio = tts.prepare(client, line, { env }); // tạo tiếng song song với việc gửi chữ
    if (textOn) await channel.send({ content: line, allowedMentions: { parse: [] } });
    await tts.speak(client, line, { env, audio }); // đọc to trong phòng voice (không ném lỗi); đợi xong rồi bot nhỏ mới rời phòng
    return true;
  } catch (e) {
    console.warn('Không trêu được:', e && e.message ? e.message : e);
    return false;
  }
}

module.exports = { tease, LINES, DEFAULT_CHANNEL };
