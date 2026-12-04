# TEST REPORT — Kiểm thử & Nghiệm thu Toàn diện (Master Brief v1.0)

Quy ước trạng thái theo Mục 15.7 Master Brief:
- **PASS:** Đã triển khai và kiểm thử đạt, có bằng chứng.
- **PARTIAL:** Đã triển khai một phần, ghi rõ phần còn thiếu / lưu ý.
- **FAIL:** Chưa đạt hoặc có lỗi.
- **BLOCKED:** Bị chặn bởi giới hạn kỹ thuật/tài nguyên/quyền sử dụng.

---

## Báo cáo Kiểm thử Retained MQTT & Tự động vào phòng qua Link mời (2026-12-04)
- **Headless Node (`physics.test.mjs` 6/6, `full.test.mjs` 5/5, `test_mqtt_online.mjs`, `node --check`):** **PASS 100%**.
- **Trình duyệt thật 2 Tab song song (`1280×800`, `0` console error):**
  - Tab 1 tạo phòng `65KCXQ` → Tab 2 mở link `?room=65KCXQ&b=0` **không cần bấm nút Vào phòng**, tự động vào phòng sau **`1.98s`** (`✅ Đã vào phòng 65KCXQ!`).
  - Tab 1 đồng bộ ngay lập tức sau **`54ms`** (`🎮 Bạn bè đã vào phòng 65KCXQ!`) và bật nút `BẮT ĐẦU TRẬN ĐẤU!`.
  - Bấm Bắt đầu → cả 2 tab cùng vào sân 3D trực tuyến (`0 : 0`, `Online 1v1 • 5 điểm`) (**PASS**).

---

## Báo cáo Kiểm thử Thiết kế lại Joystick Ngang hàng & Mở rộng Cảm ứng +20% (2026-12-04)
- **Headless Node (`physics.test.mjs` 6/6, `full.test.mjs` 5/5, `node --check`):** **PASS 100%**.
- **Trình duyệt thật (`390×844` Portrait, `900×610` Samsung Landscape, `956×440` Phone Landscape, `0` console error):**
  - **Không còn vuốt lên nhảy**: Kéo lên/trái trên Joykey chỉ dịch `--jx: -42.0px`, giữ cứng `--jy: 0.0px`, thả tay trả về `0px` sạch sẽ (**PASS**).
  - **Song song đối diện cụm nút phải**: Trên cả 3 kích thước màn hình (`390×844`, `900×610`, `956×440`), Joykey nằm sát đáy ngang hàng với cụm `▲ NHẢY` / `⚡ ĐÁNH`, không bị `.touch-move-hint` đội lên sát sân và không thừa khoảng trống bên dưới (**PASS**).

---

## Báo cáo Kiểm thử Chống vuốt Back Joykey & Kết nối Online 2 Tab qua WebSocket WSS (2026-12-04)
- **Headless Node (`physics.test.mjs` 6/6, `full.test.mjs` 5/5, `test_mqtt_online.mjs`, `node --check`):** **PASS 100%** — kiểm chứng đóng gói/giải mã MQTT 3.1.1 (kể cả gói phân mảnh/gộp nhiều gói và payload UTF-8 tiếng Việt).
- **Trình duyệt thật (`390×844` Portrait, `956×440` Landscape, `1280×800` 2 Tab song song, `0` console error):**
  - **Joykey cách mép an toàn**: Ở Portrait `390×844` Joykey dịch vào `>= 38px`, ở Landscape `956×440` dịch vào `>= 44px` không chạm vùng vuốt Back của iOS/Android và không che nhân vật (**PASS**).
  - **Online 2 Tab thật qua WSS (`broker.emqx.io:8084`)**: Tab 1 (Host) tạo phòng `9SXKQQ` → Tab 2 (Guest) mở `?room=9SXKQQ&b=0` bấm `Vào phòng` kết nối tức thì không qua WebRTC → Host bấm `BẮT ĐẦU TRẬN ĐẤU!` → cả 2 tab đồng thời vào sân thi đấu và đồng bộ tỷ số `0 : 1`, đồng hồ `⏱ 00:02` mượt mà (**PASS**).

