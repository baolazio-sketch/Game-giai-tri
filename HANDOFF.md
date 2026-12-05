# HANDOFF – Volleyball online (05/12/2026)

> **Antigravity: `git pull` nhánh `main` mới nhất trước khi sửa.** Chủ dự án không biết code, hãy giải thích bằng tiếng Việt đơn giản.

## Hạ tầng
- Game: https://baolazio-sketch.github.io/Game-giai-tri/ (nhánh `main`)
- Server: Colyseus trên Render `Game-giai-tri-1` (Singapore, Free), https://game-giai-tri-1.onrender.com, deploy từ nhánh `colyseus-server`
- PR #1 đã merge vào `main`
- Sửa `server/` thì phải đưa lên cả `colyseus-server` và `main`

## Yêu cầu và cách xử lý
| Yêu cầu | Xử lý | Trạng thái |
|---|---|---|
| Online lag (bạn chơi iOS) | Chuyển sang server Colyseus | 1v1 chạy được, đỡ lag nhưng vẫn còn |
| Báo "Không tìm thấy phòng" | Tái hiện được: chủ phòng rớt mạng là server xoá phòng. Giữ chỗ 60s (`server/VolleyballRoom.js`), client tự nối lại (`js/engine/online.js`), đang đấu thì tạm dừng | Test mô phỏng đạt, **chưa thử máy thật** |
| Hiện ping để tìm nguyên nhân lag | Ô ping hiện tại / cao nhất ~30s (`js/main.js`) | **Chưa xem trên điện thoại** |
| Chế độ liên tục 90s: bóng rơi sân mình hiện -1 đỏ, sân đối phương +1 xanh | `js/render/renderer.js`, `css/style.css`. Chỉ đổi hiển thị, cách tính điểm giữ nguyên | **Chưa xem trên điện thoại** |
| Một phòng cố định BAONGO, không random mã | `FIXED_ROOM_CODE` (`js/config.js`), `enterRoom` (`js/engine/online.js`): ai vào trước làm chủ phòng. Ẩn ô nhập mã | Test đạt |
| Chủ dự án chưa yêu cầu public game | Chưa đổi gì. Repo và GitHub Pages **vẫn công khai** | Hỏi lại trước khi quảng bá hoặc đổi quyền |
| Nút bấm sát nhau trên iPhone 16 Pro | Đặt chéo: ĐÁNH cao, to hơn (cuối `css/style.css`). Chủ dự án đã duyệt ảnh mẫu | **Chưa thử máy thật** |
| 2vs2: đồng đội không đè lên nhau | `resolveTeammateCollision` (`js/engine/physics.js`), AI đổi vai theo vị trí (`js/engine/ai.js`) | Test đạt |
| 2vs2 AI "chưa hoạt động" | Thử 2 trình duyệt giả lập: AI di chuyển, đánh bóng bình thường. Chưa tái hiện được lỗi | Hỏi lại triệu chứng nếu còn |
| Không biết ai là chủ phòng / ai bắt đầu | Đã gợi ý: cả hai bấm SẴN SÀNG rồi tự bắt đầu | **Chờ chủ dự án chọn** |
| Dựng lại UI Volleyball | Antigravity đã làm | Chủ dự án **chưa hài lòng**, cần hỏi rõ muốn đổi gì |

(`js/...` nằm trong `games/volleyball/`)

## Việc tiếp theo
1. Thử máy thật bằng link: https://baolazio-sketch.github.io/Game-giai-tri/games/volleyball/?room=BAONGO (thử cả sang app khác ~15s rồi quay lại).
2. Lấy số ping của cả hai máy khi đang đấu.
3. Nếu ping ổn mà vẫn giật: thêm nội suy (interpolation) phía client. Server gửi 30 lần/giây, chưa thấy code làm mượt.
4. Hỏi chủ dự án về UI.

## Kiểm tra trước khi đẩy code
`cd server && npm ci`, rồi trong `games/volleyball` chạy từng file `node tests/*.test.mjs` (lần gần nhất: đạt hết). `physics.js`, `ai.js` dùng chung với server: sửa thì đưa lên cả hai nhánh. Nếu chỉ đổi trong `games/`, Render có vẻ không tự deploy: đổi một dòng trong `server/` trên `colyseus-server` (hoặc Manual Deploy), rồi thử lại trên bản thật.
