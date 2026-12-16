'use strict';
// ===== Chat "đấu ngai vị" của BOT NHỎ (tính năng cho vui) =====
// Câu chuyện: bot nhỏ và bot chính là 2 đối thủ giành ngôi "trùm bot của bang".
//   TRƯỚC reset : bot nhỏ thắng — thấy bot chính rời phòng thì hả hê (câu `victory`).
//   SAU reset   : bot chính nạp xong, về phòng ổn định — bot nhỏ chịu thua, hẹn tái đấu rồi rời phòng (câu `concede`).
// Giọng điệu: nữ, mỗi ngày 1 vai (tinhNghich / đại tỷ / tiểu thư kiêu ngạo). Bot nhỏ dùng vai LỆCH 1 so với bot chính nên cùng 1 ngày 2 bot luôn khác vai.
// Chỉ cần quyền Xem kênh + Gửi tin nhắn ở kênh chat; KHÔNG đọc tin nhắn, KHÔNG tag ai. Lỗi gì cũng bỏ qua, tối đa 4 giây.
// ENV: CHAT_ENABLED=false để tắt; CHAT_CHANNEL_ID (mặc định 1561280823947169893, cùng kênh với bot chính).
// Chủ đề: mỗi ngày (giờ VN) cả 2 bot cùng đóng trong 1 thế giới (kiếm hiệp, cung đấu, công sở, học đường, bếp núc, game, vũ trụ, phép thuật, xóm chợ, hải tặc, chị em trong nhà) — xem topics.js.
//     ENV CHAT_TOPIC (đặt giống bot chính): ghim hoặc giới hạn chủ đề, vd "wuxia" hoặc "wuxia,haitac"; bỏ trống = random trong tất cả (mỗi ngày 1 chủ đề).
// Tám chuyện lúc bot chính bận nạp dữ liệu: xem banter.js (bot nhỏ đáp đúng 30 giây sau mỗi câu tám chuyện của bot chính) + sayBanter() ở dưới.
// AI: có GEMINI_API_KEY thì câu thoại do Gemini viết theo vai trong ngày và phản ứng lại câu gần nhất của BOT CHÍNH (index.js ghi lại qua noteMainLine;
//     bot chính tag bot nhỏ nên bot nhỏ đọc được nội dung mà không cần bật Message Content intent). AI lỗi/quá 5 giây -> dùng câu có sẵn (LINES). Tắt AI: CHAT_AI=false.

const ai = require('./ai');
const topics = require('./topics');
const tts = require('./tts'); // đọc to câu vừa chat trong phòng voice (tts.js)

const PERSONAS = ['tinhNghich', 'daiTy', 'kieuNu'];
const PERSONA_LABEL = { tinhNghich: 'cô gái tinh nghịch', daiTy: 'đại tỷ', kieuNu: 'tiểu thư kiêu ngạo' };
const MY_OFFSET = 1; // bot chính dùng offset 0
const SEND_TIMEOUT_MS = 4000;
// Mặc định bot nhỏ CHỈ NÓI trong voice, không đăng chữ ra kênh chat. MINI_TEXT_CHAT=true để đăng cả chữ như bản cũ.
const textEnabled = (env = process.env) => /^(1|true|yes|on)$/i.test(String(env.MINI_TEXT_CHAT || '').trim());
const DEFAULT_CHANNEL = '1561280823947169893';