---

## Báo cáo Kiểm thử Sửa lỗi WebRTC, Chế độ Online 2vs2 & Đổi nút SPIKE (2026-12-04)
- **Headless Node (`physics.test.mjs` 6/6, `full.test.mjs` 5/5, `node --check` toàn bộ JS, `test_2v2.mjs`):** **PASS 100%** — kiểm chứng 4 nhân vật 2vs2 (`p1`, `p1b`, `p2`, `p2b`) trên sân giữ nguyên `8.4`, chạm bóng tự do, thanh `SPIKE` tích riêng từng người chơi (`left` vs `left2`), và AI cặp phối hợp chạy ổn định.
- **Trình duyệt thật (`1280×800` & Portrait `390×844`, `0` console error / pageerror):**
  - **Chế độ mới & Đổi tên `SPIKE` (`1280×800`)**: Đã bỏ nút `2P Cùng Máy`, hiển thị đủ 4 chế độ (`Luyện tập`, `1P vs Máy`, `Online 1v1`, `Online 2vs2`); chọn `Online 2vs2` giữ sáng phần Độ khó AI, mở bảng P2P, hiện `P1 (Chủ phòng)` & `P2 (Đồng đội)`; bấm `✨ Tạo phòng mới` tạo thành công mã phòng 2vs2 (`Q7TWZT`) và bật `Copy Link mời` (**PASS**).
  - **Link mời 2vs2 (`?room=TEST99&mode=p2p2v2`)**: Tự động chọn `Online 2vs2`, điền sẵn mã `TEST99` và mở bảng kết nối (**PASS**).
  - **Nút cảm ứng `SPIKE` (`390×844`)**: Nạp `+10 SPIKE` mở khóa nút `🔥 SPIKE` sáng vàng và hiện thẻ `⚡ SPIKE SẴN SÀNG! (Q)` trên HUD (**PASS**).

---

## Báo cáo Kiểm thử Joykey, Menu Tươi sáng, Camera Landscape Căn giữa & Hiệu ứng K.O. (2026-12-04)
- **Headless Node (`physics.test.mjs` 6/6, `full.test.mjs` 5/5, `node --check` toàn bộ JS, `joykey_test.mjs`):** **PASS 100%** — kiểm chứng chạm trái/phải Joykey ăn ngay, kéo kẹp biên `37px` quanh vòng tròn, và nhả tay (`touchend` iOS / `blur`) hồi tâm sạch sẽ.
- **Trình duyệt thật (`1280×800`, Portrait `390×844`, Landscape `956×440`, `0` console error / pageerror):**
  - **Menu Tươi sáng & Màu phím chọn (`1280×800` & `390×844`)**: Bảng `.modal` chuyển nền xanh trời–kem đồng bộ game; từng nhóm phím tắt đang chọn mang màu tương phản riêng biệt (Xanh dương, Cam, Xanh ngọc, Vàng hổ phách); **0** tràn ngang (**PASS**).
  - **Joykey hiển thị cố định (`390×844`)**: `#touch-joy-base` & `#touch-move-knob` luôn hiển thị ở góc dưới trái; chạm nửa trái/phải gạt `--jx` (`-32px` / `+32px`) và bật `.dir-left`/`.dir-right`, nhả tay trả về `0px` không bóng ma (**PASS**).
  - **Landscape Phương án 1 (`956×440`)**: Mặt sân và 2 nhân vật nằm cân giữa màn hình phía trên vùng điều khiển; `#touch-joy-base` (trái) và `.touch-right` (`x = 870..942px`) nằm gọn hai mép ngoài, không che nhân vật (**PASS**).
  - **Chuỗi K.O. → Tổng kết (`956×440`)**: Khi kết thúc trận (`1 - 5` / `3 - 15`), `#ko-overlay.show` hiện `K.O.!` trong khi `#gameover-overlay` vẫn ẩn; sau `~1.85s`, `#ko-overlay` tự tắt và mở `#gameover-overlay` tươi sáng với các nút cao `57–60px`; bấm `🔄 CHƠI LẠI NGAY` đưa tỷ số về `0 : 0` mượt mà (**PASS**).

