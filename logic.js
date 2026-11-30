'use strict';
// Logic quyết định khi nào bot nhỏ rời phòng — tách riêng, không phụ thuộc discord.js để test được.
//
// state: { released, joinedAt, mainInRoom, mainSince, seenMainLeft }
//   joinedAt     : lúc bot nhỏ vào phòng xong (ms) — 0 nếu chưa vào
//   mainInRoom   : bot chính đang ở trong phòng treo?
//   mainSince    : lúc bot chính vào phòng gần nhất (hoặc lúc bot nhỏ khởi động nếu đã thấy sẵn)
//   seenMainLeft : bot nhỏ đã thấy bot chính VẮNG khỏi phòng ít nhất 1 lần kể từ lúc nó khởi động
//
// Quy tắc:
//   R1 (bình thường): đã thấy bot chính vắng, giờ bot chính quay lại và ở liên tục >= stableMs  -> rời.
//   R2 (phòng hờ)   : chưa từng thấy bot chính vắng, nhưng bot chính ở trong phòng suốt >= strayMs kể từ lúc bot nhỏ vào -> rời.
//                     (trường hợp bot nhỏ bị bật nhầm / deploy lại khi bot chính vẫn đang ở phòng)
// Bot chính chưa về phòng -> KHÔNG BAO GIỜ rời.
function decideRelease(state, now, { stableMs, strayMs }) {
  if (state.released || !state.joinedAt || !state.mainInRoom) return null;
  if (state.seenMainLeft && now - Math.max(state.mainSince, state.joinedAt) >= stableMs) return 'bot chính đã quay lại phòng ổn định';
  if (!state.seenMainLeft && now - state.joinedAt >= strayMs) return 'bot chính vẫn ở phòng suốt (không có lượt reset)';
  return null;
}

module.exports = { decideRelease };
