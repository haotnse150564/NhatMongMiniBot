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
console.log('Tất cả test logic bot nhỏ đạt.');