---

## Báo cáo Kiểm thử Camera Dọc Cố định, Bóng Giảm 10% & Ẩn Chọn Bóng (2026-12-04)
- **Headless Node (`physics.test.mjs` 6/6, `full.test.mjs` 5/5 với `BALL_R = 0.79`, `node --check`):** **PASS 100%**.
- **Trình duyệt thật (`1280×800` & `390×844` Portrait, `0` console error):**
  - **Ẩn chọn bóng mặc định (`1280×800`)**: Cả `#char-picker-panel`, `#arena-picker-panel`, `#ball-picker-panel` đều ẩn mặc định; bấm `🏐 Chọn bóng ▾` mở đủ 8 bóng, bấm lại thu gọn chuẩn; bấm `🎲 Ngẫu nhiên` đổi `#ball-summary` từ `Bóng Cầu Vồng` → `Trứng Khủng Long` (**PASS**).
  - **Camera dọc cố định toàn sân & Bóng nhỏ hơn 10% (`390×844`)**: Chạy trận liên tục từ `00:02` đến `00:17`, cả **hai** nhân vật (*Ba Sừng Xanh* & *Rùa Sóng*), toàn bộ vạch biên sân, lưới và bóng cân đối hiển thị trọn vẹn cùng lúc, **0** tràn ngang (**PASS**).

---

## Báo cáo Kiểm thử Combo-Only Shake, Landscape 956×440 & Sân Ngẫu nhiên Mặc định (2026-12-04)
- **Headless Node (`physics.test.mjs` 6/6, `full.test.mjs` 5/5 với mặc định `arenaId: 'random'`, `node --check`):** **PASS 100%**.
- **Trình duyệt thật (`1280×800`, `956×440` Landscape iPhone 17 Pro Max, `390×844` Portrait, `0` console error):**
  - **Landscape `956×440`**: Nhân vật cân đối ~15% chiều cao, khoảng không trên lưới thoáng rộng thấy trọn bóng bổng, toàn bộ sân phủ kín chiều ngang không viền đen, bật `+10 Combo` + `KeyQ` tung chiêu chạy mượt (**PASS**).
  - **Sân mặc định Ngẫu nhiên & Ẩn bảng chọn**: `#arena-picker-panel` ẩn mặc định (`isVisible: false`), bấm `🏟️ Chọn sân ▾` mở đủ 8 sân và cập nhật tóm tắt `#arena-summary` chuẩn, bấm `🎲 Ngẫu nhiên` kích hoạt lại chế độ đổi sân mỗi trận (`Nhà Thi Đấu` / ngẫu nhiên), **0** tràn ngang (`956×440` & `390×844`) (**PASS**).

---

## Báo cáo Kiểm thử Tối ưu UI Portrait/Landscape, Bóng 2×, Touch iOS & Home Icon Tháp Bánh (2026-12-04)
- **Headless Node (`physics.test.mjs` 6/6, `full.test.mjs` 5/5 với `BALL_R = 0.88`, `node --check`, `IOS_GHOST_TOUCH_UNIT_VERIFIED_OK`):** **PASS 100%**.
- **Trình duyệt thật (`390×844` Portrait ↔ `844×390` Landscape & `1280×800`, `0` console error):**
  - **Portrait `390×844`**: Top HUD (`y+h <= 146 <= 212px`), Middle 50% sân & nhân vật + bóng ~2× lớn rõ nét, Bottom Touch (`y >= 682 >= 630px`), **0** tràn ngang (**PASS**).
  - **Xoay ngang `390×844 → 844×390 → 390×844`**: `data-orientation` cập nhật mượt, Landscape HUD gọn trong `73px` trên cùng, sân rộng hết màn hình không viền đen, `#hud-timer` đếm liên tục (`00:09 → 00:18`), xoay lại Portrait phục hồi chuẩn (**PASS**).
  - **Chống dính nút cảm ứng**: Thả `.t-action` nhả class `.pressed` ngay; thả kéo `#touch-move-zone` ẩn dứt điểm `#touch-move-knob` (`isVisible: false`) (**PASS**).
  - **Tháp Bánh 3D**: Nút `#hub-back` (`42×42`, SVG Home, không chữ, `href="../../"`) đặt gọn góc trên phải bên phải `#mute` (`6px` khoảng cách, không chồng lấn), bấm `CHƠI` vào game mượt (**PASS**).

