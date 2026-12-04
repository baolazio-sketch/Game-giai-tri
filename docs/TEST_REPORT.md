# TEST REPORT — Kiểm thử & Nghiệm thu

Quy ước trạng thái theo Mục 15.7 Master Brief:
- **PASS:** Đã triển khai và kiểm thử đạt, có bằng chứng.
- **PARTIAL:** Đã triển khai một phần, ghi rõ phần còn thiếu.
- **FAIL:** Chưa đạt hoặc có lỗi.
- **BLOCKED:** Bị chặn bởi giới hạn kỹ thuật/tài nguyên/quyền sử dụng.

---

## Phase 1 — Gameplay Foundation (`games/volleyball/`)
**Ngày kiểm thử:** 2026-12-04  
**Môi trường:** Node.js v22.23.5 (headless physics tests) + Local HTTP Server `8765` + Trình duyệt thật (Desktop 1280×800 & Mobile 390×844)

### 1. Kiểm thử tự động Headless Physics & Syntax (`node`)
| Hạng mục | Lệnh / Cách kiểm thử | Kết quả quan sát | Trạng thái |
| --- | --- | --- | --- |
| Fixed-timestep invariance | `node games/volleyball/tests/physics.test.mjs` (Test 1) | Chạy 2.0s (240 tick `FIXED_DT=1/120`) ở khung 30Hz, 60Hz, 144Hz -> vị trí & vận tốc bóng sai lệch `< 1e-9`. | **PASS** |
| Swept collision tốc độ cao | Test 2 (220 kịch bản bắn ở `BALL_MAX_SPEED = 20.5`) | Bóng không xuyên tường/trần/sàn (`|x|<=8.4-0.5`, `0.5<=y<=10.6-0.5`) và không xuyên qua thân lưới dưới `NET_HEIGHT`. *(Phát hiện & đã sửa bug kẹp sàn sau va chạm người chơi).* | **PASS** |
| Chống đếm trùng va chạm | Test 3 (thả bóng thẳng xuống người chơi) | Đúng 1 sự kiện `ball_hit` trong pha tiếp xúc, tôn trọng `HIT_COOLDOWN = 0.11s`. | **PASS** |
| Điều khiển góc đánh xác định | Test 4 (`down+forward+action` vs `up+action` vs neutral) | Chạy lặp 2 lần ra kết quả bit-identical; `down+forward+action` có `vx` lớn hơn và `vy` nhỏ hơn hẳn `up+action` và chạm thường. | **PASS** |
| Tự thoát kẹt đỉnh lưới | Test 5 (đặt bóng đứng yên tại `x=0, y=NET_HEIGHT+BALL_R`) | Sau 1.5s, bóng tự trượt/thoát khỏi đỉnh lưới (`|x|>0.4` hoặc `speed>1.0`). | **PASS** |
| Ghi điểm 5/10/15, Pause & Practice | Test 6a, 6b, 6c | Ghi điểm kết thúc đúng ở 5, 10, 15; `setPaused(true)` đóng băng hoàn toàn bóng/người; Practice Mode nảy bóng liên tục không kết thúc trận. | **PASS** |
| Cú pháp toàn bộ JS modules | `node --check` cho mọi `.js` trong `games/volleyball/js/` | Exit code 0, không lỗi cú pháp. | **PASS** |
| Toàn vẹn `Tháp Bánh 3D` | `diff -q <(git show efb5c18:index.html) games/thap-banh-3d/index.html` | Exit code 0, giữ nguyên 100% byte so với bản gốc. | **PASS** |

