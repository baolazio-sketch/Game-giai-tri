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
| Dựng lại UI Volleyball | Antigravity đã làm | Chủ dự án **chưa hài lòng**, cần hỏi rõ muốn đổi gì |

(`js/...` nằm trong `games/volleyball/`)

## Việc tiếp theo
1. Thử máy thật: tạo phòng, sang app khác ~15s, quay lại, bạn vào bằng mã.
2. Lấy số ping của cả hai máy khi đang đấu.
3. Nếu ping ổn mà vẫn giật: thêm nội suy (interpolation) phía client. Server gửi 30 lần/giây, chưa thấy code làm mượt.
4. Hỏi chủ dự án về UI.

## Kiểm tra trước khi đẩy code
`cd server && npm ci`, rồi trong `games/volleyball` chạy từng file `node tests/*.test.mjs` (lần gần nhất: đạt hết). Giữ nguyên `physics.js`, `match.js`.