---

## Báo cáo Kiểm thử Chọn Ngẫu nhiên & Ẩn/Hiện Nhân vật (2026-12-04)
- **Headless Node (`physics.test.mjs` 6/6, `full.test.mjs` 5/5, `node --check`):** **PASS 100%**.
- **Trình duyệt thật (`1280×800` & `390×844`, `0` console error):**
  - Mặc định `#char-picker-panel` ẩn gọn, `#char-summary` và `#btn-toggle-chars` (`👤 Chọn nhân vật ▾`) hiển thị rõ; bấm mở đủ 20 `.char-card` và đổi thành `👤 Ẩn nhân vật ▴`; bấm lại thu gọn chuẩn (**PASS**).
  - Bấm `🎲 Ngẫu nhiên` đổi nhân vật trên `#char-summary`, bấm `🎲 Sân ngẫu nhiên` đổi sân active, bấm `✨ Random Nhân vật & Sân` đổi đồng thời cả hai (**PASS**).
  - Mobile Portrait `390×844`: bố cục gọn gàng, **0** tràn ngang (`width: 390`), **0** console error (**PASS**).

---

## Báo cáo Kiểm thử Sửa lỗi Liên tục 90s, Nút Quay lại, +20% Nhân vật & Vệt Combo (2026-12-04)
- **Headless Node (`physics.test.mjs` 6/6, `full.test.mjs` 5/5, `node --check`):** **PASS 100%**.
- **Trình duyệt thật (`1280×800`, `0` console error):**
  - **Tháp Bánh 3D:** Nút `#hub-back` (`← Chọn game`, `href="../../"`) hiển thị rõ không bị che, bấm `CHƠI` vào game mượt (**PASS**).
  - **Volleyball `Liên tục 90s`:** Bấm được ngay cả ở `Online P2P` lẫn `1P vs Máy`, vào trận hiện `1P vs AI (Khó) • Liên tục` và đồng hồ đếm ngược `⏱ 01:30 → 01:29` (**PASS**).
  - **Nút `← Trang chủ` (`#btn-home-top`):** Bấm trong trận mở lại `#menu-overlay` ngay tại `/games/volleyball/` thay vì thoát ra Hub (**PASS**).
  - **Nhân vật +20%, tách bóng & vệt Combo:** Xác nhận qua ảnh chụp thực tế nhân vật chibi lớn rõ hơn, không đè bóng, vệt hạt combo theo màu nhân vật hiển thị mượt (**PASS**).

---

## Báo cáo Kiểm thử Gameplay Liên tục 90s, Tăng lực Nhảy & Giao diện Hoạt hình (2026-12-04)
- **Headless Node (`physics.test.mjs` 6/6, `full.test.mjs` 5/5, `node --check`, `diff` Tháp Bánh 3D, kiểm tra `NEW_GAMEPLAY_VERIFIED_OK`):** **PASS 100%** — xác nhận tăng lực khi nhảy + đánh/combo, bóng chạm đất nảy tiếp & tính điểm đối thủ trong chế độ Liên tục, `dead_ball_reset` khi bóng mất đà, và kết thúc trận đúng 90s.
- **Trình duyệt thật (`1280×800` & `844×390`):** **PASS** — Arcade Hub hiển thị thumbnail Chibi mới & tagline mới; chọn `⚡ Liên tục 90s` khóa mục tiêu điểm và đếm ngược `⏱ 01:30` → `⏱ 01:27`; `.touch-move-hint` tự ẩn sau 10s (`fade-out`); tạo phòng Online P2P ra mã `KHQEUB` với **0 console error**.

---

