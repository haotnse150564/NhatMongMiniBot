'use strict';
// ===== Gọi Gemini cho câu thoại của BOT NHỎ (không thêm thư viện, dùng fetch có sẵn của Node 20) =====
// ENV: GEMINI_API_KEY (cùng key với bot chính; không có -> chat.js tự dùng câu có sẵn),
//      Model: MINI_CHAT_MODEL (riêng bot nhỏ) > GEMINI_MODEL (cùng biến với bot chính, nên dùng chung được qua Shared Variables) > nhóm lite mặc định.
//      Cố ý KHÔNG đọc GEMINI_CHAT_MODEL (đó là nhóm model chat mạnh của bot chính, chậm/tốn hơn cho 1 câu thoại),
//      cách nhau dấu phẩy,
//      CHAT_AI=false để tắt AI (vẫn chat bằng câu có sẵn).
const DEFAULT_MODELS = 'gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.5-flash';

function modelsFrom(env) {
  return String(env.MINI_CHAT_MODEL || env.GEMINI_MODEL || DEFAULT_MODELS).split(',').map((m) => m.trim()).filter(Boolean);
}

function aiEnabled(env = process.env) {
  if (/^(0|false|no|off)$/i.test(String(env.CHAT_AI || '').trim())) return false;
  return Boolean(String(env.GEMINI_API_KEY || '').trim());
}

// Thử lần lượt từng model; model lỗi (429/404/5xx/timeout/rỗng) thì sang model kế. Trả text hoặc null, không ném lỗi.
async function generate({ system, user }, { env = process.env, timeoutMs = 5000, fetchImpl = fetch } = {}) {
  const key = String(env.GEMINI_API_KEY || '').trim();
  if (!key) return null;
  const deadline = Date.now() + timeoutMs;
  for (const model of modelsFrom(env)) {
    const left = deadline - Date.now();
    if (left < 500) break;
    try {
      const res = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig: { temperature: 1.0, thinkingConfig: { thinkingBudget: 0 } },
        }),
        signal: AbortSignal.timeout(left),
      });
      if (!res.ok) {
        // 400 có thể do model không nhận thinkingConfig -> thử lại model đó 1 lần không kèm
        if (res.status === 400) {
          const retry = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
            body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { temperature: 1.0 } }),
            signal: AbortSignal.timeout(Math.max(500, deadline - Date.now())),
          });
          if (retry.ok) {
            const d = await retry.json();
            const t = (d?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
            if (t) return t;
          }
        }
        console.warn(`Gemini ${model} lỗi ${res.status} — thử model khác.`);
        continue;
      }
      const data = await res.json();
      const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
      if (text) return text;
    } catch (error) {
      console.warn(`Gemini ${model} thất bại:`, error && error.message ? error.message : error);
    }
  }
  return null;
}

module.exports = { generate, aiEnabled, modelsFrom, DEFAULT_MODELS };
