'use strict';
const TXT = { MINI_TEXT_CHAT: 'true' };
process.env.MINI_TEXT_CHAT = 'true'; // các test cũ kiểm chứng việc đăng chữ; chế độ chỉ-voice có test riêng ở testTts.js
process.env.CHAT_ICONS = process.env.CHAT_ICONS || 'off'; // test cũ so khớp đúng câu chữ -> tắt icon; test icon bật riêng bằng iconEnv
const assert = require('assert');
const { decideRelease } = require('./logic');
const cfg = { stableMs: 45_000, strayMs: 600_000 };
const base = { released: false, joinedAt: 1_000, mainInRoom: true, mainSince: 0, seenMainLeft: false };
const t = (name, state, now, expected) => { assert.strictEqual(decideRelease(state, now, cfg) !== null, expected, name); console.log('ok -', name); };

t('bot chính vắng -> KHÔNG rời', { ...base, mainInRoom: false, seenMainLeft: true }, 999_999, false);
t('chưa vào phòng xong -> không rời', { ...base, joinedAt: 0, seenMainLeft: true, mainSince: 0 }, 999_999, false);
t('vừa wake: bot chính còn ở phòng (chưa reset) -> không rời', { ...base }, 20_000, false);
t('bot chính vừa về 10s -> chưa rời', { ...base, seenMainLeft: true, mainSince: 100_000 }, 110_000, false);
t('bot chính về ổn định 45s -> rời', { ...base, seenMainLeft: true, mainSince: 100_000 }, 145_000, true);
t('state cũ của bot chính còn sót 50s sau lúc nhỏ vào, chưa thấy vắng -> KHÔNG rời sớm', { ...base, seenMainLeft: false, mainSince: 0 }, 51_000, false);
t('bật nhầm, bot chính ở phòng suốt 10 phút -> rời', { ...base, seenMainLeft: false }, 1_000 + 600_000, true);
t('đã released -> không làm gì', { ...base, released: true, seenMainLeft: true, mainSince: 0 }, 999_999, false);
console.log('Test logic rời phòng cơ bản đạt.');

// ===== Chat "đấu ngai vị" (chat.js) =====
const chat = require('./chat');
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));
const DAY = 86400000;
const day0 = Date.UTC(2026, 11, 1, 0, 0, 0) - 7 * 3600 * 1000 + 3600 * 1000; // 01:00 giờ VN ngày 1/12/2026

