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

## Cơ chế rời phòng (để biết khi cần gỡ lỗi)

- Bot nhỏ chỉ rời khi bot chính **đã vắng rồi quay lại và ở trong phòng liên tục** `STABLE_MS` (45 giây). Bot chính chưa về thì nó giữ phòng mãi.
- Phòng hờ: nếu bot nhỏ bị bật nhầm (vd deploy lại) mà bot chính vẫn ở phòng suốt, nó rời sau `STRAY_MS` (10 phút).
- Rời xong nó đăng xuất (hiện offline) nhưng tiến trình vẫn chờ bot chính dừng service qua Railway API (cố ý không tự thoát để Railway khỏi bật lại).
- Không có lệnh, không đọc tin nhắn, không mở cổng HTTP.

## Test

`npm test` chạy test logic quyết định rời phòng (không cần token/mạng).
# NhatMongMiniBot
