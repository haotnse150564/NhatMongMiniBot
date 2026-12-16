'use strict';
// Bot nhỏ trêu 1 người đang ngồi voice, kiểu em út chọc anh chị. Chỉ 1 lần mỗi lượt "ghé chơi", không ping.
// ENV: TEASE_ENABLED=false để tắt; TEASE_SKIP_IDS = ID những người không muốn bị trêu (cách nhau dấu phẩy).
const LINES = [
  '{u} ơi, ngồi voice im re vậy, mic để làm cảnh hả? 🤭',
  'Em bắt quả tang {u} đang ngồi voice nha. Khai mau, đang làm gì đó?',
  '{u} ơi, em mới ngủ dậy mà thấy còn ở đây, không định đi uống nước hả?',
  'Suỵt… {u} đang tập trung lắm, để em phá cái: bí bo bí bo! 📣',
  '{u} ơi, đố biết em đang nghĩ gì? Sai rồi, em chưa nghĩ gì hết á!',
  'Em đi ngang qua thấy {u}, chọc một cái rồi chạy đây. Hihi!',
  '{u} ơi, ngồi lâu vậy lưng còn thẳng không đó? Em hỏi thăm thiệt mà!',
  'Nghe đồn {u} hứa bao em trà sữa. Ai đồn hả? Em đồn đó!',
  '{u} ơi, cười một cái đi rồi em tha cho đi làm tiếp!',
  'Em chấm {u} làm người trông voice chăm nhất hôm nay. Phần thưởng là… một tràng vỗ tay 👏',
];
const off = (v) => /^(0|false|no|off)$/i.test(String(v || '').trim());

// Người thật đang ở voice (bỏ bot, phòng AFK, người đã xin miễn).
async function candidates(guild, env) {
  const skip = new Set(String(env.TEASE_SKIP_IDS || '').split(/[\s,]+/).filter(Boolean));
  const ids = [...guild.voiceStates.cache.values()]
    .filter((v) => v.channelId && v.channelId !== guild.afkChannelId && !skip.has(v.id))
    .map((v) => v.id);
  // Xáo rồi hỏi Discord từng người tới khi gặp người thật (không cần intent GuildMembers).
  ids.sort(() => Math.random() - 0.5);
  for (const id of ids.slice(0, 10)) {
    const m = await guild.members.fetch(id).catch(() => null);
    if (m && !m.user.bot) return id;
  }
  return '';
}

// Trả true nếu đã trêu. Không bao giờ ném lỗi.
async function tease(client, { guildId, channelId, env = process.env, rng = Math.random } = {}) {
  try {
    if (off(env.TEASE_ENABLED) || off(env.CHAT_ENABLED)) return false;
    const guild = client.guilds.cache.get(guildId);
    if (!guild) return false;
    const id = await candidates(guild, env);
    if (!id) return false;
    const channel = await client.channels.fetch(channelId);
    const line = LINES[Math.floor(rng() * LINES.length)];
    await channel.send({ content: line.replace('{u}', `<@${id}>`), allowedMentions: { parse: [] } });
    return true;
  } catch (e) {
    console.warn('Không trêu được:', e && e.message ? e.message : e);
    return false;
  }
}

module.exports = { tease, LINES };