### 2. Kiểm thử trình duyệt thực tế (`http://localhost:8765`)
| Hạng mục | Thao tác thực tế | Kết quả quan sát | Trạng thái |
| --- | --- | --- | --- |
| Tải Hub & vào Volleyball | Mở `/` -> bấm card `Arcade Volleyball 3D` -> `/games/volleyball/` | Menu chế độ `#menu-overlay` hiển thị 3 chế độ, mục tiêu 5/10/15, nút `← Về Menu chính` lộ rõ không bị che; 0 console error, các module ES6 tải `200`/`304`. | **PASS** |
| Practice Mode & Thả bóng | Chọn `🎯 Luyện tập` -> `BẮT ĐẦU` -> bấm `A/D/W/Space`, đợi bóng chạm cát, bấm `🏐 Thả bóng` | Rally tăng (`Rally: 2`), bóng nảy sàn không kết thúc trận, nút `🏐 Thả bóng` đặt lại bóng & reset Rally về 0; 0 console error. | **PASS** |
| Ghi điểm 2P & tách vị trí giao | Chọn `👥 2P Cùng Máy` (5 điểm) -> đứng yên không bấm phím | Bóng rơi trước mặt P1 xuống sàn cát bên trái và tự động cộng điểm thành `0 : 1` rồi qua `1 : 1` ở lượt sau; 0 console error. | **PASS** |
| Chế độ 1P vs Máy | Chọn `🤖 1P vs Máy` -> `BẮT ĐẦU` -> quan sát 1.5s | Cảnh 3D & HUD `1P vs AI • Mục tiêu 5 điểm` chạy ổn định, 0 console error. | **PASS** |
| Tạm dừng / Tiếp tục / Đổi chế độ | Bấm `⏸ Tạm dừng` -> `TIẾP TỤC` -> `⏸ Tạm dừng` -> `⚙️ Đổi chế độ`; thử phím `p`, `Escape` | Nút `⏸ Tạm dừng`, `TIẾP TỤC`, `⚙️ Đổi chế độ` và phím `p` mở/đóng Pause hoạt động tốt. *Ghi chú môi trường:* trong sandbox `webview_browser`, `page.keyboard.press('Escape')` đóng được Pause khi đã mở nhưng không tự kích mở Pause từ trạng thái chơi do shim phím của webview không truyền tên `'Escape'`/`'KeyP'` về handler (trong khi ký tự `'p'` kích mở/đóng bình thường). | **PARTIAL** |
| Mobile Portrait (390×844) | Kiểm tra ở `390×844`, bật nút cảm ứng (`🎮`) | Topbar nằm gọn **1 hàng** (`height: 33px`) phía trên `#score-group` (`y: 50`, cách 7px, không đè chữ); khung 3D hiện đủ 2 đường biên trắng và 2 nhân vật; cát trải kín nền sau 5 nút cảm ứng không chồng chéo (`◀`, `▶`, `▲ NHẢY`, `▼ XUỐNG`, `⚡ ĐÁNH`); 0 tràn ngang, 0 console error. *(Ghi chú nhỏ cho Phase 2/6: chuỗi `"Rally: 0 : Kỷ lục: 0"` xuống 2 dòng ở màn 390px, vẫn đọc rõ và không che thành phần khác).* | **PASS** |
| Quay về Arcade Hub | Bấm `← Về Menu chính` | Trở về đúng `http://localhost:8765/` hiển thị đủ 2 card game, 0 console error. | **PASS** |

---

## Phase 0.5 — Chuẩn hóa Arcade Hub, Backup & Cô lập Game
**Ngày kiểm thử:** 2026-12-04  
**Môi trường:** Local HTTP Server (`python3 -m http.server 8765`) + Trình duyệt thật (Desktop 1280×800 & Mobile 390×844) + CLI

| Hạng mục | Cách kiểm thử | Kết quả quan sát | Trạng thái |
| --- | --- | --- | --- |
| Toàn vẹn byte `Tháp Bánh 3D` | `diff -q <(git show efb5c18:index.html) games/thap-banh-3d/index.html` | Exit code 0, trùng khớp 100% từng byte với bản gốc `efb5c18`. | **PASS** |
| Git backup tags | `git tag -n` | Đã tạo `backup/thap-banh-original` (`efb5c18`) và `backup/pre-arcade-refactor` (`a100821`). | **PASS** |
| Đường dẫn tương đối GitHub Pages | `rg -n '(href\|src)="/'` trên toàn bộ file Hub & redirect | Không có đường dẫn root-absolute `/...`; có `.nojekyll` ở gốc repo. | **PASS** |
| Kiểm tra cú pháp JS | `node --check hub/games-registry.js`, `hub/hub.js`, parse `<script>` của `games/volleyball/index.html` | Exit code 0, không lỗi cú pháp. | **PASS** |
| Menu chính Desktop (1280×800) | Mở `http://localhost:8765/` trên trình duyệt | 2 card đồng đều (`500×401.84px`) hiển thị ngang, thumbnail SVG sắc nét (`thap-banh-3d.svg`, `volleyball.svg`), mô tả 1 dòng rõ ràng, 0 console error. | **PASS** |
| Menu chính Mobile (390×844) | Mở `http://localhost:8765/` ở viewport `390×844` | 2 card xếp dọc gọn (`343×299.72px`), không tràn ngang (`375px` nội dung trong viewport), không mất chữ, 0 console error. | **PASS** |
| Gameplay `Tháp Bánh 3D` | Bấm card `Tháp Bánh 3D` -> `/games/thap-banh-3d/`, bấm `CHƠI`, click thả bánh | Canvas WebGL `1280×800` dựng tiệm bánh ấm áp, thả bánh có vật lý rơi, va chạm nghiêng đổ và hiệu ứng bắn kem bình thường; 0 console error. | **PASS** |
| Redirect URL cũ | Truy cập `/thap-banh-3d/`, `/Thap_Banh_3D.html`, `/bong-chuyen-chibi/` | Đều chuyển hướng chính xác về `/games/thap-banh-3d/` và `/games/volleyball/`, không bị vòng lặp redirect, 0 console error. | **PASS** |
| Nút quay lại Menu từ Volleyball | Trong `/games/volleyball/`, kiểm tra nút `← Menu Game` (`href="../../"`) | Đã được thay thế ở Phase 1 bằng nút `← Về Menu chính` hiển thị trực tiếp cả trong `#menu-overlay`. | **PASS** |
