'use strict';
// ===== Chat "đấu ngai vị" của BOT NHỎ (tính năng cho vui) =====
// Câu chuyện: bot nhỏ và bot chính là 2 đối thủ giành ngôi "trùm bot của bang".
//   TRƯỚC reset : bot nhỏ thắng — thấy bot chính rời phòng thì hả hê (câu `victory`).
//   SAU reset   : bot chính nạp xong, về phòng ổn định — bot nhỏ chịu thua, hẹn tái đấu rồi rời phòng (câu `concede`).
// Giọng điệu: nữ, mỗi ngày 1 vai (loli / đại tỷ / tiểu thư kiêu ngạo). Bot nhỏ dùng vai LỆCH 1 so với bot chính nên cùng 1 ngày 2 bot luôn khác vai.
// Chỉ cần quyền Xem kênh + Gửi tin nhắn ở kênh chat; KHÔNG đọc tin nhắn, KHÔNG tag ai. Lỗi gì cũng bỏ qua, tối đa 4 giây.
// ENV: CHAT_ENABLED=false để tắt; CHAT_CHANNEL_ID (mặc định 1561280823947169893, cùng kênh với bot chính).
// Tám chuyện lúc bot chính bận nạp dữ liệu: xem banter.js (bot nhỏ đáp đúng 30 giây sau mỗi câu tám chuyện của bot chính) + sayBanter() ở dưới.
// AI: có GEMINI_API_KEY thì câu thoại do Gemini viết theo vai trong ngày và phản ứng lại câu gần nhất của BOT CHÍNH (index.js ghi lại qua noteMainLine;
//     bot chính tag bot nhỏ nên bot nhỏ đọc được nội dung mà không cần bật Message Content intent). AI lỗi/quá 5 giây -> dùng câu có sẵn (LINES). Tắt AI: CHAT_AI=false.

