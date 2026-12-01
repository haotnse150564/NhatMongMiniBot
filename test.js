'use strict';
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
  assert.strictEqual(await chat.say(okClient, 'victory', { env: {} }), true);
  assert.strictEqual(sent[0].id, '1561280823947169893', 'kênh mặc định');
  assert.deepStrictEqual(sent[0].p.allowedMentions, { parse: [] });
  assert.strictEqual(await chat.say(okClient, 'victory', { env: {} }), false, 'câu đã nói thì không nói lại');
  assert.strictEqual(sent.length, 1);
  assert.strictEqual(await chat.say(okClient, 'concede', { env: { CHAT_CHANNEL_ID: '777777777777777777' } }), true);
  assert.strictEqual(sent[1].id, '777777777777777777', 'đổi kênh bằng ENV');
  console.log('ok - say(): đúng kênh, không tag, 1 lần/câu');

  // Tắt bằng ENV, kênh sai ID, lỗi gửi, treo quá 4 giây -> không ném lỗi, trả false
  chat.resetForTest();
  assert.strictEqual(await chat.say(okClient, 'victory', { env: { CHAT_ENABLED: 'false' } }), false);
  assert.strictEqual(await chat.say(okClient, 'victory', { env: { CHAT_CHANNEL_ID: 'abc' } }), false);
  chat.resetForTest();
  const badClient = { channels: { fetch: async () => { throw new Error('Missing Access'); } } };
  assert.strictEqual(await chat.say(badClient, 'victory', { env: {} }), false);
  chat.resetForTest();
  const hangClient = { channels: { fetch: () => new Promise(() => {}) } };
  const t0 = Date.now();
  assert.strictEqual(await chat.say(hangClient, 'victory', { env: {}, timeoutMs: 150 }), false);
  assert(Date.now() - t0 < 1500, 'phải bị cắt bởi trần thời gian');
  console.log('ok - tắt bằng ENV / lỗi gửi / treo đều không làm gãy bot');


  // ===== AI: câu do Gemini viết, đáp lại bot chính, lỗi thì dùng câu có sẵn =====
  chat.resetForTest();
  const sentAi = [];
  const aiClient = { channels: { fetch: async () => ({ send: async (p) => { sentAi.push(p); } }) } };
  let seenPrompt = null;
  assert.strictEqual(await chat.say(aiClient, 'victory', {
    env: {}, context: 'Hứ, bổn tiểu thư đi nạp pin <@123456789012345678> thôi nha!',
    generate: async (p) => { seenPrompt = p; return '"Chị lớn đi nhanh nhỉ, ghế này em ngồi nóng rồi nha!"\n'; },
  }), true);
  assert.strictEqual(sentAi[0].content, 'Chị lớn đi nhanh nhỉ, ghế này em ngồi nóng rồi nha!', 'câu AI được làm sạch (bỏ ngoặc kép/xuống dòng)');
  assert.deepStrictEqual(sentAi[0].allowedMentions, { parse: [] });
  assert(seenPrompt.user.includes('đi nạp pin') && !/<@/.test(seenPrompt.user), 'AI được đưa lời bot chính (đã bỏ tag)');
  assert(/BOT NHỎ/.test(seenPrompt.system) && /Ví dụ giọng/.test(seenPrompt.user), 'prompt có vai + ví dụ giọng');
  console.log('ok - AI: đáp lại lời bot chính, câu được làm sạch');

  chat.resetForTest(); sentAi.length = 0;
  assert.strictEqual(await chat.say(aiClient, 'concede', { env: {}, generate: async () => { throw new Error('quota'); } }), true);
  assert(chat.LINES.concede[chat.personaOf()].includes(sentAi[0].content), 'AI lỗi -> câu có sẵn');
  chat.resetForTest(); sentAi.length = 0;
  assert.strictEqual(await chat.say(aiClient, 'concede', { env: {}, generate: async () => '@everyone' }), true);
  assert(chat.LINES.concede[chat.personaOf()].includes(sentAi[0].content), 'AI trả rác/quá ngắn -> câu có sẵn');
  chat.resetForTest(); sentAi.length = 0;
  const t1 = Date.now();
  assert.strictEqual(await chat.say(aiClient, 'victory', { env: {}, aiTimeoutMs: 150, generate: () => new Promise(() => {}) }), true);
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

  console.log('Tất cả test bot nhỏ (logic + chat) đạt.');
})().catch((e) => { console.error(e); process.exit(1); });
