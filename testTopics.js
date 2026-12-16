'use strict';
// Test chủ đề (thế giới) của màn đấu khẩu — bot NHỎ. Chạy: node testTopics.js
const assert = require('assert');
const topics = require('./topics');
const chat = require('./chat');

const WUXIA_WORDS = ['võ hiệp', 'tiên hiệp', 'giang hồ', 'bảo tọa', 'bế quan', 'xuất quan', 'sơn môn', 'Bang Chủ', 'công phu'];
const V_FIELDS = ['group', 'title', 'seat', 'seatShort', 'place', 'guard', 'leave', 'leaveShort', 'awayWord', 'awayNow', 'backWord', 'backState', 'chores', 'calmDay', 'practice', 'noInventShort'];
const T_FIELDS = ['id', 'label', 'setting', 'banKind', 'tongue', 'flavor', 'noShow', 'noInvent', 'note', 'scene'];
const MINI_SLOTS = ['victory', 'concede', 'visitBanter', 'visitEnd', 'banter'];
const MAIN_SLOTS = ['defeat', 'comeback', 'visitOpen', 'visitBanter', 'visitEnd', 'banter'];
const VN_MIDNIGHT = Date.UTC(2026, 11, 1, 17, 0, 0); // 00:00 ngày 2/12/2026 giờ VN
const DAY = 86400000;

const tests = [];
const t = (name, fn) => tests.push([name, fn]);

t('mỗi chủ đề đủ trường, id không trùng, có nhiều chủ đề (không chỉ kiếm hiệp)', () => {
  assert(topics.TOPICS.length >= 8, 'nên có nhiều chủ đề');
  assert.strictEqual(new Set(topics.TOPICS.map((x) => x.id)).size, topics.TOPICS.length);
  assert.strictEqual(topics.TOPICS.filter((x) => x.id === 'wuxia').length, 1, 'kiếm hiệp vẫn còn');
  for (const x of topics.TOPICS) {
    for (const f of T_FIELDS) assert(typeof x[f] === 'string' && x[f].length > 2, `${x.id}.${f}`);
    for (const f of V_FIELDS) assert(typeof x.v[f] === 'string' && x.v[f].length > 1, `${x.id}.v.${f}`);
    assert.strictEqual(x.translate.length, 4, `${x.id}: 4 dòng dịch`);
    assert(Array.isArray(x.allow) && Array.isArray(x.themes), x.id);
  }
});

const tsOfDay = (d) => d * DAY - 7 * 3600 * 1000 + 1000; // 00:00:01 giờ VN của ngày số d
t('ngẫu nhiên (không theo thứ tự cố định) nhưng công bằng: mỗi vòng dùng đủ chủ đề, không trùng 2 ngày liền', () => {
  const n = topics.TOPICS.length;
  const base = Math.ceil(topics.vnDayNumber(VN_MIDNIGHT) / n) * n;
  const orders = new Set();
  for (let c = 0; c < 8; c += 1) {
    const ids = [];
    for (let i = 0; i < n; i += 1) ids.push(topics.topicOf(tsOfDay(base + c * n + i)).id);
    assert.strictEqual(new Set(ids).size, n, `vòng ${c} phải đủ ${n} chủ đề`);
    orders.add(ids.join());
  }
  assert(orders.size > 1, 'các vòng phải xáo khác nhau');
  const idxOf = (id) => topics.TOPICS.findIndex((x) => x.id === id);
  let sequential = 0;
  for (let d = base; d < base + 300; d += 1) {
    const a = topics.topicOf(tsOfDay(d)).id; const b = topics.topicOf(tsOfDay(d + 1)).id;
    assert.notStrictEqual(a, b, `ngày ${d} và ${d + 1} trùng chủ đề`);
    if ((idxOf(a) + 1) % n === idxOf(b)) sequential += 1;
  }
  assert(sequential < 300 * 0.3, `quá giống xoay vòng tuần tự (${sequential}/300)`);
  assert.strictEqual(topics.topicOf(tsOfDay(base + 5)).id, topics.topicOf(tsOfDay(base + 5)).id, 'cùng ngày -> cùng kết quả');
});

t('chủ đề chung nhà: hai người trưởng thành, không ruột thịt; mọi thế giới đều là tán tỉnh giữa người lớn', () => {
  const x = topics.resolve('chiem');
  assert(x && /không có quan hệ ruột thịt/.test(x.setting));
  assert(!/chị em|em gái|chị gái/.test(topics.buildWorld(x)));
  for (const y of topics.TOPICS) assert(/trưởng thành|giảng viên/.test(y.setting) && /tán tỉnh|thả thính/.test(y.setting), y.id);
});