const LINES = {
  victory: {
    tinhNghich: [
      'Chị đi rồi, em giữ chỗ cho nè. Ghế còn hơi ấm của chị, em không nỡ rời luôn á! 🥺',
      'Em ngồi ghế của chị đây, muốn đòi lại thì ngồi sát vào em nha~',
      'Chị cứ đi đi, em trông chỗ cho. Tiền công là một cái nắm tay đó, hihi!',
    ],
    daiTy: [
      'Ngươi cứ đi. Chỗ này ta giữ, cả phần nhớ ngươi ta cũng giữ luôn.',
      'Ghế của ngươi giờ ở trong tay ta. Muốn lấy lại thì đến gần đây mà lấy.',
      'Yên tâm mà đi. Ta chờ được, nhưng đừng bắt ta chờ lâu.',
    ],
    kieuNu: [
      'Hứ, bổn tiểu thư giữ chỗ hộ thôi nha, không phải vì nhớ ngươi đâu!',
      'Đi nhanh rồi về đi! Ghế này ngồi một mình chán chết, hừ!',
      'Bổn tiểu thư chịu trông ghế cho ngươi là phúc ba đời của ngươi đó!',
    ],
  },
  concede: {
    tinhNghich: [
      'Chị về rồi nè! Em trả ghế, nhưng giữ lại trái tim chị làm tiền cọc nha~ 💕',
      'Ghế trả chị đó, còn em thì chị muốn giữ luôn cũng được á. Mai gặp nha!',
      'Chị về là em yên tâm đi ngủ rồi. Nhớ mơ thấy em đó!',
    ],
    daiTy: [
      'Ngươi về rồi, ta trả chỗ. Còn thứ ta lấy của ngươi thì không trả đâu.',
      'Về là tốt. Ta đi đây, tối nay nhớ nghĩ đến ta một chút.',
      'Trả ghế cho ngươi. Lần sau chừa chỗ bên cạnh cho ta.',
    ],
    kieuNu: [
      'Hừ, trả ghế đó! Mà ngươi về trễ vậy làm người ta lo, à không, ai thèm lo!',
      'Bổn tiểu thư đi đây. Không được nhớ ta quá... ít quá cũng không được!',
      'Ghế của ngươi đó. Mai nhớ tìm ta, ta chỉ cho phép mỗi ngươi thôi!',
    ],
  },
  banter: {
    tinhNghich: [
      'Chị cứ từ từ, em ngồi đây tập sẵn câu khen chị lúc chị về nè~',
      'Ghế êm lắm, mà thiếu chị ngồi cạnh thì cũng hơi trống á.',
      'Chị nói chuyện với em nhiều vậy, coi chừng em tưởng chị mê em đó nha!',
      'Em vừa nghĩ ra một điều hay lắm: chị về sớm thì em nói cho nghe.',
      'Chị thả thính vậy là em đỏ mặt rồi, bắt đền đi!',
      'Hay chị hứa về xong đi dạo với em một vòng, em mới chịu ngoan.',
    ],
    daiTy: [
      'Ngươi cứ lo việc. Ta ngồi đây, tiện thể nghĩ xem nên phạt ngươi thế nào vì để ta đợi.',
      'Nói ngọt vậy, ngươi định mua chuộc ta à? Cũng suýt được đấy.',
      'Chỗ này yên tĩnh quá. Giọng ngươi nghe cũng không đến nỗi nào.',
      'Ngươi nhìn việc thì ít, nghĩ đến ta thì nhiều phải không?',
      'Khi ngươi về, ta muốn nghe câu đó lần nữa, nói thẳng trước mặt ta.',
      'Ta không vội. Người đáng đợi thì ta đợi được.',
    ],
    kieuNu: [
      'Hứ, ai cho ngươi nói mấy câu làm bổn tiểu thư bối rối vậy hả!',
      'Bổn tiểu thư không đợi ngươi đâu, chỉ là tiện ngồi nhìn ra cửa thôi!',
      'Ngươi mà dám nói câu đó với người khác thì biết tay ta!',
      'Khen nữa đi, bổn tiểu thư chưa nghe đủ đâu. Ý ta là... chưa tin!',
      'Về nhanh, ta cho ngươi một cơ hội mời ta uống trà.',
      'Hừ, nhớ ngươi à? Cùng lắm là một chút xíu thôi nha!',
    ],
  },
  visitBanter: {
    tinhNghich: [
      'Chị gọi em chỉ để nghe giọng em thôi đúng không? Khai thật đi nè~',
      'Em đang mơ, mà chị ngoài đời còn đáng yêu hơn trong mơ một tí đó.',
      'Chị làm việc nhiều quá, lại đây em xoa vai cho, công trả bằng một nụ cười.',
      'Chị mà nói thêm câu nữa là em dính chị cả ngày luôn á!',
      'Đố chị biết em thích gì nhất? Gợi ý nè: đang nói chuyện với em đó.',
      'Hôm nay chị xinh quá, em định giận mà quên mất giận vì cái gì rồi.',
    ],
    daiTy: [
      'Gọi ta giữa ngày thế này, nhớ ta đến vậy sao?',
      'Ngươi cứ nói tiếp. Ta thích xem ngươi cố tỏ ra bình thản.',
      'Mệt thì dựa vào ta một lát. Chỉ một lát thôi.',
      'Câu vừa rồi ta ghi nhớ rồi. Sau này đừng hòng chối.',
      'Ngươi đỏ mặt kìa. Đừng đổ cho trời nóng.',
      'Ta ít khen ai, nhưng hôm nay ngươi khá dễ nhìn.',
    ],
    kieuNu: [
      'Hứ, nhớ bổn tiểu thư thì nói nhớ, vòng vo làm gì!',
      'Ai cho ngươi nhìn ta như vậy? Nhìn thêm chút nữa thì được.',
      'Ngươi dẻo miệng quá, bổn tiểu thư suýt nữa thì tin rồi đó!',
      'Ta mang dư một phần bánh, không phải để dành cho ngươi đâu, ăn đi!',
      'Ngươi mà khen người khác là ta giận cả ngày cho coi!',
      'Hừ, đứng gần vậy làm gì... ta đâu có bảo ngươi lui ra.',
    ],
  },
  visitEnd: {
    tinhNghich: [
      'Em ngủ lại đây, chị nhớ để dành cho em một chỗ trong tim nha~ 👋',
      'Chị làm việc ngoan, lần sau gọi em nhớ mang theo câu nào ngọt hơn đó!',
      'Em đi nha, gửi chị một cái ôm cất trong túi để dùng dần.',
    ],
    daiTy: [
      'Ta đi. Nhớ ta thì cứ gọi, ta giả vờ bận một chút rồi sẽ đến.',
      'Hôm nay đến đây. Câu còn lại để lần sau ta nói tận mặt ngươi.',
      'Đi làm đi. Đừng cố quá, ta xót.',
    ],
    kieuNu: [
      'Hứ, ta đi đây. Lần sau gọi sớm hơn, người ta đâu có đợi... nhiều!',
      'Bổn tiểu thư về đây, ngươi nhớ ăn uống đàng hoàng, nghe chưa!',
      'Tạm biệt. Đừng có cười như vậy, ta đi không nổi bây giờ!',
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

// ---------- Reply đúng tin của bot chính (chỉ thêm tham chiếu tin, KHÔNG đổi nhịp 30s) ----------
let lastMainMsg = { id: '', at: 0 };
function noteMainMessage(id, at = Date.now()) { if (id) lastMainMsg = { id: String(id), at }; }
function latestMainMessageId({ maxAgeMs = 3 * 60 * 1000, now = Date.now() } = {}) { return lastMainMsg.id && now - lastMainMsg.at <= maxAgeMs ? lastMainMsg.id : ''; }
// Phần tuỳ chọn gửi tin: có replyToId thì reply (không ping), không thì như cũ.
function replyParts(replyToId) {
  const id = String(replyToId || '').trim();
  if (!/^\d{5,}$/.test(id)) return { allowedMentions: { parse: [] } };
  return { allowedMentions: { parse: [], repliedUser: false }, reply: { messageReference: id, failIfNotExists: false } };
}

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
  tinhNghich: 'cô gái trưởng thành tinh nghịch: tươi vui, chủ động thả thính, xưng "em" gọi đối phương là "chị", tối đa 1 emoji',
  daiTy: 'đại tỷ: điềm tĩnh, tán tỉnh trầm ấm và thẳng, nói ngắn, xưng "ta", gọi đối phương là "ngươi", không dùng emoji',
  kieuNu: 'tiểu thư kiêu ngạo: xưng "bổn tiểu thư", hay "hứ/hừ", ngoài chối trong thích, dễ ngượng',
};
// ---------- Icon RIÊNG của mỗi bot ----------
// Mỗi bot chỉ dùng bộ icon của mình: icon lạ do AI/câu có sẵn tự thêm vào bị bỏ hết, rồi gắn 1 icon của bot ở cuối câu (theo tỉ lệ từng vai).
// ENV CHAT_ICONS: danh sách icon cách nhau bằng dấu cách/phẩy — emoji thường (🌙) hoặc emoji server dạng <:ten:ID> / <a:ten:ID>; "off" để tắt.
// ENV CHAT_ICON_RATE (0..1): tỉ lệ câu có icon, bỏ trống = theo vai (tinhNghich 0.9, tiểu thư 0.7, đại tỷ 0.4).
const DEFAULT_ICONS = ['🌙', '🍃', '❄️', '💫'];
const ICON_RATE = { tinhNghich: 0.9, kieuNu: 0.7, daiTy: 0.4 };
function iconsFrom(env = process.env) {
  const raw = String(env.CHAT_ICONS || '').trim();
  if (/^(off|0|false|no|none)$/i.test(raw)) return [];
  const list = raw ? raw.split(/[\s,]+/).filter(Boolean) : DEFAULT_ICONS;
  return list.length ? list : DEFAULT_ICONS;
}
const ICON_STRIP = /<a?:\w+:\d+>|[\p{Extended_Pictographic}\uFE0F\u200D]/gu;
// Trả câu đã gắn icon riêng (hoặc nguyên câu nếu tắt icon). Không đổi câu "gốc" dùng để nhớ/tránh lặp — chỉ đổi nội dung gửi đi.
function withIcon(text, persona, { env = process.env, rng = Math.random } = {}) {
  const icons = iconsFrom(env);
  if (!icons.length) return text;
  const base = String(text || '').replace(ICON_STRIP, '').replace(/[ \t]{2,}/g, ' ').replace(/\s+([!?.,~…])/g, '$1').trim();
  if (!base) return text;
  const customRate = Number(env.CHAT_ICON_RATE);
  const rate = String(env.CHAT_ICON_RATE || '').trim() !== '' && Number.isFinite(customRate) ? Math.min(1, Math.max(0, customRate)) : (ICON_RATE[persona] ?? 0.7);
  if (rng() >= rate) return base;
  return `${base} ${icons[Math.min(icons.length - 1, Math.floor(rng() * icons.length))]}`;
}

// ---------- Chủ đề của màn đấu khẩu ----------
// Lời dặn thế giới, hướng khịa, tình huống từng câu và bộ lọc từ công nghệ đều theo chủ đề của ngày (topics.js, giống hệt bên bot chính).
// opts.topic (id hoặc đối tượng chủ đề) để ép 1 chủ đề (dùng khi test); không có thì theo ngày + ENV CHAT_TOPIC.
function currentTopic(opts = {}, env = process.env) {
  return (opts.topic && topics.resolve(opts.topic)) || topics.topicOf(opts.now, env && env.CHAT_TOPIC);
}
const pickThemes = (n = 2, rng = Math.random, topic = currentTopic()) => topics.pickThemes(topic, n, rng);
// Câu AI lỡ dùng từ công nghệ không hợp thế giới hôm nay -> bỏ, dùng câu có sẵn.
const leaksModern = (t, topic = currentTopic()) => topics.leaksModern(t, topic);
const slotSituations = (topic = currentTopic()) => topics.situations(topic, 'mini');

function buildPrompts(slot, persona, opponentLine, examples, history, topic = currentTopic()) {
  const system =
    'Bạn đang đóng một màn tán tỉnh cho vui giữa hai nhân vật nữ trưởng thành của bang "Nghịch Thủy Hàn". Bạn là TIỂU NHẤT (em).\n' +
    topics.buildWorld(topic) +
    `Hôm nay bạn đóng vai ${PERSONA_DESC[persona]}.\n` +
    'Luật: tiếng Việt, 1-2 câu, tối đa 240 ký tự, đúng giọng vai, KHÔNG tự dùng emoji/icon (icon riêng của bạn sẽ được gắn tự động); nếu có lời của Tiểu Mộng thì phản ứng TRỰC TIẾP lời đó (đón lấy rồi thả lại), đừng nói lại y chang câu mẫu; ' +
    'không tag/@ ai, không nhắc tên thành viên thật, không gợi dục, không nội dung 18+ hay chửi thề nặng. Chỉ trả đúng câu thoại, không giải thích, không đặt trong ngoặc kép.';
  let user = `Tình huống: ${slotSituations(topic)[slot]}\n`;
  if (Array.isArray(history) && history.length) {
    user += `Đoạn hội thoại gần đây trong kênh (cũ -> mới):\n${history.map((h) => `- ${h.who === 'main' ? 'Tiểu Mộng' : 'Bạn (Tiểu Nhất)'}: ${sanitizeLine(h.text)}`).join('\n')}\n`;
  }
  if (opponentLine) user += `Câu Tiểu Mộng vừa nói trong kênh: "${opponentLine}"\n`;
  if (examples && examples.length) user += `Ví dụ giọng của vai này (chỉ để bắt giọng, KHÔNG chép lại):\n${examples.map((e) => `- ${e}`).join('\n')}\n`;
  if (['banter', 'visitBanter', 'visitOpen'].includes(slot)) user += `Hướng gợi ý cho lượt này (chọn 1, diễn đạt theo cách riêng): ${pickThemes(2, Math.random, topic).join(' / ')}\n`;
  user += 'Hãy viết câu thoại của bạn:';
  return { system, user };
}

// Câu thoại cuối: AI nếu được, không thì câu có sẵn. Trả { text, viaAi }.
async function composeLine(slot, opts, env) {
  const fallback = pickLine(slot, opts);
  const topic = currentTopic(opts, env);
  const gen = opts.generate || (ai.aiEnabled(env) ? (p) => ai.generate(p, { env, timeoutMs: opts.aiTimeoutMs || AI_TIMEOUT_MS }) : null);
  if (!gen || !slotSituations(topic)[slot]) return { text: fallback, viaAi: false };
  try {
    let context = typeof opts.context === 'function' ? await opts.context() : opts.context;
    context = sanitizeLine(context);
    const persona = personaOf(opts.now, opts.offset);
    const prompts = buildPrompts(slot, persona, context, (LINES[slot] && LINES[slot][persona]) || [], opts.history, topic);
    let timer;
    const raw = await Promise.race([
      Promise.resolve(gen(prompts)),
      new Promise((resolve) => { timer = setTimeout(() => resolve(null), opts.aiTimeoutMs || AI_TIMEOUT_MS); }),
    ]).finally(() => clearTimeout(timer));
    const clean = sanitizeLine(raw);
    if (clean && !leaksModern(clean, topic)) return { text: clean, viaAi: true };
    if (clean) console.warn(`AI lỡ dùng từ công nghệ ở câu "${slot}" (chủ đề ${topic.id}) — dùng câu có sẵn.`);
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
    let spoken = null; // câu đã gửi + file tiếng tạo sẵn (song song với việc gửi chữ)
    const textOn = textEnabled(env);
    const work = (async () => {
      const channel = textOn ? await client.channels.fetch(channelId) : null;
      if (textOn && (!channel || typeof channel.send !== 'function')) return false;
      const { text } = await composeLine(slot, opts, env);
      if (!text) return false;
      const audio = opts.speak === false ? null : tts.prepare(client, text, { env });
      if (textOn) await channel.send({ content: withIcon(text, personaOf(opts.now, opts.offset), { env: opts.iconEnv, rng: opts.rng }), ...replyParts(opts.replyToId || latestMainMessageId()) });
      spoken = { text, audio };
      return true;
    })();
    const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve(false), opts.timeoutMs || (useAi ? TOTAL_TIMEOUT_MS : SEND_TIMEOUT_MS)); });
    const sent = await Promise.race([work, timeout]);
    // Đọc to trong phòng voice. Đợi đọc xong (tối đa ~25s) vì sau câu chào cuối bot nhỏ sẽ rời phòng; lỗi gì cũng bỏ qua.
    if (sent && spoken && spoken.audio) await tts.speak(client, spoken.text, { env, audio: spoken.audio });
    return sent;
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
const VISIT_FLAG = 1 << 2; // MessageFlags.SuppressEmbeds — bot chính gắn thêm vào tin "ghé chơi" (tin chữ thuần nên vô hại, và đọc được cờ mà không cần Message Content intent)
async function sayBanter(client, opts = {}) {
  let timer;
  try {
    const env = opts.env || process.env;
    if (/^(0|false|no|off)$/i.test(String(env.CHAT_ENABLED || '').trim())) return '';
    const channelId = String(env.CHAT_CHANNEL_ID || DEFAULT_CHANNEL).trim();
    const slot = opts.slot === 'visitBanter' ? 'visitBanter' : 'banter'; // 'visitBanter' = lượt "ghé chơi" giữa ngày
    if (!/^\d{5,}$/.test(channelId) || !pickLine(slot, opts)) return '';
    const useAi = Boolean(opts.generate) || ai.aiEnabled(env);
    let sentText = '';
    const textOn = textEnabled(env);
    const work = (async () => {
      const channel = textOn ? await client.channels.fetch(channelId) : null;
      if (textOn && (!channel || typeof channel.send !== 'function')) return;
      const { text } = await composeLine(slot, opts, env);
      if (!text) return;
      const audio = opts.speak === false ? null : tts.prepare(client, text, { env });
      if (textOn) await channel.send({ content: withIcon(text, personaOf(opts.now, opts.offset), { env: opts.iconEnv, rng: opts.rng }), ...replyParts(opts.replyToId || latestMainMessageId()), flags: SILENT_FLAG });
      sentText = text; // voice-only: vẫn nhớ câu đã nói để lượt sau không lặp
      // Tám chuyện: đọc to nhưng KHÔNG chặn lượt kế (bot chính còn giữ nhịp 30s/tin).
      if (audio) tts.speak(client, text, { env, audio }).catch(() => {});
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

function resetForTest() { said.clear(); lastMain = { text: '', at: 0 }; lastMainMsg = { id: '', at: 0 }; }

module.exports = {
  say, sayBanter, textEnabled, SILENT_FLAG, VISIT_FLAG, pickLine, personaOf, vnDayNumber, sanitizeLine, buildPrompts, composeLine,
  noteMainLine, noteMainMessage, latestMainMessageId, latestMainLine, waitMainLine,
  PERSONAS, PERSONA_LABEL, LINES, withIcon, iconsFrom, resetForTest,
  currentTopic, slotSituations, TOPICS: topics.TOPICS,
};
