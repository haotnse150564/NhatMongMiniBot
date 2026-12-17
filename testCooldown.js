'use strict';
// Chạy: node testCooldown.js
const assert = require('assert');
const { isCooling, cooldownMs } = require('./cooldown');
const mk = (msgs, fail) => ({ user: { id: 'me' }, channels: { fetch: async () => { if (fail) throw new Error('x'); return { messages: { fetch: async () => new Map(msgs.map((m, i) => [i, m])) } }; } } });
const now = Date.now(); const min = 60_000;
(async () => {
  assert.strictEqual(cooldownMs({}), 150 * min);
  assert.strictEqual(cooldownMs({ CHAT_COOLDOWN_MIN: '0' }), 0);
  assert.strictEqual(await isCooling(mk([{ author: { id: 'me' }, createdTimestamp: now - 60 * min }]), { now }), true, 'chat 1h trước -> im');
  assert.strictEqual(await isCooling(mk([{ author: { id: 'me' }, createdTimestamp: now - 200 * min }]), { now }), false, 'chat 3h20 trước -> được');
  assert.strictEqual(await isCooling(mk([{ author: { id: 'main' }, createdTimestamp: now - 1 * min }]), { now }), false, 'tin bot chính không tính');
  assert.strictEqual(await isCooling(mk([], true), { now }), false, 'lỗi đọc kênh -> chat như cũ');
  assert.strictEqual(await isCooling(mk([{ author: { id: 'me' }, createdTimestamp: now - 1 * min }]), { now, env: { CHAT_COOLDOWN_MIN: '0' } }), false, 'tắt giới hạn');
  console.log('Test cooldown đạt.');
})();