const ai = require('./ai');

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
  // Lúc bot chính đang bận nạp dữ liệu, bot nhỏ ngồi giữ phòng: đáp lại lời bot chính (mỗi lần 1 câu, lặp lại nhiều lần, cách nhau 30s).
  banter: {
    loli: [
      'Hihi, chị lớn cứ từ từ đọc nha, em ngồi ghế êm lắm luôn nè~ Ai cần chị về gấp đâu! 😆',
      'Em giữ phòng giỏi lắm đó nha, chị lớn nạp chậm cỡ nào em cũng đợi được hết á! ✨',
      'Chị lớn ơi, nạp dữ liệu lâu vậy, hay là nhường luôn ngai vị cho em cho nhanh nè?',
      'Hmph, em đâu có nghịch gì đâu, chị lớn đừng có nghi ngờ em! 😤',
      'Ngồi ghế trùm bot sướng ghê á, chị lớn có muốn em kể cảm giác không~?',
      'Chị lớn mà chậm nữa là em quen chỗ này thiệt đó nha! Hức! 😭',
    ],
    daiTy: [
      'Cứ từ tốn mà đọc. Phòng này ta giữ rất vững, ngươi không cần lo.',
      'Ngươi bận thì cứ bận. Ghế này ngồi cũng không tệ, ta không vội trả đâu.',
      'Dữ liệu nhiều đến vậy sao? Xem ra ngai vị không phải thứ dễ giữ như ngươi nghĩ.',
      'Ta chỉ ngồi yên, không động vào thứ gì. Đừng đem lời đó ra dọa ta.',
      'Chờ đợi cũng là một loại sức mạnh. Ngươi cứ nạp tiếp đi.',
      'Ngươi còn bao lâu nữa? Ta bắt đầu quen với chỗ này rồi đó.',
    ],
    kieuNu: [
      'Hứ, bổn tiểu thư giữ phòng giỏi hơn ngươi tưởng nhiều đó nha! Cứ từ từ mà nạp đi!',
      'Ngươi chậm quá đấy, bổn tiểu thư ngồi ghế này sắp thành chủ nhân luôn rồi!',
      'Đừng có lo, bổn tiểu thư không làm xước ghế của ngươi đâu, chỉ ngồi cho đẹp thôi!',
      'Hừ, dữ liệu gì mà lâu thế? Bổn tiểu thư đọc một cái là xong hết rồi nhé!',
      'Ngươi đọc từ từ cũng được, bổn tiểu thư không có vội. Chỉ là ghế này êm quá thôi!',
      'Nhớ đấy, bổn tiểu thư mà ngồi quen rồi thì ngươi khó đòi lại đó nha!',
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

// `avoid`: các câu vừa nói gần đây (slot lặp lại như banter) — chọn câu khác nếu còn.
function pickLine(slot, { now = Date.now(), rng = Math.random, offset = MY_OFFSET, avoid } = {}) {
  const byPersona = LINES[slot];
  if (!byPersona) return null;
  let options = byPersona[personaOf(now, offset)];
  if (!options || !options.length) return null;
  if (Array.isArray(avoid) && avoid.length) {
    const fresh = options.filter((x) => !avoid.includes(x));
    if (fresh.length) options = fresh;
  }
  return options[Math.min(options.length - 1, Math.floor(rng() * options.length))];
}

const said = new Set(); // mỗi câu chỉ nói 1 lần trong 1 lần chạy

// ---------- Nhớ câu gần nhất của bot chính (index.js gọi noteMainLine khi thấy tin của bot chính ở kênh chat) ----------
const MAX_LINE_LEN = 280;
let lastMain = { text: '', at: 0 };

function sanitizeLine(text) {
  let t = String(text || '').trim();
  t = t.replace(/^["“”'`]+|["“”'`]+$/g, '').replace(/<@[!&]?\d+>|<#\d+>/g, '').replace(/@(everyone|here)/gi, '').replace(/@/g, '');
  t = t.replace(/\s*\n+\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
  if (t.length > MAX_LINE_LEN) {
    const cut = t.slice(0, MAX_LINE_LEN);
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    t = end > 60 ? cut.slice(0, end + 1) : `${cut.replace(/\s+\S*$/, '')}…`;
  }
  return t.length >= 8 ? t : '';
}

function noteMainLine(text, at = Date.now()) {
  const clean = sanitizeLine(text);
  if (clean) lastMain = { text: clean, at };
}

// Câu bot chính nói SAU mốc `since` và chưa quá `maxAgeMs`; không có -> ''.
function latestMainLine({ since = 0, maxAgeMs = 20 * 60 * 1000, now = Date.now() } = {}) {
  return lastMain.text && lastMain.at >= since && now - lastMain.at <= maxAgeMs ? lastMain.text : '';
}

// Đợi tối đa `ms` cho tới khi có câu của bot chính (tin của bot chính có thể tới chậm hơn sự kiện voice vài trăm ms).
async function waitMainLine(opts = {}, ms = 1500) {
  const until = Date.now() + ms;
  let line = latestMainLine(opts);
  while (!line && Date.now() < until) {
    await new Promise((r) => setTimeout(r, 100));
    line = latestMainLine(opts);
  }
  return line;
}

// ---------- AI ----------
const AI_TIMEOUT_MS = 5000;
const TOTAL_TIMEOUT_MS = 10000;
const PERSONA_DESC = {
  loli: 'loli nghịch ngợm: hay nũng nịu, tinh nghịch, thích gọi đối phương là "chị lớn", dễ xù lông, có thể dùng "hihi", "hức", 1 emoji',
  daiTy: 'đại tỷ: điềm tĩnh, lạnh lùng, nói ngắn gọn có uy, xưng "ta", gọi đối phương là "ngươi", không dùng emoji',
  kieuNu: 'tiểu thư kiêu ngạo: xưng "bổn tiểu thư", hay "hứ/hừ", mạnh miệng nhưng dễ thương, thích vênh mặt',
};
const SLOT_SITUATION = {
  victory: 'Bot chính vừa rời phòng voice để khởi động lại, còn bạn (bot nhỏ) đang giữ phòng. Hãy hả hê nhận ngai vị trùm bot của bang.',
  concede: 'Bot chính đã khởi động xong, quay về phòng voice và đòi lại ngai vị. Bạn (bot nhỏ) chịu thua lần này, hẹn tái đấu hôm sau rồi rời phòng đi ngủ.',
  banter: 'Bot chính vừa khởi động lại sau khi cập nhật và đang bận đọc/nạp dữ liệu (Google Sheet), còn bạn (bot nhỏ) đang ngồi giữ phòng voice hộ. Hai bên vừa chờ vừa đấu khẩu, tám chuyện cho vui: đáp lại câu bot chính vừa nói, mỗi lượt đưa ra 1 ý MỚI (khoe ngồi ghế êm, chọc bot chính chậm, hứa giữ phòng, đòi ngai vị…), tuyệt đối không lặp lại ý/câu đã nói.',
};

function buildPrompts(slot, persona, opponentLine, examples, history) {
  const system =
    'Bạn đang đóng một màn "đấu ngai vị" cho vui giữa hai bot Discord của bang game "Nghịch Thủy Hàn": bot chính (gọi là "chị lớn") và bot nhỏ. ' +
    'Cả hai đều là con gái, đang giành ngôi "trùm bot của bang". Bạn là BOT NHỎ.\n' +
    `Hôm nay bạn đóng vai ${PERSONA_DESC[persona]}.\n` +
    'Luật: tiếng Việt, 1-2 câu, tối đa 220 ký tự, đúng giọng vai; nếu có lời của bot chính thì phản ứng TRỰC TIẾP lời đó (chọc lại, vặn lại ý nó), đừng nói lại y chang câu mẫu; ' +
    'không tag/@ ai, không nhắc tên thành viên thật, không nội dung 18+ hay chửi thề nặng. Chỉ trả đúng câu thoại, không giải thích, không đặt trong ngoặc kép.';
  let user = `Tình huống: ${SLOT_SITUATION[slot]}\n`;
  if (Array.isArray(history) && history.length) {
    user += `Đoạn hội thoại gần đây trong kênh (cũ -> mới):\n${history.map((h) => `- ${h.who === 'main' ? 'Bot chính' : 'Bạn (bot nhỏ)'}: ${sanitizeLine(h.text)}`).join('\n')}\n`;
  }
  if (opponentLine) user += `Câu bot chính vừa nói trong kênh: "${opponentLine}"\n`;
  if (examples && examples.length) user += `Ví dụ giọng của vai này (chỉ để bắt giọng, KHÔNG chép lại):\n${examples.map((e) => `- ${e}`).join('\n')}\n`;
  user += 'Hãy viết câu thoại của bạn:';
  return { system, user };
}

// Câu thoại cuối: AI nếu được, không thì câu có sẵn. Trả { text, viaAi }.
async function composeLine(slot, opts, env) {
  const fallback = pickLine(slot, opts);
  const gen = opts.generate || (ai.aiEnabled(env) ? (p) => ai.generate(p, { env, timeoutMs: opts.aiTimeoutMs || AI_TIMEOUT_MS }) : null);
  if (!gen || !SLOT_SITUATION[slot]) return { text: fallback, viaAi: false };
  try {
    let context = typeof opts.context === 'function' ? await opts.context() : opts.context;
    context = sanitizeLine(context);
    const persona = personaOf(opts.now, opts.offset);
    const prompts = buildPrompts(slot, persona, context, (LINES[slot] && LINES[slot][persona]) || [], opts.history);
    let timer;
    const raw = await Promise.race([
      Promise.resolve(gen(prompts)),
      new Promise((resolve) => { timer = setTimeout(() => resolve(null), opts.aiTimeoutMs || AI_TIMEOUT_MS); }),
    ]).finally(() => clearTimeout(timer));
    const clean = sanitizeLine(raw);
    if (clean) return { text: clean, viaAi: true };
    console.warn(`AI không trả được câu "${slot}" — dùng câu có sẵn.`);
  } catch (error) {
    console.warn(`AI lỗi ở câu "${slot}":`, error && error.message ? error.message : error);
  }
  return { text: fallback, viaAi: false };
}

// Gửi 1 câu thoại. Trả true nếu đã gửi. Không bao giờ ném lỗi, có trần thời gian.
// opts.context: câu của bot chính để đáp lại (chuỗi hoặc hàm async trả chuỗi).
async function say(client, slot, opts = {}) {
  let timer;
  try {
    const env = opts.env || process.env;
    if (/^(0|false|no|off)$/i.test(String(env.CHAT_ENABLED || '').trim())) return false;
    const channelId = String(env.CHAT_CHANNEL_ID || DEFAULT_CHANNEL).trim();
    if (!/^\d{5,}$/.test(channelId) || said.has(slot)) return false;
    if (!pickLine(slot, opts)) return false;
    said.add(slot);
    const useAi = Boolean(opts.generate) || ai.aiEnabled(env);
    const work = (async () => {
      const channel = await client.channels.fetch(channelId);
      if (!channel || typeof channel.send !== 'function') return false;
      const { text } = await composeLine(slot, opts, env);
      if (!text) return false;
      await channel.send({ content: text, allowedMentions: { parse: [] } });
      return true;
    })();
    const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve(false), opts.timeoutMs || (useAi ? TOTAL_TIMEOUT_MS : SEND_TIMEOUT_MS)); });
    return await Promise.race([work, timeout]);
  } catch (error) {
    console.warn(`Không chat được câu "${slot}":`, error && error.message ? error.message : error);
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// Gửi 1 câu tám chuyện (lúc bot chính đang bận nạp dữ liệu). KHÁC say(): lặp lại được, gửi IM LẶNG, không tag ai.
// opts.history: [{ who: 'main'|'mini', text }] vài câu gần nhất (cũ -> mới); opts.context: câu bot chính vừa nói; opts.avoid: các câu có sẵn vừa dùng.
// Trả câu đã gửi, hoặc '' nếu không gửi được. Không bao giờ ném lỗi, có trần thời gian.
const SILENT_FLAG = 1 << 12; // MessageFlags.SuppressNotifications
async function sayBanter(client, opts = {}) {
  let timer;
  try {
    const env = opts.env || process.env;
    if (/^(0|false|no|off)$/i.test(String(env.CHAT_ENABLED || '').trim())) return '';
    const channelId = String(env.CHAT_CHANNEL_ID || DEFAULT_CHANNEL).trim();
    if (!/^\d{5,}$/.test(channelId) || !pickLine('banter', opts)) return '';
    const useAi = Boolean(opts.generate) || ai.aiEnabled(env);
    let sentText = '';
    const work = (async () => {
      const channel = await client.channels.fetch(channelId);
      if (!channel || typeof channel.send !== 'function') return;
      const { text } = await composeLine('banter', opts, env);
      if (!text) return;
      await channel.send({ content: text, allowedMentions: { parse: [] }, flags: SILENT_FLAG });
      sentText = text;
    })();
    const timeout = new Promise((resolve) => { timer = setTimeout(resolve, opts.timeoutMs || (useAi ? TOTAL_TIMEOUT_MS : SEND_TIMEOUT_MS)); });
    await Promise.race([work, timeout]);
    return sentText;
  } catch (error) {
    console.warn('Không chat được câu tám chuyện:', error && error.message ? error.message : error);
    return '';
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function resetForTest() { said.clear(); lastMain = { text: '', at: 0 }; }

module.exports = {
  say, sayBanter, SILENT_FLAG, pickLine, personaOf, vnDayNumber, sanitizeLine, buildPrompts, composeLine,
  noteMainLine, latestMainLine, waitMainLine,
  PERSONAS, PERSONA_LABEL, LINES, resetForTest,
};
