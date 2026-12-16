# NMB-mini — bot nhỏ chỉ ngồi voice

Giữ chỗ phòng voice treo trong lúc bot chính (NhatMongBot) khởi động lại lúc 3h sáng.
Bình thường **service này TẮT**. Bot chính tự bật nó, đợi nó vào phòng, rồi mới reset; sau khi bot chính nạp xong và vào lại voice thì nó tự rời phòng + hiện offline, và bot chính tắt hẳn service.

```
3h00  bot chính (rảnh) ──Railway API: bật service──▶ bot nhỏ khởi động, đăng nhập, vào phòng voice
      bot chính thấy bot nhỏ trong phòng (voice state) + đợi ~8s ổn định ──▶ RESET
      (phòng vẫn có bot nhỏ)
3h0x  bot chính lên lại, nạp xong Giai đoạn 2, vào lại phòng voice
      bot nhỏ thấy bot chính quay lại ổn định ~45s ──▶ tự rời phòng + đăng xuất (offline)
      bot chính ──Railway API: dừng service──▶ bot nhỏ tắt hẳn
```

## Cài đặt (làm 1 lần)

1. **Tạo bot Discord mới** ở https://discord.com/developers/applications (application riêng, KHÔNG dùng lại token bot chính).
   Không cần bật intent đặc quyền nào. Lấy **token** và **ID user** của bot (Application ID cũng là ID bot).
2. **Mời bot nhỏ vào server** (scope `bot`) và cho quyền **Xem kênh + Kết nối (Connect)** ở phòng voice treo
   (nếu phòng có chặn quyền theo role thì thêm quyền riêng cho bot nhỏ).
3. **Tạo service mới trên Railway** từ thư mục này (GitHub repo hoặc upload) và đặt ENV theo `.env.example`:
   `DISCORD_TOKEN`, `VOICE_HOME_CHANNEL_ID` (cùng ID với bot chính), `MAIN_BOT_ID` (ID bot chính).
   Restart policy: đặt **On Failure** (đừng để Always).
4. Deploy 1 lần cho chắc bot nhỏ chạy được (nó sẽ vào phòng; vài phút sau nếu thấy bot chính ở phòng thì chờ — hoặc tự bấm dừng deployment trên Railway).
5. **Trên service BOT CHÍNH** thêm ENV (xem chú thích trong `config/core.js`):
   - `MINI_BOT_ID` = ID user của bot nhỏ
   - `MINI_BOT_SERVICE_ID` = ID service Railway của bot nhỏ (Settings của service → copy Service ID)
   - `MINI_RAILWAY_API_TOKEN` = token Railway có quyền với project chứa bot nhỏ
     (project token tạo ở Settings → Tokens của project đó; nếu bot nhỏ nằm CÙNG project với Lavalink thì không cần đặt, bot chính dùng lại `RAILWAY_API_TOKEN`).
     Dùng workspace/account token thì thêm `MINI_RAILWAY_TOKEN_TYPE=account`, `MINI_RAILWAY_PROJECT_ID`, `MINI_RAILWAY_ENVIRONMENT_ID`.
6. Lần kế tiếp bot chính khởi động, nó tự **tắt** service bot nhỏ (nếu đang chạy), nên bước 4 không cần lo dừng thủ công.

Chưa đặt đủ 3 biến `MINI_*` ở bot chính thì tính năng này tự TẮT, bot chính reset 3h như bình thường (không có bot nhỏ).

## Quy tắc "phòng luôn có ít nhất 1 bot"

- **Trước reset:** bot chính chỉ reset khi THẤY bot nhỏ đang ở trong phòng (kể cả reset sớm khi RAM ≥ 1GB). Không thấy → không reset, báo kênh cảnh báo RAM rồi thử lại.
- **Sau reset:** bot nhỏ chỉ rời khi thấy bot chính đã ở lại phòng ổn định; bot chính chỉ tắt service bot nhỏ khi bot chính đang ở phòng (kiểm lại ngay trước khi tắt). Bot chính chưa về thì bot nhỏ giữ phòng mãi.
- Bot nhỏ không chịu ngủ → 2 bot cùng ở phòng (chấp nhận được). Cấm: cả 2 cùng rời / phòng trống.

## Chat "đấu ngai vị" (cho vui)

Bot nhỏ và bot chính như 2 đối thủ giành ngôi trùm bot của bang, chat ở kênh `1561280823947169893` (giọng nữ, mỗi ngày 1 vai: loli / đại tỷ / tiểu thư kiêu ngạo, 2 bot luôn lệch vai nhau):