t('trong 1 ngày giờ VN không đổi chủ đề; qua nửa đêm giờ VN thì đổi', () => {
  const a = topics.topicOf(VN_MIDNIGHT + 1000).id;
  assert.strictEqual(topics.topicOf(VN_MIDNIGHT + DAY - 1000).id, a);
  assert.strictEqual(topics.topicOf(VN_MIDNIGHT + 12 * 3600 * 1000).id, a);
  assert.notStrictEqual(topics.topicOf(VN_MIDNIGHT - 1000).id, a);
});

t('ENV: ghim 1 chủ đề / giới hạn nhóm chủ đề / giá trị sai -> xoay tất cả; thứ tự ENV không làm lệch 2 bot', () => {
  for (let i = 0; i < 30; i += 1) assert.strictEqual(topics.topicOf(VN_MIDNIGHT + i * DAY, 'wuxia').id, 'wuxia');
  const only = new Set();
  for (let i = 0; i < 30; i += 1) only.add(topics.topicOf(VN_MIDNIGHT + i * DAY, 'haitac, congso').id);
  assert.deepStrictEqual([...only].sort(), ['congso', 'haitac']);
  for (let i = 0; i < 12; i += 1) assert.strictEqual(topics.topicOf(VN_MIDNIGHT + i * DAY, 'haitac,congso').id, topics.topicOf(VN_MIDNIGHT + i * DAY, 'congso haitac').id);
  for (const raw of ['', undefined, null, 'all', 'khong-co-chu-de-nay', 'ALL']) {
    assert.strictEqual(topics.topicOf(VN_MIDNIGHT, raw).id, topics.topicOf(VN_MIDNIGHT).id, String(raw));
  }
  assert.strictEqual(topics.poolFrom('WuXia').length, 1, 'không phân biệt hoa thường');
});

t('nhóm 3 chủ đề không bị "dính cứng" với vai trong ngày (vai xoay theo 3 ngày)', () => {
  const pairs = new Set();
  for (let i = 0; i < 36; i += 1) pairs.add(`${topics.topicOf(VN_MIDNIGHT + i * DAY, 'wuxia,congso,haitac').id}|${topics.vnDayNumber(VN_MIDNIGHT + i * DAY) % 3}`);
  assert(pairs.size >= 6, `chỉ có ${pairs.size} cặp chủ đề×vai`);
});