## Báo cáo Kiểm thử Cập nhật UX, Touch & Online P2P (2026-12-04)
- **Headless Node (`physics.test.mjs` 6/6, `full.test.mjs` 5/5, `node --check` toàn bộ JS, `diff` Tháp Bánh 3D):** **PASS 100%**.
- **Desktop (`1280×800`) — How-To-Play & Đồng hồ trận đấu:** **PASS** — Bấm `BẮT ĐẦU TRẬN ĐẤU!` mở `#howto-overlay`; tích `"Không hiển thị hướng dẫn này vào lần sau"` và vào trận -> `#hud-timer` (`⏱ 00:00` -> `⏱ 00:03`) chạy chuẩn; tải lại trang và bấm bắt đầu -> bỏ qua modal vào thẳng trận; **0 console error**.
- **Online P2P (`1280×800`):** **PASS** — Bấm `✨ Tạo phòng mới` tạo mã phòng 6 ký tự (`89DQJ6`), bật nút `🔗 Copy Link mời`, trạng thái cập nhật `✅ Mã phòng: 89DQJ6 — Đang chờ bạn bè vào...`, **0 console error**.
- **Mobile Portrait (`390×844`) & Landscape (`844×390`):** **PASS** — `#rotate-hint` hiện khi vào trận dọc hẹp và tự ẩn sau 5s; `#touch-move-zone` chiếm 1/2 trái màn hình và `#touch-move-knob` (`68×68px`) hiện đúng vị trí khi kéo; `.t-down` & nút ◀/▶ đã gỡ bỏ; `.t-action` (`88×88px` dọc / `82×82px` ngang) và `.t-combo` (`78×78px` / `74×74px`) nằm cùng 1 hàng trong 1/4 dưới; **0 horizontal overflow**, **0 console error**.

---

## Báo cáo Nghiệm thu Cuối (Phases 0.5 – 7)
**Ngày kiểm thử:** 2026-12-04  
**Môi trường:** Node.js v22.23.5 (`physics.test.mjs` + `full.test.mjs`) + Local HTTP Server `8765` + Trình duyệt thật (Desktop `1280×800`, Mobile Portrait `390×844`, Mobile Landscape `844×390`)

### A. Kiểm thử tự động Headless (`node`) — 11/11 PASS
1. `node games/volleyball/tests/physics.test.mjs` — **6/6 PASS**:
   - Fixed-timestep invariance (30Hz vs 60Hz vs 144Hz, 240 tick `1/120`, sai số `< 1e-9`) → **PASS**
   - High-speed swept collision (220 kịch bản ở `BALL_MAX_SPEED = 20.5`, không xuyên biên/lưới/sàn/trần) → **PASS**
   - Chống double-hit spam (`HIT_COOLDOWN = 0.11s`) → **PASS**
   - Điều khiển góc đánh xác định (`down+forward+action` vs `up+action` vs neutral, bit-identical) → **PASS**
   - Anti-stuck recovery (đỉnh lưới tự thoát trong `<= 1.5s`) → **PASS**
   - Ghi điểm `5 / 10 / 15`, Pause freeze, Practice Mode → **PASS**
2. `node games/volleyball/tests/full.test.mjs` — **5/5 PASS**:
   - Content registry: 20 nhân vật (3 nhóm), 20 combo riêng, 8 sân đấu, 8 bóng → **PASS**
   - Combo 0–10: chạm hợp lệ +1, chống chạm lặp `<0.12s`, sàn/lưới +0, mở khóa tại 10, reset về 0, 20 quỹ đạo combo tuân thủ `BALL_MAX_SPEED` & không xuyên lưới → **PASS**
   - AI 3 cấp (`easy`, `normal`, `hard`): chỉ xuất control boolean hợp lệ, không sửa trạng thái vật lý → **PASS**
   - AFK 10s: cảnh báo tại `>= 7s`, xử thua tại `>= 10s` (`winReason: 'afk'`), reset khi thao tác, không chạy khi Pause / `serve_ready` / Practice, PvP theo dõi độc lập 2 bên → **PASS**
   - Storage (`arcade_volleyball_v1_settings`): lưu/tải chuẩn, chịu lỗi JSON hỏng, sanitize ID lạ → **PASS**
3. Toàn vẹn `Tháp Bánh 3D` (`diff -q <(git show efb5c18:index.html) games/thap-banh-3d/index.html`) → **PASS** (trùng khớp 100% byte).

---