```
bot chính sắp reset        -> bot chính: "thua hiệp này" (bên bot chính)
bot chính rời phòng        -> bot nhỏ  : hả hê, nhận ngai vị         (victory)
bot chính về phòng         -> bot chính: đòi lại ngai vị             (bên bot chính)
bot chính ở lại ổn định    -> bot nhỏ  : chịu thua, hẹn mai rồi rời  (concede)
```

Bot nhỏ chỉ cần quyền **Xem kênh + Gửi tin nhắn** ở kênh chat (thiếu quyền thì chỉ bỏ qua câu chat, vẫn giữ phòng bình thường). Không tag ai.
Tắt bằng `CHAT_ENABLED=false`, đổi kênh bằng `CHAT_CHANNEL_ID`.

### Đối thoại bằng AI (Gemini)

Câu thoại của 2 bot do **Gemini** viết theo vai trong ngày và **đáp lại lời nhau**:

```
bot chính (AI, tag bot nhỏ) : "thua hiệp này…"          ─┐ bot nhỏ ĐỌC câu này
bot nhỏ  (AI)               : hả hê, chọc lại đúng ý câu trên
bot chính (AI)              : đọc câu gần nhất của bot nhỏ trong kênh, đòi lại ngai vị
bot nhỏ  (AI)               : đọc câu comeback, chịu thua có chọc lại
```

- Thêm ENV **`GEMINI_API_KEY`** (cùng key với bot chính). Không có key / AI lỗi / quá 5 giây → tự dùng câu có sẵn trong `LINES`, không ảnh hưởng việc giữ phòng.
- Bot chính **tag bot nhỏ** ở đầu câu → Discord cho bot nhỏ đọc nội dung tin đó mà **không cần bật Message Content intent**. Bot nhỏ chỉ ghi nhớ tin của bot chính ở kênh chat, bỏ qua mọi tin khác.
- Bot nhỏ giờ bật thêm intent `GuildMessages` (intent thường, không cần bật gì trong Developer Portal).
- Tắt AI: `CHAT_AI=false`. Model: ưu tiên `MINI_CHAT_MODEL` (riêng bot nhỏ), rồi `GEMINI_MODEL` (cùng biến với bot chính — dùng Shared Variables của Railway thì tự khớp), cuối cùng là nhóm lite mặc định. Bot nhỏ không đọc `GEMINI_CHAT_MODEL` của bot chính.

### Tám chuyện lúc bot chính bận nạp dữ liệu (30s / 1 tin)

Sau deploy bot chính phải nạp dữ liệu (Giai đoạn 1 → 2) một lúc; trong lúc đó bot nhỏ **ở lại giữ phòng** và 2 bot tám chuyện "đấu ngai vị" (`banter.js`):

```
bot chính (tin IM LẶNG, tag bot nhỏ) ──▶ bot nhỏ đáp đúng sau 30s ──▶ bot chính nói tiếp sau 30s nữa ──▶ ...
bot chính nạp xong, gửi tin THƯỜNG (đòi lại ngai vị) ──▶ bot nhỏ huỷ lượt đáp, chịu thua (cách ≥ 30s), rời phòng
```

- 2 tin liền nhau bất kỳ luôn cách ≥ 30s (nhịp do bot chính điều phối, `monitoring/bootBanter.js`; bot nhỏ chỉ đáp lại, không tự nói).
- Nhận diện câu tám chuyện bằng cờ **im lặng** (`SuppressNotifications`) của tin bot chính — không cần Message Content intent (bot chính vẫn tag bot nhỏ).
- Đang tám chuyện thì bot nhỏ **không tự rời phòng**; bot chính chốt (tin thường) hoặc im quá 5 phút thì hết giữ.
- Tắt: `CHAT_ENABLED=false`. Test: `node testIndex.js banter` (có trong `npm test`).

### Ghé chơi giữa ngày (bot chính gọi dậy 2-4 tiếng / lần)

Ngoài lúc reset/deploy, cứ 2-4 tiếng bot chính bật service bot nhỏ lên một lần để 2 bên khịa nhau vài câu cho vui rồi cho đi ngủ lại (điều phối bên bot chính: `monitoring/miniVisit.js`). Bot nhỏ **không cần ENV mới**:

```
bot chính (tin im lặng + tag + cờ SuppressEmbeds) ──▶ bot nhỏ nhận ra "ghé chơi", đáp sau 30s bằng kho `visitBanter`
... lặp vài lượt ...
bot chính (tin THƯỜNG, câu kết) ──▶ bot nhỏ chào cuối bằng kho `visitEnd`, tự rời phòng (sau ≥ STABLE_MS) ──▶ bot chính tắt service
```