t('lời dặn thế giới: đủ ý, và chủ đề khác kiếm hiệp không rò chữ kiếm hiệp', () => {
  for (const x of topics.TOPICS) {
    const w = topics.buildWorld(x);
    assert(w.includes(x.setting) && w.includes('"Tiểu Mộng"') && w.includes('"Tiểu Nhất"') && w.includes('TUYỆT ĐỐI KHÔNG'), x.id);
    assert(w.includes(`đang ${x.v.awayWord}`), x.id);
    assert(!/undefined|\[object/.test(w), x.id);
    if (x.id !== 'wuxia') for (const word of WUXIA_WORDS) assert(!w.includes(word), `${x.id} còn chữ kiếm hiệp: ${word}`);
  }
  const wu = topics.buildWorld(topics.resolve('wuxia'));
  assert(wu.includes('giang hồ võ hiệp/tiên hiệp') && wu.includes('bế quan') && wu.includes('bảo tọa'), 'kiếm hiệp giữ nguyên giọng cũ');
});

t('tình huống từng câu: đủ câu cho cả 2 bot, không lỗi/undefined, đúng từ vựng chủ đề, không rò chữ kiếm hiệp', () => {
  for (const x of topics.TOPICS) {
    const mini = topics.situations(x, 'mini'); const main = topics.situations(x, 'main');
    assert.deepStrictEqual(Object.keys(mini).sort(), [...MINI_SLOTS].sort(), x.id);
    assert.deepStrictEqual(Object.keys(main).sort(), [...MAIN_SLOTS].sort(), x.id);
    for (const [slot, line] of [...Object.entries(mini), ...Object.entries(main)]) {
      assert(typeof line === 'string' && line.length > 40 && !/undefined|\[object/.test(line), `${x.id}/${slot}`);
      if (x.id !== 'wuxia') for (const word of WUXIA_WORDS) assert(!line.includes(word), `${x.id}/${slot} còn chữ kiếm hiệp: ${word}`);
    }
    assert(main.defeat.includes(x.v.leave) && main.defeat.includes(x.v.seat), `${x.id}: defeat`);
    assert(main.comeback.includes(x.v.backWord) && main.comeback.includes(x.v.place), `${x.id}: comeback`);
    assert(mini.victory.includes(x.v.leaveShort) && mini.victory.includes(x.v.seat), `${x.id}: victory`);
    assert(mini.concede.includes(x.v.backState), `${x.id}: concede`);
    assert(main.banter.includes(x.v.awayNow) && mini.banter.includes(x.v.awayNow), `${x.id}: banter`);
  }
  const d = topics.situations(topics.resolve('wuxia'), 'main').defeat;
  assert(d.includes('vào bế quan để vận công hồi phục') && d.includes('hẹn xuất quan sẽ về với em'), 'kiếm hiệp giữ nguyên ý cũ');
});

t('bộ lọc từ công nghệ: mọi chủ đề chặn bot/Google Sheet/dữ liệu; chủ đề game cho phép online/update, vũ trụ cho phép năng lượng', () => {
  for (const x of topics.TOPICS) {
    for (const bad of ['Chị lớn nạp dữ liệu Google Sheet chậm quá!', 'bot ơi dậy đi', 'máy chủ sập rồi', 'chạy code xong chưa', 'khởi động lại thôi']) assert(topics.leaksModern(bad, x), `${x.id}: ${bad}`);
    for (const good of ['Ngồi ghế êm không nhóc, chị về là xuống ngay đó!', 'Hừ, ngươi giữ cho khéo, ta sắp về rồi.']) assert(!topics.leaksModern(good, x), `${x.id}: ${good}`);
  }
  const wu = topics.resolve('wuxia'); const gm = topics.resolve('esports'); const sp = topics.resolve('vutru');
  assert(topics.leaksModern('Em online rồi nè', wu) && !topics.leaksModern('Em online rồi nè', gm));
  assert(topics.leaksModern('Đợi bản update nhé', wu) && !topics.leaksModern('Đợi bản update nhé', gm));
  assert(topics.leaksModern('Đầy năng lượng rồi', wu) && !topics.leaksModern('Đầy năng lượng rồi', sp));
  assert(topics.leaksModern('Hết pin rồi', gm) && topics.leaksModern('Hết pin rồi', sp), 'pin vẫn bị chặn ở game thủ và vũ trụ');
});

t('hướng khịa: có bộ chung + riêng từng chủ đề, bốc không trùng nhau', () => {
  for (const x of topics.TOPICS) {
    const th = topics.themesOf(x);
    assert(th.length >= 12 && th.every((s) => typeof s === 'string' && s.length > 10 && !/undefined/.test(s)), x.id);
    assert(th.some((s) => s.includes(x.scene)), `${x.id}: có hướng tả cảnh của chủ đề`);
    const two = topics.pickThemes(x, 2); assert(two.length === 2 && two[0] !== two[1], x.id);
  }
  assert(topics.themesOf(topics.resolve('haitac')).length > topics.themesOf(topics.resolve('wuxia')).length, 'chủ đề mới có thêm hướng riêng');
});

t('chat.currentTopic: theo ngày + ENV CHAT_TOPIC, opts.topic ép được chủ đề, id lạ thì bỏ qua', () => {
  assert.strictEqual(chat.currentTopic({ now: VN_MIDNIGHT }, {}).id, topics.topicOf(VN_MIDNIGHT).id);
  assert.strictEqual(chat.currentTopic({ now: VN_MIDNIGHT }, { CHAT_TOPIC: 'haitac' }).id, 'haitac');
  assert.strictEqual(chat.currentTopic({ topic: 'phapthuat' }, { CHAT_TOPIC: 'haitac' }).id, 'phapthuat');
  assert.strictEqual(chat.currentTopic({ topic: 'khong-co', now: VN_MIDNIGHT }, {}).id, topics.topicOf(VN_MIDNIGHT).id);
  assert.strictEqual(chat.TOPICS.length, topics.TOPICS.length);
});

t('chat.buildPrompts: mọi chủ đề × slot × vai đều dựng được prompt đúng thế giới', () => {
  for (const x of topics.TOPICS) for (const slot of MINI_SLOTS) for (const persona of chat.PERSONAS) {
    const p = chat.buildPrompts(slot, persona, 'Hứ, ngồi cho khéo nha nhóc!', ['mẫu giọng'], [{ who: 'main', text: 'Hứ, giữ ghế cho khéo.' }], x);
    assert(p.system.includes(x.setting) && /TIỂU NHẤT/.test(p.system), `${x.id}/${slot}`);
    assert(p.user.includes(topics.situations(x, 'mini')[slot]), `${x.id}/${slot}`);
    assert(!/undefined|\[object/.test(p.system + p.user), `${x.id}/${slot}`);
    const hint = p.user.split('\n').find((l) => l.startsWith('Hướng gợi ý'));
    if (['banter', 'visitBanter'].includes(slot)) assert(hint && topics.themesOf(x).some((s) => hint.includes(s)), `${x.id}/${slot}: hướng gợi ý của chủ đề`);
    else assert(!hint, `${x.id}/${slot}: slot này không có hướng gợi ý`);
  }
});

t('chat.say: AI nhận đúng thế giới của chủ đề; câu AI lọt từ công nghệ -> câu có sẵn, nhưng từ hợp thế giới thì giữ', async () => {
  const sent = []; const client = { channels: { fetch: async () => ({ send: async (p) => { sent.push(p); } }) } };
  const noIcon = { CHAT_ICONS: 'off' };
  let seen = null;
  chat.resetForTest();
  assert.strictEqual(await chat.say(client, 'victory', { env: {}, topic: 'haitac', iconEnv: noIcon, generate: async (p) => { seen = p; return 'Chị lớn xuống khoang rồi, bánh lái này em lái cho!'; } }), true);
  assert(seen.system.includes(topics.resolve('haitac').setting) && seen.user.includes(topics.situations(topics.resolve('haitac'), 'mini').victory));
  assert.strictEqual(sent.at(-1).content, 'Chị lớn xuống khoang rồi, bánh lái này em lái cho!');
  // ENV ghim chủ đề (không cần opts.topic)
  chat.resetForTest();
  await chat.say(client, 'victory', { env: { CHAT_TOPIC: 'phapthuat' }, iconEnv: noIcon, generate: async (p) => { seen = p; return 'Chị lớn lên tháp rồi, ngai này em ngồi nhé!'; } });
  assert(seen.system.includes(topics.resolve('phapthuat').setting), 'CHAT_TOPIC ghim chủ đề');
  // cùng 1 câu AI có "online": kiếm hiệp loại (câu có sẵn), game thủ giữ
  const line = 'Chị lớn AFK rồi, em online giữ ghế đội trưởng nha!';
  chat.resetForTest(); sent.length = 0;
  await chat.say(client, 'victory', { env: {}, topic: 'wuxia', iconEnv: noIcon, generate: async () => line });
  assert(chat.LINES.victory[chat.personaOf()].includes(sent[0].content), 'kiếm hiệp: câu có "online" bị loại');
  chat.resetForTest(); sent.length = 0;
  await chat.say(client, 'victory', { env: {}, topic: 'esports', iconEnv: noIcon, generate: async () => line });
  assert.strictEqual(sent[0].content, line, 'game thủ: "online" hợp thế giới nên giữ');
});

t('chat.sayBanter: tám chuyện theo chủ đề (cả visitBanter), lặp lại được', async () => {
  const sent = []; const client = { channels: { fetch: async () => ({ send: async (p) => { sent.push(p); } }) } };
  let seen = null;
  chat.resetForTest();
  for (const slot of ['banter', 'visitBanter']) {
    const text = await chat.sayBanter(client, { env: {}, slot, topic: 'congso', iconEnv: { CHAT_ICONS: 'off' }, context: 'Hừ, tôi nghỉ phép thôi mà!', generate: async (p) => { seen = p; return 'Chị cứ nghỉ đi, ghế sếp em giữ êm lắm đó nha!'; } });
    assert.strictEqual(text, 'Chị cứ nghỉ đi, ghế sếp em giữ êm lắm đó nha!');
    assert(seen.system.includes(topics.resolve('congso').setting) && seen.user.includes(topics.situations(topics.resolve('congso'), 'mini')[slot]), slot);
  }
  assert.strictEqual(sent.length, 2);
});

(async () => {
  let fail = 0;
  for (const [name, fn] of tests) {
    try { chat.resetForTest(); await fn(); console.log(`ok - ${name}`); } catch (e) { fail += 1; console.log(`LỖI - ${name}\n   ${e && e.stack ? e.stack.split('\n').slice(0, 5).join('\n   ') : e}`); }
  }
  console.log(fail ? `\n${fail} test lỗi.` : `\nTất cả ${tests.length} test chủ đề đạt.`);
  process.exit(fail ? 1 : 0);
})();