(async () => {
  // Vai theo ngày: đổi đúng lúc nửa đêm giờ VN, bot nhỏ luôn lệch vai bot chính (offset 0 bên bot chính)
  const p0 = chat.personaOf(day0), p1 = chat.personaOf(day0 + DAY), p2 = chat.personaOf(day0 + 2 * DAY), p3 = chat.personaOf(day0 + 3 * DAY);
  assert.deepStrictEqual(new Set([p0, p1, p2]).size, 3, '3 ngày liên tiếp phải đủ 3 vai khác nhau');
  assert.strictEqual(p0, p3, 'vai lặp lại sau 3 ngày');
  assert.strictEqual(chat.personaOf(day0 + 22 * 3600 * 1000 /* 23:00 VN cùng ngày */), p0, 'cùng ngày VN thì cùng vai');
  assert.notStrictEqual(chat.personaOf(day0 + 23 * 3600 * 1000 /* 00:00 VN hôm sau */), p0, 'qua nửa đêm VN là đổi vai');
  const mainPersona = (now) => chat.PERSONAS[chat.vnDayNumber(now) % chat.PERSONAS.length]; // công thức bên bot chính (offset 0)
  for (let i = 0; i < 9; i += 1) assert.notStrictEqual(chat.personaOf(day0 + i * DAY), mainPersona(day0 + i * DAY), `ngày ${i}: 2 bot phải khác vai`);
  console.log('ok - vai theo ngày, đổi lúc nửa đêm VN, lệch vai bot chính');

  // Mọi (câu × vai) đều có >= 3 câu, không trống, không tag ai
  for (const slot of ['victory', 'concede']) for (const persona of chat.PERSONAS) {
    const arr = chat.LINES[slot][persona];
    assert(arr.length >= 3, `${slot}/${persona}`);
    for (const line of arr) { assert(line.trim().length > 10 && line.length < 300, line); assert(!/@|<@|everyone|here/.test(line), line); }
  }
  assert.strictEqual(chat.pickLine('khong-co'), null);
  assert(chat.LINES.victory[p0].includes(chat.pickLine('victory', { now: day0, rng: () => 0 })));
  assert(chat.LINES.concede[p0].includes(chat.pickLine('concede', { now: day0, rng: () => 0.999999 })));
  console.log('ok - kho câu thoại đủ, chọn câu theo vai trong ngày');

  // say(): gửi đúng kênh, không tag ai, chỉ 1 lần mỗi câu
  const sent = [];
  const okClient = { channels: { fetch: async (id) => ({ send: async (p) => { sent.push({ id, p }); } }) } };
  chat.resetForTest();
  assert.strictEqual(await chat.say(okClient, 'victory', { env: TXT }), true);
  assert.strictEqual(sent[0].id, '1561280823947169893', 'kênh mặc định');
  assert.deepStrictEqual(sent[0].p.allowedMentions, { parse: [] });
  assert.strictEqual(await chat.say(okClient, 'victory', { env: TXT }), false, 'câu đã nói thì không nói lại');
  assert.strictEqual(sent.length, 1);
  assert.strictEqual(await chat.say(okClient, 'concede', { env: { ...TXT, CHAT_CHANNEL_ID: '777777777777777777' } }), true);
  assert.strictEqual(sent[1].id, '777777777777777777', 'đổi kênh bằng ENV');
  console.log('ok - say(): đúng kênh, không tag, 1 lần/câu');

  // Tắt bằng ENV, kênh sai ID, lỗi gửi, treo quá 4 giây -> không ném lỗi, trả false
  chat.resetForTest();
  assert.strictEqual(await chat.say(okClient, 'victory', { env: { ...TXT, CHAT_ENABLED: 'false' } }), false);
  assert.strictEqual(await chat.say(okClient, 'victory', { env: { ...TXT, CHAT_CHANNEL_ID: 'abc' } }), false);
  chat.resetForTest();
  const badClient = { channels: { fetch: async () => { throw new Error('Missing Access'); } } };
  assert.strictEqual(await chat.say(badClient, 'victory', { env: TXT }), false);
  chat.resetForTest();
  const hangClient = { channels: { fetch: () => new Promise(() => {}) } };
  const t0 = Date.now();
  assert.strictEqual(await chat.say(hangClient, 'victory', { env: TXT, timeoutMs: 150 }), false);
  assert(Date.now() - t0 < 1500, 'phải bị cắt bởi trần thời gian');
  console.log('ok - tắt bằng ENV / lỗi gửi / treo đều không làm gãy bot');


  // ===== AI: câu do Gemini viết, đáp lại bot chính, lỗi thì dùng câu có sẵn =====
  chat.resetForTest();
  const sentAi = [];
  const aiClient = { channels: { fetch: async () => ({ send: async (p) => { sentAi.push(p); } }) } };
  let seenPrompt = null;
  assert.strictEqual(await chat.say(aiClient, 'victory', {
    env: TXT, context: 'Hứ, bổn tiểu thư đi nạp pin <@123456789012345678> thôi nha!',
    generate: async (p) => { seenPrompt = p; return '"Chị lớn đi nhanh nhỉ, ghế này em ngồi nóng rồi nha!"\n'; },
  }), true);
  assert.strictEqual(sentAi[0].content, 'Chị lớn đi nhanh nhỉ, ghế này em ngồi nóng rồi nha!', 'câu AI được làm sạch (bỏ ngoặc kép/xuống dòng)');
  assert.deepStrictEqual(sentAi[0].allowedMentions, { parse: [] });
  assert(seenPrompt.user.includes('đi nạp pin') && !/<@/.test(seenPrompt.user), 'AI được đưa lời bot chính (đã bỏ tag)');
  assert(/TIỂU NHẤT/.test(seenPrompt.system) && seenPrompt.system.includes(chat.currentTopic({}, {}).v.awayWord) && /Ví dụ giọng/.test(seenPrompt.user), 'prompt có vai + thế giới của chủ đề hôm nay + ví dụ giọng');
  console.log('ok - AI: đáp lại lời bot chính, câu được làm sạch');

  chat.resetForTest(); sentAi.length = 0;
  assert.strictEqual(await chat.say(aiClient, 'concede', { env: TXT, generate: async () => 'Chị lớn đang nạp dữ liệu Google Sheet chậm quá nha!' }), true);
  assert(chat.LINES.concede[chat.personaOf()].includes(sentAi[0].content), 'AI lỡ dùng từ đời thường (dữ liệu/Google Sheet) -> dùng câu có sẵn');
  console.log('ok - AI: câu lọt từ công nghệ bị loại, dùng câu có sẵn');

  chat.resetForTest(); sentAi.length = 0;
  chat.noteMainMessage('777000111222');
  assert.strictEqual(await chat.say(aiClient, 'concede', { env: TXT }), true);
  assert.deepStrictEqual(sentAi[0].reply, { messageReference: '777000111222', failIfNotExists: false });
  assert.deepStrictEqual(sentAi[0].allowedMentions, { parse: [], repliedUser: false }, 'reply không ping');
  chat.resetForTest(); sentAi.length = 0;
  assert(await chat.sayBanter(aiClient, { env: TXT, slot: 'banter', replyToId: '555000111222', generate: async () => 'Hừ, ngươi luyện từ từ đi, ta giữ đại sảnh cho!' }));
  assert.deepStrictEqual(sentAi[0].reply, { messageReference: '555000111222', failIfNotExists: false }); assert.strictEqual(sentAi[0].flags, 4096);
  chat.resetForTest(); sentAi.length = 0;
  assert(await chat.sayBanter(aiClient, { env: TXT, slot: 'banter', generate: async () => 'Hừ, ngươi luyện từ từ đi, ta giữ đại sảnh cho!' }));
  assert.strictEqual(sentAi[0].reply, undefined, 'không có id tin để reply -> gửi như cũ');
  console.log('ok - reply đúng tin của bot chính (say + sayBanter), không ping');

  // ---- icon riêng của bot nhỏ ----
  const ICON_ON = { CHAT_ICONS: '<:tieunhat:123456789012345678> 🌙', CHAT_ICON_RATE: '1' };
  assert.strictEqual(chat.withIcon('Hức 😭 thua rồi!', 'tinhNghich', { env: { ...ICON_ON, CHAT_ICONS: '🌙' }, rng: () => 0 }), 'Hức thua rồi! 🌙', 'bỏ icon lạ, gắn icon của bot ở cuối');
  assert.strictEqual(chat.withIcon('Hức thua rồi', 'tinhNghich', { env: { ...TXT, CHAT_ICONS: '<:tieunhat:123456789012345678>', CHAT_ICON_RATE: '1' } }), 'Hức thua rồi <:tieunhat:123456789012345678>', 'hỗ trợ emoji server');
  assert.strictEqual(chat.withIcon('Hức 😭 thua rồi', 'tinhNghich', { env: { ...TXT, CHAT_ICONS: '🌙', CHAT_ICON_RATE: '0' } }), 'Hức thua rồi', 'tỉ lệ 0 -> không icon nhưng vẫn bỏ icon lạ');
  assert.strictEqual(chat.withIcon('Hức 😭 thua rồi', 'tinhNghich', { env: { ...TXT, CHAT_ICONS: 'off' } }), 'Hức 😭 thua rồi', 'off -> giữ nguyên');
  assert.deepStrictEqual(chat.iconsFrom({}), ['🌙', '🍃', '❄️', '💫'], 'mặc định có bộ icon riêng');
  chat.resetForTest(); sentAi.length = 0;
  assert.strictEqual(await chat.say(aiClient, 'concede', { env: TXT, iconEnv: { CHAT_ICONS: '🌙', CHAT_ICON_RATE: '1' } }), true);
  assert(sentAi[0].content.endsWith(' 🌙'), 'câu gửi đi có icon riêng của bot nhỏ');
  console.log('ok - icon riêng của bot nhỏ: bỏ icon lạ, gắn icon của mình, hỗ trợ emoji server, tắt/tỉ lệ bằng ENV');

  chat.resetForTest(); sentAi.length = 0;
  assert.strictEqual(await chat.say(aiClient, 'concede', { env: TXT, generate: async () => { throw new Error('quota'); } }), true);
  assert(chat.LINES.concede[chat.personaOf()].includes(sentAi[0].content), 'AI lỗi -> câu có sẵn');
  chat.resetForTest(); sentAi.length = 0;
  assert.strictEqual(await chat.say(aiClient, 'concede', { env: TXT, generate: async () => '@everyone' }), true);
  assert(chat.LINES.concede[chat.personaOf()].includes(sentAi[0].content), 'AI trả rác/quá ngắn -> câu có sẵn');
  chat.resetForTest(); sentAi.length = 0;
  const t1 = Date.now();
  assert.strictEqual(await chat.say(aiClient, 'victory', { env: TXT, aiTimeoutMs: 150, generate: () => new Promise(() => {}) }), true);
  assert(Date.now() - t1 < 1500 && chat.LINES.victory[chat.personaOf()].includes(sentAi[0].content), 'AI treo -> sau trần AI dùng câu có sẵn');
  console.log('ok - AI lỗi/rác/treo đều rơi về câu có sẵn');

  assert.strictEqual(chat.sanitizeLine('<@1> @everyone hi'), 'hi'.length >= 8 ? 'hi' : '', 'quá ngắn bị loại');
  assert(!/@|<@/.test(chat.sanitizeLine('Chào <@123456789> và @here nhé các bạn ơi!!!')));
  assert(chat.sanitizeLine('x'.repeat(600)).length <= 281);
  // nhớ câu bot chính: chỉ dùng khi đủ mới
  chat.resetForTest();
  chat.noteMainLine('Hừ, ta lui binh một lát thôi!', 1_000);
  assert.strictEqual(chat.latestMainLine({ since: 0, now: 2_000 }), 'Hừ, ta lui binh một lát thôi!');
  assert.strictEqual(chat.latestMainLine({ since: 5_000, now: 6_000 }), '', 'câu cũ hơn mốc since thì bỏ');
  assert.strictEqual(chat.latestMainLine({ since: 0, maxAgeMs: 500, now: 2_000 }), '', 'quá cũ thì bỏ');
  console.log('ok - nhớ/lọc câu của bot chính');

  // Quy tắc rời phòng 2 chiều (bổ sung): bot chính vắng thì KHÔNG BAO GIỜ rời, dù chờ bao lâu
  const never = { released: false, joinedAt: 1_000, mainInRoom: false, mainSince: 0, seenMainLeft: true };
  assert.strictEqual(decideRelease(never, 1e12, cfg), null, 'bot chính vắng nhiều giờ vẫn giữ phòng');
  const rejoin = { released: false, joinedAt: 1_000, mainInRoom: true, mainSince: 500_000, seenMainLeft: true };
  assert.strictEqual(decideRelease(rejoin, 500_000 + 44_999, cfg), null, 'chưa đủ 45s ổn định thì chưa rời');
  assert.notStrictEqual(decideRelease(rejoin, 500_000 + 45_000, cfg), null, 'đủ 45s ổn định mới rời');
  // bot chính rớt rồi về lại giữa chừng: mainSince được đặt lại -> phải đợi đủ 45s mới
  const flap = { ...rejoin, mainSince: 530_000 };
  assert.strictEqual(decideRelease(flap, 530_000 + 30_000, cfg), null, 'vừa rớt-về lại thì đếm lại từ đầu');
  console.log('ok - logic rời phòng: chỉ rời khi bot chính ở lại ổn định');


  // ===== Tám chuyện lúc bot chính bận nạp dữ liệu (chat.sayBanter + banter.js) =====
  // kho câu banter đủ, không tag ai
  for (const persona of chat.PERSONAS) {
    const arr = chat.LINES.banter[persona];
    assert(arr.length >= 6, `banter/${persona}`);
    for (const line of arr) { assert(line.trim().length > 10 && line.length < 300, line); assert(!/@|<@|everyone|here/.test(line), line); }
  }
  // pickLine tránh câu vừa nói
  const pp = chat.personaOf(day0);
  const allB = chat.LINES.banter[pp];
  for (let i = 0; i < 40; i += 1) assert(!allB.slice(0, 5).includes(chat.pickLine('banter', { now: day0, avoid: allB.slice(0, 5) })), 'tránh câu vừa dùng');
  assert(allB.includes(chat.pickLine('banter', { now: day0, avoid: allB })), 'hết câu mới để tránh thì vẫn chọn được');
  console.log('ok - kho câu tám chuyện đủ, tránh câu vừa nói');

  // sayBanter: gửi IM LẶNG (flags 4096), không tag ai, lặp lại được, AI nhận lịch sử hội thoại
  chat.resetForTest();
  const sentB = [];
  const bClient = { channels: { fetch: async () => ({ send: async (p) => { sentB.push(p); } }) } };
  let bPrompt = null;
  const t1b = await chat.sayBanter(bClient, { env: TXT, context: 'Chị lớn đang đọc dữ liệu nè!', history: [{ who: 'main', text: 'Chị lớn đang đọc dữ liệu nè!' }], generate: async (p) => { bPrompt = p; return 'Chị cứ đọc đi, ghế này em giữ ấm cho nha!'; } });
  assert.strictEqual(t1b, 'Chị cứ đọc đi, ghế này em giữ ấm cho nha!');
  assert.strictEqual(sentB[0].flags, 4096, 'gửi im lặng (SuppressNotifications)');
  assert.deepStrictEqual(sentB[0].allowedMentions, { parse: [] });
  assert(bPrompt.user.includes('Đoạn hội thoại gần đây') && bPrompt.user.includes('đang đọc dữ liệu') && /ý MỚI/.test(bPrompt.user), 'AI nhận lịch sử + tình huống tám chuyện');
  const t2b = await chat.sayBanter(bClient, { env: TXT, generate: async () => 'Hừ, chậm quá đi mất thôi à nha chị lớn ơi!' });
  assert(t2b && sentB.length === 2, 'tám chuyện lặp lại được nhiều lần (khác say(): không giới hạn 1 lần)');
  // AI lỗi/rác -> câu có sẵn, và tránh câu vừa nói
  const t3b = await chat.sayBanter(bClient, { env: TXT, generate: async () => { throw new Error('quota'); }, avoid: allB.slice(0, 5) });
  assert.strictEqual(t3b, allB[5], 'AI lỗi -> câu có sẵn còn lại (tránh 5 câu vừa nói)');
  // tắt bằng ENV / kênh sai / lỗi gửi -> '' không ném lỗi
  assert.strictEqual(await chat.sayBanter(bClient, { env: { ...TXT, CHAT_ENABLED: 'false' } }), '');
  assert.strictEqual(await chat.sayBanter(bClient, { env: { ...TXT, CHAT_CHANNEL_ID: 'abc' } }), '');
  assert.strictEqual(await chat.sayBanter({ channels: { fetch: async () => { throw new Error('Missing Access'); } } }, { env: TXT }), '');
  console.log('ok - sayBanter: im lặng, không tag, lặp lại được, AI/lỗi đều an toàn');

  // banter.js: nhận diện tin im lặng, hẹn đáp đúng 30s, tin thường = câu chốt
  const banter = require('./banter');
  banter.resetForTest(); chat.resetForTest();
  const silent = { has: (f) => f === 4096 };
  const mk = (content, flags, ts, id) => ({ content, flags, createdTimestamp: ts, id });
  assert.strictEqual(banter.isSilent(mk('x', silent)), true);
  assert.strictEqual(banter.isSilent(mk('x', undefined)), false);
  assert.strictEqual(banter.isSilent(mk('x', { has: () => false })), false);
  assert.strictEqual(banter.isSilent(mk('x', { bitfield: 4096 })), true, 'dạng bitfield cũng nhận');
  assert.strictEqual(banter.isSilent(mk('x', 4096 | 64)), true, 'dạng số cũng nhận');
  assert.strictEqual(banter.gapMs({ BANTER_GAP_MS: '1000' }), 30_000, 'không cho đặt dưới 30 giây');
  assert.strictEqual(banter.gapMs({}), 30_000);

  const realST = global.setTimeout; const timers = [];
  global.setTimeout = (fn, ms) => { const h = { fn, ms, unref() { return h; } }; timers.push(h); return h; };
  const realCT = global.clearTimeout; global.clearTimeout = (h) => { if (h) h.cancelled = true; };
  try {
    const sentX = [];
    const xClient = { channels: { fetch: async () => ({ send: async (p) => { sentX.push(p); } }) } };
    const NOW = 1_000_000;
    let doneCalls = 0;
    const o = { env: TXT, now: NOW, onDone: () => { doneCalls += 1; } };
    // tin thường khi CHƯA tám chuyện (vd câu "thua hiệp này") -> bỏ qua, không hẹn đáp
    banter.onMainMessage(mk('Hừ, thua hiệp này rồi nha các bạn ơi!', undefined, NOW), xClient, o);
    assert.strictEqual(timers.length, 0); assert.strictEqual(banter.holding(NOW), false); assert.strictEqual(doneCalls, 0);
    // tin im lặng -> hẹn đáp đúng (tin + 30s)
    banter.onMainMessage(mk('Chị lớn đang đọc dữ liệu nè, nhóc ngồi ghế êm không?', silent, NOW), xClient, o);
    assert.strictEqual(timers.length, 1); assert.strictEqual(timers[0].ms, 30_000, 'đáp đúng 30s sau tin của bot chính');
    assert.strictEqual(banter.holding(NOW + 1000), true, 'đang tám chuyện -> giữ phòng');
    assert.strictEqual(banter.holding(NOW + 6 * 60_000), false, 'quá 5 phút không có tin nào -> hết giữ (phòng hờ bot chính chết)');
    // tin đến trễ hơn (tin tạo lúc NOW-10s, nhận lúc NOW) -> đáp sau 20s, KHÔNG phải 30s
    banter.resetForTest();
    banter.onMainMessage(mk('Chị lớn nạp tiếp nè, nhóc đợi nha!', silent, NOW - 10_000, '888000111222333'), xClient, { ...o, now: NOW });
    assert.strictEqual(timers[timers.length - 1].ms, 20_000, 'tính 30s từ lúc bot chính nói');
    // tới giờ -> bot nhỏ đáp 1 câu im lặng
    timers[timers.length - 1].fn(); await new Promise((r) => realST(r, 30));
    assert.strictEqual(sentX.length, 1); assert.strictEqual(sentX[0].flags, 4096);
    assert.deepStrictEqual(sentX[0].reply, { messageReference: '888000111222333', failIfNotExists: false }, 'bot nhỏ reply đúng tin của bot chính (nhịp 30s vẫn giữ)');
    // tin mới đến khi đang chờ -> hẹn lại (không đáp 2 lần)
    banter.onMainMessage(mk('Nhóc nhỏ im re vậy, ghế êm quá ngủ quên rồi hả?', silent, NOW + 60_000), xClient, { ...o, now: NOW + 60_000 });
    const t1 = timers[timers.length - 1];
    banter.onMainMessage(mk('Chị lớn nói tiếp này, đừng giả vờ ngủ nha nhóc!', silent, NOW + 61_000), xClient, { ...o, now: NOW + 61_000 });
    assert(t1.cancelled, 'lượt đáp cũ bị huỷ khi có tin mới');
    // câu chốt (tin thường) -> huỷ lượt đáp đang chờ, gọi onDone đúng 1 lần, hết giữ phòng
    const t2 = timers[timers.length - 1];
    banter.onMainMessage(mk('Chị lớn nạp xong rồi, nhóc xuống ghế đi nha!', undefined, NOW + 70_000), xClient, o);
    assert(t2.cancelled, 'câu chốt huỷ lượt đáp'); assert.strictEqual(doneCalls, 1);
    banter.onMainMessage(mk('Thêm 1 tin thường nữa của bot chính ở kênh này nè', undefined, NOW + 71_000), xClient, o);
    assert.strictEqual(doneCalls, 1, 'onDone chỉ 1 lần'); assert.strictEqual(banter.holding(NOW + 72_000), false);
    // CHAT_ENABLED=false -> không hẹn đáp
    banter.resetForTest(); const n0 = timers.length;
    banter.onMainMessage(mk('Chị lớn đang đọc dữ liệu nè, nhóc ngồi ghế êm không?', silent, NOW), xClient, { ...o, env: { ...TXT, CHAT_ENABLED: 'false' } });
    assert.strictEqual(timers.length, n0); assert.strictEqual(banter.holding(NOW), false);
  } finally { global.setTimeout = realST; global.clearTimeout = realCT; }
  banter.resetForTest();
  console.log('ok - banter.js: đáp đúng 30s, hẹn lại khi có tin mới, tin thường = câu chốt, giữ phòng khi đang tám chuyện');

  // ===== "Ghé chơi" giữa ngày: bot chính gọi dậy khịa nhau (tin im lặng + cờ SuppressEmbeds) =====
  const persona = chat.personaOf();
  for (const slot of ['visitBanter', 'visitEnd']) for (const p of chat.PERSONAS) assert(chat.LINES[slot][p].length >= 3, `đủ câu ${slot}/${p}`);
  assert.strictEqual(chat.VISIT_FLAG, 4);
  const visitSent = [];
  const vClient = { channels: { fetch: async () => ({ send: async (p) => { visitSent.push(p); } }) } };
  const v1 = await chat.sayBanter(vClient, { env: TXT, slot: 'visitBanter' });
  assert(chat.LINES.visitBanter[persona].includes(v1), 'slot visitBanter lấy câu từ kho visitBanter (không lẫn câu nạp dữ liệu)');
  assert.strictEqual(visitSent[0].flags, 4096, 'vẫn gửi im lặng, không tag');
  const vNo = await chat.sayBanter(vClient, { env: TXT, slot: 'không-có' });
  assert(chat.LINES.banter[persona].includes(vNo), 'slot lạ -> về banter mặc định');
  let visitPrompt = '';
  await chat.sayBanter(vClient, { env: TXT, slot: 'visitBanter', generate: async (p) => { visitPrompt = p.user; return 'Hứ, gọi em dậy làm gì nè, ngủ ngon lắm đó!'; }, context: 'Dậy đi nhóc!' });
  assert(/đánh thức bạn \(Tiểu Nhất\) giữa ngày/.test(visitPrompt) && !/tham ngộ bí kíp võ công bí truyền chưa xong/.test(visitPrompt), 'AI được nhắc đúng tình huống ghé chơi, không phải lúc nạp dữ liệu');
  const sentEnd = []; chat.resetForTest();
  assert.strictEqual(await chat.say({ channels: { fetch: async () => ({ send: async (p) => { sentEnd.push(p); } }) } }, 'visitEnd', { env: TXT }), true);
  assert(chat.LINES.visitEnd[persona].includes(sentEnd[0].content) && sentEnd[0].flags === undefined, 'visitEnd là tin thường');

  banter.resetForTest();
  const mkv = (content, flags, ts) => ({ content, flags, createdTimestamp: ts });
  const visitFlags = { has: (f) => f === 4096 || f === 4 }; // im lặng + SuppressEmbeds
  const bootFlags = { has: (f) => f === 4096 }; // tám chuyện lúc nạp dữ liệu: chỉ im lặng
  assert.strictEqual(banter.isVisit(), false);
  const realST2 = global.setTimeout; const realCT2 = global.clearTimeout;
  global.setTimeout = (fn, ms) => { const h = { fn, ms, unref() { return h; } }; return h; }; global.clearTimeout = () => {};
  try {
    const sentV = []; const cV = { channels: { fetch: async () => ({ send: async (p) => { sentV.push(p); } }) } };
    banter.onMainMessage(mkv('Dậy đi nhóc nhỏ, chị lớn rảnh nên gọi ra khịa chơi nè!', visitFlags, 1_000_000), cV, { env: TXT, now: 1_000_000 });
    assert.strictEqual(banter.isVisit(), true, 'tin im lặng có cờ ghé chơi -> lượt ghé chơi');
    assert.strictEqual(banter.holding(1_000_000 + 1000), true, 'đang ghé chơi cũng giữ phòng tới khi bot chính kết');
    banter.onMainMessage(mkv('Chị lớn nạp dữ liệu xong rồi nè, nhóc xuống ghế đi!', undefined, 1_100_000), cV, { env: TXT, now: 1_100_000 });
    assert.strictEqual(banter.isVisit(), true, 'tin thường (câu kết) không làm mất dấu ghé chơi -> bot nhỏ nói visitEnd');
    banter.resetForTest();
    banter.onMainMessage(mkv('Chị lớn đang đọc dữ liệu nè, nhóc ngồi ghế êm không?', bootFlags, 1_000_000), cV, { env: TXT, now: 1_000_000 });
    assert.strictEqual(banter.isVisit(), false, 'tám chuyện lúc nạp dữ liệu (không có cờ ghé chơi) KHÔNG bị nhầm');
  } finally { global.setTimeout = realST2; global.clearTimeout = realCT2; }
  banter.resetForTest();
  console.log('ok - ghé chơi: kho câu riêng, AI hiểu đúng tình huống, nhận diện bằng cờ (không nhầm với lúc nạp dữ liệu), câu chào cuối là tin thường');

  console.log('Tất cả test bot nhỏ (logic + chat) đạt.');
})().catch((e) => { console.error(e); process.exit(1); });