- Nhận diện bằng cờ `SuppressEmbeds` trên tin im lặng của bot chính (`chat.VISIT_FLAG`) — không cần Message Content intent. Không có cờ = tám chuyện lúc nạp dữ liệu như cũ.
- Lượt ghé chơi bot chính vẫn ở phòng suốt nên bot nhỏ không nói câu hả hê (`victory`) kể cả khi bot chính chớp rớt kết nối.
- Test: `node testIndex.js visit` (có trong `npm test`).

### Trêu cả kênh (sau mỗi lượt ghé chơi)

Khi xong lượt ghé chơi, bot nhỏ chào cuối rồi **trêu mọi người 1 câu** ở kênh chat chung `1472424393215840374` (`tease.js`; đổi kênh bằng `TEASE_CHANNEL_ID`). Câu trêu nói chung cả kênh, không tag ai, không ping. Có `GEMINI_API_KEY` thì AI viết câu mới mỗi lần, không có/lỗi thì lấy 1 trong 10 câu có sẵn. Bot nhỏ cần quyền **Xem kênh + Gửi tin nhắn** ở kênh đó. Tắt: `TEASE_ENABLED=false`.

### Giọng nói (đọc to trong phòng voice)

**Mặc định bot nhỏ CHỈ NÓI trong voice, không đăng chữ ra kênh nào** (`MINI_TEXT_CHAT=true` để đăng thêm chữ như bản cũ). Phòng không có người thật thì im hẳn. Bot chính vẫn đăng chữ bình thường; vì bot nhỏ không còn đăng chữ nên bot chính không đọc được lời bot nhỏ để đáp lại, nó vẫn nói tiếp theo kịch bản của nó.

Mỗi câu bot nhỏ định nói (câu đáp (câu đáp lúc tám chuyện, câu chào cuối, câu trêu cả kênh) được **đọc to bằng giọng nữ dễ thương** ngay trong phòng voice nó đang ngồi (`VOICE_HOME_CHANNEL_ID`) — `tts.js`.

- Dùng **Gemini TTS** (cùng `GEMINI_API_KEY`), giọng mặc định `Leda` (trẻ trung). Gemini lỗi thì thử Google TTS (cần gói `ffmpeg-static`, đã khai báo ở `optionalDependencies`); cả hai lỗi thì chỉ gửi chữ như cũ.
- Chỉ đọc khi phòng treo có **ít nhất 1 người thật** (không tính bot nhỏ, bot chính, bot khác). Phòng chỉ có bot thì im lặng, không tốn quota.
- Tiếng tạo sẵn song song với lúc gửi chữ nên 2 thứ gần như cùng lúc. Câu chào cuối và câu trêu được đợi đọc xong (tối đa ~25s) rồi bot nhỏ mới rời phòng; câu tám chuyện đọc nền, không chặn nhịp 30s.
- Không thêm quyền gì mới: bot nhỏ vốn đã ở trong phòng với quyền Connect; cần thêm quyền **Speak** ở phòng treo.
- ENV tuỳ chọn: `TTS_ENABLED=false` (tắt), `TTS_VOICE` (đổi giọng, vd `Zephyr` sáng, `Achernar` mềm), `TTS_MODEL` (danh sách model, thử lần lượt), `TTS_STYLE` (lời dặn giọng đọc), `TTS_MAX_CHARS` (mặc định 280).
- **Thử giọng ngay:** đặt ENV `TTS_SELFTEST=true` trên service bot nhỏ, deploy, rồi tự vào ngồi phòng treo — bot nhỏ nói 1 câu thử (log báo `🔊 TTS_SELFTEST`). Thử xong xoá biến này.
- Test: `node testTts.js` (có trong `npm test`). Phần phát tiếng thật trong Discord cần nghe thử khi bot nhỏ được gọi lên.

## Cơ chế rời phòng (để biết khi cần gỡ lỗi)

- Bot nhỏ chỉ rời khi bot chính **đã vắng rồi quay lại và ở trong phòng liên tục** `STABLE_MS` (45 giây). Bot chính chưa về thì nó giữ phòng mãi. Mỗi 5 giây nó còn đối chiếu lại voice state của bot chính trong cache (phòng khi lỡ mất sự kiện).
- Phòng hờ: nếu bot nhỏ bị bật nhầm (vd deploy lại) mà bot chính vẫn ở phòng suốt, nó rời sau `STRAY_MS` (10 phút).
- Rời xong nó đăng xuất (hiện offline) nhưng tiến trình vẫn chờ bot chính dừng service qua Railway API (cố ý không tự thoát để Railway khỏi bật lại).
- Không có lệnh, chỉ đọc tin của bot chính ở kênh chat (để AI đáp lại), không mở cổng HTTP.

## Test

`npm test` chạy test logic rời phòng, chat đấu ngai vị và luồng thật của `index.js` với discord.js giả (không cần token/mạng).
# NhatMongMiniBot
