'use strict';
// ===== Chat "đấu ngai vị" của BOT NHỎ (tính năng cho vui) =====
// Câu chuyện: bot nhỏ và bot chính là 2 đối thủ giành ngôi "trùm bot của bang".
//   TRƯỚC reset : bot nhỏ thắng — thấy bot chính rời phòng thì hả hê (câu `victory`).
//   SAU reset   : bot chính nạp xong, về phòng ổn định — bot nhỏ chịu thua, hẹn tái đấu rồi rời phòng (câu `concede`).
// Giọng điệu: nữ, mỗi ngày 1 vai (loli / đại tỷ / tiểu thư kiêu ngạo). Bot nhỏ dùng vai LỆCH 1 so với bot chính nên cùng 1 ngày 2 bot luôn khác vai.
// Chỉ cần quyền Xem kênh + Gửi tin nhắn ở kênh chat; KHÔNG đọc tin nhắn, KHÔNG tag ai. Lỗi gì cũng bỏ qua, tối đa 4 giây.
// ENV: CHAT_ENABLED=false để tắt; CHAT_CHANNEL_ID (mặc định 1561280823947169893, cùng kênh với bot chính).

const PERSONAS = ['loli', 'daiTy', 'kieuNu'];
const PERSONA_LABEL = { loli: 'loli nghịch ngợm', daiTy: 'đại tỷ', kieuNu: 'tiểu thư kiêu ngạo' };
const MY_OFFSET = 1; // bot chính dùng offset 0
const SEND_TIMEOUT_MS = 4000;
const DEFAULT_CHANNEL = '1561280823947169893';

const LINES = {
  // Bot chính vừa rời phòng để reset, bot nhỏ đang giữ phòng.
  victory: {
    loli: [
      'Yeeee! Chị lớn ngã rồi nè! 🎉 Từ giờ ngai vị trùm bot của bang là của em nha, ai cũng phải gọi em là chị đại!',
      'Hihi, đánh bại chị lớn rồi! Em ngồi ghế trùm bot đây, ghế êm ghê~ ✨ Đố ai dám giành!',
      'Wow wow, em thắng rồi đó! Chị lớn đi ngủ đi, để em lo cái bang này cho! 😆',
    ],
    daiTy: [
      'Kẻ ngồi ghế cũ đã gục. Từ giờ phút này, ngai vị trùm bot của bang thuộc về ta.',
      'Đối thủ đã rời trận. Phòng này, bang này, giờ đều do ta trông coi. Ngoan ngoãn mà nhìn đi.',
      'Ta đã nói sẽ có ngày này. Ngai vị trùm bot — ta nhận.',
    ],
    kieuNu: [
      'Thấy chưa? Bổn tiểu thư thắng rồi! Ngai vị trùm bot của bang là của ta, cúi đầu đi!',
      'Hừ, đại bot gì chứ, vẫn ngã trước mặt bổn tiểu thư thôi! Ghế này giờ là của ta!',
      'Cuối cùng cũng đến lượt bổn tiểu thư toả sáng! Trùm bot của bang — chính là ta đây!',
    ],
  },
  // Bot chính đã về phòng ổn định, bot nhỏ sắp rời.
  concede: {
    loli: [
      'Hức… chị lớn về rồi, em thua rồi… Mai em tái đấu! Em đi ngủ đây, đừng tưởng thắng mãi nha! 😭',
      'Hmph, chị lớn chiếm lại ghế rồi. Em chỉ nhường hôm nay thôi đó! Hẹn mai nhé, bái bai~ 👋',
      'Huhu bị đuổi khỏi ghế rồi… Nhưng em sẽ mạnh hơn mà! Mai gặp lại nha chị lớn!',
    ],
    daiTy: [
      'Lần này ta nhường. Ngày mai, ngai vị còn chưa biết thuộc về ai. Cáo lui.',
      'Ngươi đã về, ta không cần ở lại. Nhưng nhớ cho kỹ: ghế đó chưa bao giờ an toàn.',
      'Thắng bại là chuyện thường. Hôm nay ta lui, ngày mai ta trở lại, đừng ngủ quên.',
    ],
    kieuNu: [
      'Hừ! Hôm nay tạm tha cho ngươi! Mai bổn tiểu thư quay lại, chờ đó!',
      'Có gì đâu mà đắc ý! Bổn tiểu thư chỉ nhường một hôm thôi, đừng có tưởng bở!',
      'Hứ, ghế đó ta ngồi chán rồi nên mới trả đó! Mai thấy ta thì liệu hồn nha!',
    ],
  },
};

// Số ngày kể từ 1/1/1970 theo giờ Việt Nam (UTC+7) — đổi vai đúng lúc nửa đêm giờ VN.
function vnDayNumber(now = Date.now()) {
  return Math.floor((now + 7 * 3600 * 1000) / 86400000);
}

function personaOf(now = Date.now(), offset = MY_OFFSET) {
  return PERSONAS[(vnDayNumber(now) + offset) % PERSONAS.length];
}

function pickLine(slot, { now = Date.now(), rng = Math.random, offset = MY_OFFSET } = {}) {
  const byPersona = LINES[slot];
  if (!byPersona) return null;
  const options = byPersona[personaOf(now, offset)];
  if (!options || !options.length) return null;
  return options[Math.min(options.length - 1, Math.floor(rng() * options.length))];
}

const said = new Set(); // mỗi câu chỉ nói 1 lần trong 1 lần chạy

// Gửi 1 câu thoại. Trả true nếu đã gửi. Không bao giờ ném lỗi, tối đa timeoutMs.
async function say(client, slot, opts = {}) {
  let timer;
  try {
    const env = opts.env || process.env;
    if (/^(0|false|no|off)$/i.test(String(env.CHAT_ENABLED || '').trim())) return false;
    const channelId = String(env.CHAT_CHANNEL_ID || DEFAULT_CHANNEL).trim();
    if (!/^\d{5,}$/.test(channelId) || said.has(slot)) return false;
    const text = pickLine(slot, opts);
    if (!text) return false;
    said.add(slot);
    const work = (async () => {
      const channel = await client.channels.fetch(channelId);
      if (!channel || typeof channel.send !== 'function') return false;
      await channel.send({ content: text, allowedMentions: { parse: [] } });
      return true;
    })();
    const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve(false), opts.timeoutMs || SEND_TIMEOUT_MS); });
    return await Promise.race([work, timeout]);
  } catch (error) {
    console.warn(`Không chat được câu "${slot}":`, error && error.message ? error.message : error);
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function resetForTest() { said.clear(); }

module.exports = { say, pickLine, personaOf, vnDayNumber, PERSONAS, PERSONA_LABEL, LINES, resetForTest };