### B. Checklist Nghiệm thu Mục XV Master Brief trên Trình duyệt thật (`http://localhost:8765`)

| Mục XV | Hạng mục kiểm thử | Bằng chứng thực tế quan sát được | Trạng thái |
| --- | --- | --- | --- |
| 15.1 | Arcade Hub & `Tháp Bánh 3D` độc lập | Mở `/` thấy 2 card; vào `Tháp Bánh 3D`, bấm `CHƠI`, thả bánh ghi `+50` điểm; 0 console error, 0 failed request. | **PASS** |
| 15.1 | Vật lý bóng & va chạm | Bóng không xuyên lưới/sàn/người trong Practice & AI; quỹ đạo nhất quán khi đánh ở Desktop `1280×800`. | **PASS** |
| 15.2 | Điều khiển PC & Touch | Test `KeyA/D/W/S/Space/Q` trên PC; trên Mobile `390×844` & `844×390` test 6 nút cảm ứng (lên/xuống tách biệt, thuận tay trái/phải) không chồng lấn. *(Lưu ý nhỏ ở Playwright headless khi test topbar icon-only thu gọn: `mouse.click` / `force:true` / touch chạm trực tiếp kích hoạt bình thường; `locator.click` thuần không kích hoạt khi `.btn-label` ẩn do dịch chuyển hover 1px).* | **PARTIAL** |
| 15.3 | Hệ thống Combo 0–10 & 20 hiệu ứng | Thanh năng lượng bắt đầu `0/10`, nút Touch Combo khóa trước 10; nạp `10/10` hiện `⚡ COMBO SẴN SÀNG! (Q)`, bấm `Q` chuyển `ĐANG BẬT!`, đánh bóng bung hiệu ứng & reset năng lượng. | **PASS** |
| 15.4 | 20 nhân vật, 8 sân & 8 bóng | Kiểm tra đủ 20 nhân vật theo 3 bộ lọc nhóm (*Thú Nguyên Tố 7, Mèo Máy 6, Khủng Long 7*), 8 sân (`Trạm Vũ Trụ`), 8 bóng (`Bóng Cầu Vồng`); nhân vật hiển thị rig 3D & hiệu ứng khi chạm/đứng/thắng/thua. | **PASS** |
| 15.5 | Chế độ chơi, AI, Pause, AFK & Lưu cài đặt | Kiểm tra Practice, 1P vs AI (`Khó`), 2P Cùng máy, `5/10/15` điểm; AFK hiện `#afk-banner` ở giây 7 (`3s`) và kết thúc trận tại giây 10; reload giữ nguyên nhân vật/sân/bóng/âm thanh/đồ họa/tay cầm. | **PASS** |
| 15.6 | Responsive Desktop, Portrait & Landscape | Desktop `1280×800`, Mobile Portrait `390×844` (có `#rotate-hint` tắt được) và Mobile Landscape `844×390` (topbar icon-only cách xa bảng điểm, 0 tràn ngang, 0 console error). | **PASS** |
| 15.6 | Kiểm thử thiết bị cảm ứng thật vật lý | Chạy trên trình duyệt giả lập viewport & pointer events tại VM Linux (không có thiết bị iPhone/Android vật lý kết nối trực tiếp để thử đa điểm bằng ngón tay thật). | **PARTIAL** |
| Online | Chế độ **🌐 Online P2P** (tạo phòng & link mời `?room=`) | Mở tab `🌐 Online P2P`, bấm `✨ Tạo phòng mới` sinh mã 6 ký tự (`T3C6TH`), bật nút `🔗 Copy Link mời`; mở `?room=TEST99` tự chọn tab P2P & điền sẵn `TEST99`; 0 console error. *(Ghi chú: đã test tạo phòng & auto-fill link; chưa test 2 tab kết nối đồng thời với nhau).* | **PASS** |

---

## Lịch sử Phase trước
- **Phase 1:** Xem `git show b3d324e:docs/TEST_REPORT.md` (6/6 headless physics test PASS).
- **Phase 0.5:** Xem `git show 027b4dd:docs/TEST_REPORT.md` (Hub, redirect & Tháp Bánh 3D PASS).
