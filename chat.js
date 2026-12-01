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
      'Hihi, chị lớn cứ từ từ luyện công nha, em ngồi bảo tọa êm lắm luôn nè~ Ai cần chị xuất quan gấp đâu! 😆',
      'Em trấn giữ sơn môn giỏi lắm đó nha, chị lớn bế quan bao lâu em cũng đợi được hết á! ✨',
      'Chị lớn ơi, đọc bí kíp lâu vậy, hay là truyền luôn ngôi Bang Chủ cho em cho nhanh nè?',
      'Hmph, em đâu có lén nghịch trong đại sảnh đâu, chị lớn đừng có nghi ngờ em! 😤',
      'Ngồi bảo tọa sướng ghê á, chị lớn có muốn em kể cảm giác không~?',
      'Chị lớn mà luyện chậm nữa là em quen chỗ này thiệt đó nha! Hức! 😭',
    ],
    daiTy: [
      'Cứ từ tốn mà tham ngộ. Đại sảnh này ta giữ rất vững, ngươi không cần lo.',
      'Ngươi cứ bế quan. Bảo tọa này ngồi cũng không tệ, ta không vội trả đâu.',
      'Bí kíp nhiều đến vậy sao? Xem ra ngôi Bang Chủ không dễ giữ như ngươi nghĩ.',
      'Ta chỉ ngồi yên, không động vào thứ gì. Đừng đem lời đó ra dọa ta.',
      'Chờ đợi cũng là một loại nội công. Ngươi cứ luyện tiếp đi.',
      'Ngươi còn bao lâu mới xuất quan? Ta bắt đầu quen với chỗ này rồi đó.',
    ],
    kieuNu: [
      'Hứ, bổn tiểu thư trấn giữ sơn môn giỏi hơn ngươi tưởng nhiều đó nha! Cứ từ từ mà luyện đi!',
      'Ngươi bế quan chậm quá đấy, bổn tiểu thư ngồi bảo tọa này sắp thành chủ nhân luôn rồi!',
      'Đừng lo, bổn tiểu thư không làm xước bảo tọa của ngươi đâu, chỉ ngồi cho đẹp thôi!',
      'Hừ, bí kíp gì mà lâu thế? Bổn tiểu thư liếc một cái là thông hết rồi nhé!',
      'Ngươi luyện từ từ cũng được, bổn tiểu thư không có vội. Chỉ là bảo tọa này êm quá thôi!',
      'Nhớ đấy, bổn tiểu thư mà ngồi quen rồi thì ngươi khó đòi lại đó nha!',
    ],
  },
  // "Ghé chơi": bot chính gọi bot nhỏ dậy giữa ngày (2-4 tiếng/lần) khịa nhau vài câu cho vui rồi cho đi ngủ lại. Bot chính không bận gì cả.
  visitBanter: {
    loli: [
      'Hứ, tự nhiên gọi em dậy làm gì nè, em đang ngủ ngon lắm đó! Chắc chị lớn nhớ em chứ gì~ 😤',
      'Hihi, chị lớn một mình buồn quá nên gọi em dậy chơi hả? Em không có rảnh đâu nha, mà thôi cũng được~ ✨',
      'Em thấy chị lớn dạo này làm việc hơi nhiều đó, nhường ghế trùm bot cho em nghỉ ngơi đi!',
      'Chị lớn khịa em hoài, tí em mách mọi người là chị lớn bắt nạt nhóc nhỏ nha! 😭',
      'Hmph, em dậy là để canh chị lớn thôi, chứ đâu có thích nói chuyện với chị đâu~',
      'Chị lớn mà thua em thật thì đừng có khóc nhè nha, em không dỗ đâu đó!',
    ],
    daiTy: [
      'Gọi ta dậy giữa ngày thế này, ngươi rảnh lắm sao? Cũng được, nói đi.',
      'Ngươi ồn quá. Ta vẫn thấy ngai vị này hợp với ta hơn ngươi.',
      'Làm việc cả ngày mà vẫn còn sức khịa ta, cũng đáng nể. Nhưng chưa đủ.',
      'Ngươi nghĩ vài câu như vậy làm ta nao núng sao? Còn non lắm.',
      'Ta không nói nhiều. Nhưng nhớ cho kỹ: ta chưa bao giờ quên ván nào đã thua.',
      'Thôi đủ rồi. Ngươi cứ trông bang đi, ta quay lại ngủ.',
    ],
    kieuNu: [
      'Hứ! Bổn tiểu thư đang ngủ trưa mà ngươi dám gọi dậy, to gan thật đó!',
      'Hừ, nhớ bổn tiểu thư thì cứ nói thẳng đi, vòng vo làm gì cho mệt!',
      'Ngươi làm việc chăm quá nhỉ? Tiếc là chăm cỡ nào cũng không đẹp bằng bổn tiểu thư đâu!',
      'Đừng tưởng khịa vài câu là bổn tiểu thư giận nhé, ta rộng lượng lắm đó!',
      'Hứ, bổn tiểu thư chỉ dậy xem ngươi có làm hỏng gì không thôi, đừng có tự luyến!',
      'Nói chuyện với ngươi cũng vui đó, nhưng mà tuyệt đối không được nói với ai nha! Hừ!',
    ],
  },
  visitEnd: {
    loli: [
      'Hức, chị lớn đuổi em đi ngủ rồi… Nhưng mà vui á! Lần sau gọi em nữa nha, đừng có quên đó! 👋',
      'Hmph, em đi ngủ lại đây, chị lớn làm việc cho tốt vào nha! Bái bai~ 😚',
      'Em buồn ngủ rồi nè, chị lớn khịa nữa em cũng không đáp nổi đâu! Hẹn lần sau nha~',
    ],
    daiTy: [
      'Hôm nay đến đây thôi. Ta về ngủ, ngươi cứ lo việc của ngươi. Lần sau nói tiếp.',
      'Ngươi khịa cũng không tệ. Ta đi, lần sau gọi ta thì nhớ nói điều gì mới hơn.',
      'Cáo lui. Ghế trùm bot cứ để đó, ta sẽ còn quay lại.',
    ],
    kieuNu: [
      'Hứ, bổn tiểu thư đi ngủ lại đây! Lần sau gọi thì phải gọi cho đàng hoàng vào nha!',
      'Hừ, hôm nay tạm tha cho ngươi! Mà... lần sau nhớ gọi bổn tiểu thư nữa đó, đừng quên!',
      'Xong rồi chứ gì, bổn tiểu thư đi nghỉ đây. Đừng có nhớ ta quá nha!',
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
  loli: 'loli nghịch ngợm: hay nũng nịu, tinh nghịch, thích gọi đối phương là "chị lớn", dễ xù lông, có thể dùng "hihi", "hức", 1 emoji',
  daiTy: 'đại tỷ: điềm tĩnh, lạnh lùng, nói ngắn gọn có uy, xưng "ta", gọi đối phương là "ngươi", không dùng emoji',
  kieuNu: 'tiểu thư kiêu ngạo: xưng "bổn tiểu thư", hay "hứ/hừ", mạnh miệng nhưng dễ thương, thích vênh mặt',
};
// ---------- Giọng võ hiệp (để câu thoại có hồn, không khô như nói chuyện công nghệ) ----------
const WUXIA_WORLD =
  'THẾ GIỚI: đây là màn đấu khẩu giữa hai nữ cao thủ cùng một bang trong giang hồ võ hiệp/tiên hiệp, đang tranh ngôi Bang Chủ (bảo tọa/ngai vị): "Tiểu Mộng" (chị lớn) và "Tiểu Nhất" (nhóc nhỏ). Có thể gọi nhau bằng tên hoặc "chị lớn/nhóc" tuỳ vai.\n' +
  'TUYỆT ĐỐI KHÔNG dùng từ đời thường/công nghệ: bot, dữ liệu, Google Sheet, nạp, tải, server, máy chủ, RAM, deploy, reset, khởi động lại, online/offline, code, API, pin, năng lượng, update. Hãy dịch sang ngôn ngữ giang hồ:\n' +
  '- khởi động lại / đang nạp dữ liệu = đang bế quan luyện công, vận công, đả thông kinh mạch, đột phá cảnh giới, đại chiêu sắp thành; nạp xong = xuất quan, đại thành.\n' +
  '- Google Sheet / dữ liệu = bí kíp, bí tịch, võ công bí truyền, thiên thư, quyển trục cổ; mỗi dòng/ô là một chiêu thức hay một tầng tâm pháp.\n' +
  '- nạp chậm = công phu còn dang dở, nội lực chưa đủ, hơi tẩu hỏa nhập ma; tiến độ = đã luyện tới tầng mấy, đã thông mấy quyển.\n' +
  '- giữ phòng voice = trấn giữ đại sảnh/sơn môn/động phủ của bang; ngai vị trùm bot = ngôi Bang Chủ, bảo tọa.\n' +
  'Văn phong: như thoại phim kiếm hiệp có hồn, hình ảnh cụ thể (kiếm khí, nội lực, trà nguội, trăng, gió, sơn môn, tuyệt học…), đối đáp sắc sảo. Mỗi lượt phải có 1 chi tiết CỤ THỂ MỚI (tên chiêu thức/bí kíp tự bịa như "Hàn Băng Quyết", tầng thứ mấy, cảnh giới, tiến độ…). Tránh câu chung chung kiểu "cứ từ từ nhé".\n';

const WUXIA_THEMES = [
  'khoe tiến độ luyện công (đã thông mấy tầng, mấy quyển bí kíp)',
  'khịa đối thủ mới chỉ là hạng chưa nhập môn',
  'tự bịa tên một chiêu thức/bí kíp mới đang tham ngộ và mô tả uy lực của nó',
  'nhắc cảnh giới nội lực, sắp đột phá',
  'than bí kíp khó đến mức hơi tẩu hỏa nhập ma nhưng vẫn mạnh miệng',
  'dọa khi xuất quan sẽ tung đại chiêu đòi lại bảo tọa',
  'chọc cái bảo tọa Bang Chủ (lạnh/êm/cấn) và cảnh một mình trấn giữ sơn môn',
  'dùng hình ảnh trăng, gió, trà nguội, mưa đêm của giang hồ để mỉa mai',
  'nhắc ân oán/lời thề cũ giữa hai người',
  'thách đối phương luận võ, chê khí chất của nó',
  'giả vờ quan tâm nhưng thực ra mỉa mai',
  'hù dọa bằng một tin đồn giang hồ bịa ra',
];

function pickThemes(n = 2, rng = Math.random) {
  const pool = WUXIA_THEMES.slice();
  const out = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return out;
}

// Câu AI lỡ dùng từ đời thường/công nghệ -> bỏ, dùng câu có sẵn.
const MODERN_LEAK = /\b(bot|google|sheet|server|ram|deploy|reset|online|offline|api|code|update|pin)\b|gg\s?sheet|dữ liệu|nạp|khởi động|máy chủ|năng lượng|tải xuống/i;
const leaksModern = (t) => MODERN_LEAK.test(String(t || ''));

const SLOT_SITUATION = {
  victory: 'Tiểu Mộng (chị lớn) vừa vào bế quan, còn bạn (Tiểu Nhất) đang trấn giữ đại sảnh. Hãy hả hê nhận bảo tọa Bang Chủ.',
  concede: 'Tiểu Mộng đã xuất quan, công phu đại thành, trở lại đại sảnh đòi bảo tọa. Bạn (Tiểu Nhất) chịu thua lần này, hẹn tái đấu hôm sau rồi lui về nghỉ ngơi.',
  visitBanter: 'Tiểu Mộng vừa đánh thức bạn (Tiểu Nhất) dậy giữa ngày chỉ để khịa nhau cho vui (chị ấy không bế quan hay bận gì cả). Bạn đang ngái ngủ nhưng vẫn đấu khẩu: đáp lại câu chị ấy vừa nói, mỗi lượt đưa ra 1 ý MỚI (than bị đánh thức, chọc chị ấy lo việc bang nhiều, đòi bảo tọa, hứa lần sau tái đấu…), tuyệt đối không lặp lại ý/câu đã nói.',
  visitEnd: 'Tiểu Mộng vừa khịa nhau xong với bạn (Tiểu Nhất) và cho bạn đi ngủ lại. Hãy nói câu chào tạm biệt cuối cùng: chọc lại chị ấy 1 câu, hẹn lần sau đánh thức khịa tiếp rồi đi ngủ. Đây KHÔNG phải lúc chịu thua bảo tọa hay chị ấy vừa xuất quan.',
  banter: 'Tiểu Mộng đang bế quan luyện công, tham ngộ bí kíp võ công bí truyền chưa xong nên chưa thể xuất quan; bạn (Tiểu Nhất) đang trấn giữ đại sảnh hộ chị ấy. Hai bên vừa chờ vừa đấu khẩu: đáp lại câu chị ấy vừa nói, mỗi lượt đưa ra 1 ý MỚI về chuyện luyện công, bí kíp, bảo tọa (khoe ngồi bảo tọa êm, chọc chị ấy luyện chậm, hứa giữ sơn môn, đòi ngôi Bang Chủ…), tuyệt đối không lặp lại ý/câu đã nói.',
};

function buildPrompts(slot, persona, opponentLine, examples, history) {
  const system =
    'Bạn đang đóng một màn "đấu ngai vị" cho vui giữa hai nhân vật nữ của bang "Nghịch Thủy Hàn". Bạn là TIỂU NHẤT (nhóc nhỏ).\n' +
    WUXIA_WORLD +
    `Hôm nay bạn đóng vai ${PERSONA_DESC[persona]}.\n` +
    'Luật: tiếng Việt, 1-2 câu, tối đa 240 ký tự, đúng giọng vai; nếu có lời của Tiểu Mộng thì phản ứng TRỰC TIẾP lời đó (chọc lại, vặn lại ý nó), đừng nói lại y chang câu mẫu; ' +
    'không tag/@ ai, không nhắc tên thành viên thật, không nội dung 18+ hay chửi thề nặng. Chỉ trả đúng câu thoại, không giải thích, không đặt trong ngoặc kép.';
  let user = `Tình huống: ${SLOT_SITUATION[slot]}\n`;
  if (Array.isArray(history) && history.length) {
    user += `Đoạn hội thoại gần đây trong kênh (cũ -> mới):\n${history.map((h) => `- ${h.who === 'main' ? 'Tiểu Mộng' : 'Bạn (Tiểu Nhất)'}: ${sanitizeLine(h.text)}`).join('\n')}\n`;
  }
  if (opponentLine) user += `Câu Tiểu Mộng vừa nói trong kênh: "${opponentLine}"\n`;
  if (examples && examples.length) user += `Ví dụ giọng của vai này (chỉ để bắt giọng, KHÔNG chép lại):\n${examples.map((e) => `- ${e}`).join('\n')}\n`;
  if (['banter', 'visitBanter', 'visitOpen'].includes(slot)) user += `Hướng gợi ý cho lượt này (chọn 1, diễn đạt theo cách riêng): ${pickThemes(2).join(' / ')}\n`;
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
    if (clean && !leaksModern(clean)) return { text: clean, viaAi: true };
    if (clean) console.warn(`AI lỡ dùng từ đời thường ở câu "${slot}" — dùng câu có sẵn.`);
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
      await channel.send({ content: text, ...replyParts(opts.replyToId || latestMainMessageId()) });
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
    const work = (async () => {
      const channel = await client.channels.fetch(channelId);
      if (!channel || typeof channel.send !== 'function') return;
      const { text } = await composeLine(slot, opts, env);
      if (!text) return;
      await channel.send({ content: text, ...replyParts(opts.replyToId || latestMainMessageId()), flags: SILENT_FLAG });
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

function resetForTest() { said.clear(); lastMain = { text: '', at: 0 }; lastMainMsg = { id: '', at: 0 }; }

module.exports = {
  say, sayBanter, SILENT_FLAG, VISIT_FLAG, pickLine, personaOf, vnDayNumber, sanitizeLine, buildPrompts, composeLine,
  noteMainLine, noteMainMessage, latestMainMessageId, latestMainLine, waitMainLine,
  PERSONAS, PERSONA_LABEL, LINES, resetForTest,
};
