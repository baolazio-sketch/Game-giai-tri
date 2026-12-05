# CHANGELOG — Tạp Hóa Game Linh Tinh (Arcade Hub)

Tài liệu ghi nhận lịch sử thay đổi theo từng giai đoạn phát triển.

---

## [Online Guest Lag Fix — Client Prediction, 20Hz Compact Snapshots & Bitmask Input] — 2026-12-04
### Thay đổi
- **Xử lý dứt điểm lỗi lag ở máy người được mời (Guest) trong [main.js](file:///home/antigravity/baolazio-sketch/Game-giai-tri/games/volleyball/js/main.js)**:
  - **Dự đoán cục bộ 120Hz (`stepGuestPrediction`)**: Máy Guest tự mô phỏng mượt quỹ đạo bóng (trọng lực + bật biên) và phản hồi tức thì `0ms` cho nhân vật của chính mình ngay khi bấm Joykey/Nhảy, đồng thời nội suy mượt (`reconcilePlayer`) theo gói tin chuẩn từ Host thay vì đóng băng rồi giật hình.
  - **Nén gói tin nhỏ hơn ~80% & chống nghẽn hàng đợi TCP/MQTT**: Nén snapshot dạng mảng rút gọn làm tròn 2 chữ số thập phân kèm số thứ tự `seq` (tự bỏ gói cũ đến trễ), giảm tần suất gửi của Host xuống **20Hz** (`50ms`), và đổi input của Guest sang **bitmask 1 số nguyên (`0..63`) chỉ gửi khi đổi phím** (+ keepalive `10Hz`).
  - **Giảm tải DOM trên điện thoại Guest**: Giới hạn cập nhật HUD trên máy Guest ở `10Hz` (chỉ cập nhật tức thì khi có điểm/đổi pha) thay vì vẽ lại DOM mỗi gói tin mạng.

---

## [Retained Room Handshake, Mobile Tab-Wake Reconnect & Auto-Join] — 2026-12-04
### Thay đổi
- **Khắc phục triệt để lỗi không tìm thấy phòng khi đổi app gửi link trên điện thoại (`js/engine/online.js`, `js/main.js`)**:
  - Sử dụng **MQTT Retained Messages (`0x31`)** cho trạng thái phòng của chủ phòng (`av3d/v2/<ROOM>/host`) và tín hiệu vào phòng của bạn bè (`av3d/v2/<ROOM>/guest`). Nhờ vậy, kể cả khi chủ phòng vừa bấm *Copy Link* rồi chuyển sang Zalo/Messenger làm trình duyệt tạm ngủ tab, bạn bè mở link vẫn thấy phòng và vào ngay trong `< 2 giây`.
  - Bổ sung **ép kết nối lại sạch (force-reconnect)** khi quay lại tab (`visibilitychange`), khắc phục lỗi socket "chết giả" (half-open) trên Samsung Browser / iOS Safari.
  - **Tự động vào phòng ngay khi mở link mời** (`?room=CODE&b=0`), không cần bấm thêm nút *Vào phòng*, kèm thông báo tách bạch rõ giữa *mạng chặn cổng WebSocket (`8084/8884/8081`)* và *mã phòng không tồn tại*.

---

## [Horizontal-Only Joykey Alignment & +20% Wider Touch Area] — 2026-12-04
### Thay đổi
- **Căn Joystick song song ngang hàng cụm nút Nhảy / Đánh (`css/style.css`, `index.html`)**: Tách dòng gợi ý `.touch-move-hint` thành `position: absolute` phía trên Joykey để không còn đẩy Joykey lên sát sân đấu; đưa cụm Joykey xuống sát đáy song song đối diện ngang hàng với cụm `▲ NHẢY` / `⚡ ĐÁNH` trên cả màn hình dọc (`390×844`), màn hình ngang rộng (`900×610`) lẫn điện thoại ngang (`956×440`).
- **Chỉ di chuyển Trái / Phải & Mở rộng vùng cảm ứng +20% (`js/engine/input.js`, `css/style.css`, `index.html`)**: Bỏ hoàn toàn tính năng vuốt lên nhảy trên Joykey (`swipeUp = false`, `knobY = 0`), đổi Joykey thành thanh trượt ngang bo tròn (`136×112` / `132×108` / `120×96px`), đồng thời mở rộng bán kính bắt chạm thêm **+20%** (`baseR * 2.0`) và mở rộng vùng `#touch-move-zone` (`56vw` dọc / `44–54vw` ngang) để tránh bấm trượt.

---

## [Joykey iOS Edge-Swipe Fix & Native WebSocket WSS Online Rewrite] — 2026-12-04
### Thay đổi
- **Chống trùng thao tác vuốt Back trên iPhone/điện thoại (`css/style.css`, `js/engine/input.js`)**:
  - Đẩy cụm Joykey dịch vào trong cách mép trái (và mép phải khi thuận tay trái) tối thiểu **`38px–44px`** cộng thêm `env(safe-area-inset-left)` ở cả màn hình dọc lẫn ngang.
  - Bổ sung `overscroll-behavior: none; overscroll-behavior-x: none;` và chặn cử chỉ hệ thống trên vùng điều khiển bằng `touchstart`/`touchmove` (`{ passive: false }`, `e.preventDefault()`).
- **Xử lý dứt điểm lỗi Online — Chuyển hoàn toàn từ WebRTC sang WebSocket WSS (`js/engine/online.js`, `js/main.js`, `index.html`)**:
  - Thay thế hoàn toàn PeerJS/WebRTC (vốn hay bị chặn bởi 4G/5G CGNAT, Symmetric NAT và iOS WebView) bằng **client MQTT 3.1.1 over WebSocket Secure (`wss://`) viết thuần JS không phụ thuộc thư viện ngoài**.
  - Tự động dự phòng 3 cụm máy chủ WSS công cộng (`broker.emqx.io:8084`, `broker.hivemq.com:8884`, `test.mosquitto.org:8081`), gắn sẵn mã máy chủ `&b=<idx>` vào link mời, giữ kết nối khi đổi tab và nâng ngưỡng chờ lên `45s`.

---

## [WebRTC TURN Fix, Online 2vs2 Mode & SPIKE Rename] — 2026-12-04
### Thay đổi
- **Khắc phục lỗi vào phòng WebRTC (`js/engine/online.js`)**: Bổ sung máy chủ **TURN Relay miễn phí** (`openrelay.metered.ca` UDP 80 / TCP 80 / TLS 443) vào `iceServers` giúp vượt qua mạng 4G/5G và Symmetric NAT; thêm **Screen WakeLock** + tự `reconnect()` khi quay lại tab cho chủ phòng, chuyển kênh dữ liệu `reliable: true`, và tự thử kết nối lại tối đa **3 lần** với thông báo lỗi tách bạch rõ ràng.
- **Thay `2P Cùng Máy` bằng `Online 2vs2` (`index.html`, `js/engine/storage.js`, `js/engine/physics.js`, `js/engine/ai.js`, `js/engine/match.js`, `js/render/renderer.js`, `js/render/ui.js`, `js/main.js`)**:
  - Gỡ nút `2P Cùng Máy` (`pvp`), thay bằng **🤝 Online 2vs2** (`p2p2v2`: Chủ phòng P1 + Bạn bè P2 cùng phe Trái đấu với 2 Máy AI phe Phải) và hỗ trợ link mời `?room=CODE&mode=p2p2v2`.
  - Giữ nguyên kích thước sân cũ (`COURT_HALF_W = 8.4`), luật chạm bóng tự do, 2 nhân vật cùng phe tách lớp `z` đi qua nhau mượt mà, AI cặp phối hợp bọc lót (`createAiPairController`), và **thanh SPIKE riêng cho từng người chơi**.
- **Đổi tên nút Combo thành `SPIKE` (`index.html`, `js/render/ui.js`)**: Đổi toàn bộ nút cảm ứng (`🔥 SPIKE`), thẻ HUD (`⚡ SPIKE SẴN SÀNG!`), nút nạp luyện tập (`+10 SPIKE`), hướng dẫn nhanh và chú thích bàn phím.

---

## [Visible Joykey, Sunny Menu, Centered Safe-Frame Landscape & K.O. Finish] — 2026-12-04
### Thay đổi
- **Hiển thị Joykey cố định trực quan (`index.html`, `css/style.css`, `js/engine/input.js`)**: Gắn cụm Joykey `#touch-joy-base` (`◀`/`▶` + cần gạt `#touch-move-knob`) hiển thị liên tục ở góc dưới bên trái (lật sang phải khi bật thuận tay trái). Chạm nửa trái/phải vòng Joykey di chuyển ngay lập tức không cần kéo trước, kéo mượt có giới hạn biên, và nhả tay/iOS `touchend`/`blur` đặt cần về chính giữa sạch sẽ không kẹt nút.
- **Khung chơi Landscape căn giữa có vùng đệm an toàn — Phương án 1 (`js/render/renderer.js`, `css/style.css`, `js/render/ui.js`, `js/main.js`)**: Trên màn hình ngang mobile/có bật cảm ứng, tự động dùng camera `Centered Safe-Frame` (`targetLookY = 3.55`, `neededHalfH = 6.75`, `neededHalfW = COURT_HALF_W + 3.0`) đưa sân và 2 nhân vật lên chính giữa màn hình (`~15%–76%` chiều cao, `~20%–80%` bề rộng), để trống hoàn toàn mép trái cho Joykey và mép phải cho cụm Nhảy/Đánh/Combo không bị ngón tay che mất nhân vật.
- **Thiết kế lại Menu & Bảng thông báo tươi sáng đồng bộ Game (`css/style.css`)**: Chuyển giao diện `.modal` (Menu, Cài đặt, Tạm dừng, Hướng dẫn, Tổng kết trận) sang nền xanh trời–trắng–vàng kem tươi sáng đồng nhất màu sân đấu; phím đang chọn nổi bật rõ rệt theo từng nhóm (Xanh dương chế độ chơi, Cam độ khó AI, Xanh ngọc luật chơi, Vàng cam mốc điểm).
- **Hiệu ứng K.O. trước khi hiện bảng tổng kết (`index.html`, `css/style.css`, `js/render/ui.js`, `js/render/renderer.js`, `js/engine/audio.js`)**: Khi trận kết thúc (`match_over`), kích hoạt hiệu ứng rung nhẹ + pháo hạt 3D + âm thanh K.O. + màn hình `#ko-overlay` (`K.O.!` / `HẾT GIỜ!` + huy hiệu đội thắng trong `1.85s`) rồi mới mở `#gameover-overlay` đồng bộ màu sắc tươi sáng với nút `🔄 CHƠI LẠI NGAY` / `⚙️ ĐỔI NHÂN VẬT / SÂN` / `🏠 VỀ MENU CHÍNH` to rõ dễ bấm.

---

## [Fixed Portrait Camera, 10% Smaller Ball & Collapsible Ball Picker] — 2026-12-04
### Thay đổi
- **Cố định hoàn toàn camera màn hình dọc (`js/render/renderer.js`)**: Gỡ bỏ cơ chế pan camera theo `phys.ball.x`/`y` ở chế độ Portrait; đặt `neededHalfW = COURT_HALF_W + 0.35`, `targetCamFov = 44`, `targetBaseCamY = 5.0`, `targetLookY = 3.2` giúp nhìn trọn toàn bộ sân, lưới và **cả hai nhân vật** cùng lúc mà không bao giờ bị mất nhân vật bên trái hay phải.
- **Giảm tỷ lệ bóng 10% (`js/config.js`)**: Giảm `BALL_R` từ `0.88` xuống `0.79` (tự động thu gọn 10% cả mesh bóng, hào quang, bóng đổ, vệt đánh và hitbox chuẩn xác).
- **Ẩn danh sách chọn bóng mặc định (`index.html`, `js/render/ui.js`)**: Gói `#ball-grid` vào `#ball-picker-panel` ẩn mặc định tương tự nhân vật và sân đấu, kèm thanh tóm tắt `#ball-summary`, nút `🎲 Ngẫu nhiên` và `🏐 Chọn bóng ▾` / `🏐 Ẩn bóng ▴`.

---

## [Combo-Only Shake, Landscape Full-Height Camera & Default-Random Arena Picker] — 2026-12-04
### Thay đổi
- **Giữ rung màn hình chỉ cho Combo (`js/render/renderer.js`)**: Gỡ bỏ hoàn toàn rung camera khi bóng chạm đất (`ground_score`) và chạm/đập thường (`ball_hit`) để loại bỏ cảm giác giật lag, nhức mắt; chỉ giữ hiệu ứng rung dứt khoát cho tuyệt chiêu **Combo** (`combo_hit`).
- **Camera Landscape toàn chiều cao cho màn hình 6.5"–6.9" (`js/render/renderer.js`, `index.html`, `css/style.css`)**: Triển khai Phương án A (`targetCamFov = 38`, `neededHalfH = 5.65`, `targetBaseCamY = 5.35`, `targetLookY = 4.55`), camera cố định không lắc ngang trong chế độ ngang giúp nhân vật cân đối (~15% chiều cao màn hình), nhìn trọn khoảng không trên cao khi bóng bổng, giới hạn DPR `1.75` trên màn hình nhỏ để mượt mà, kèm mũi tên chỉ hướng `#ball-offscreen-indicator` dự phòng ở mép trên.
- **Ẩn danh sách sân & mặc định Ngẫu nhiên (`index.html`, `js/render/ui.js`, `js/engine/storage.js`, `js/main.js`, `css/style.css`)**: Đặt `arenaId = 'random'` mặc định, ẩn bảng `#arena-picker-panel` (`🏟️ Chọn sân ▾` / `🏟️ Ẩn sân ▴`), tự đổi sân mỗi trận/chơi lại và đồng bộ sân đã bốc sang Online P2P.

---

## [Game UI Optimization — Portrait/Landscape, 2x Ball, iOS Touch & Home Icon] — 2026-12-04
### Thay đổi
- **Volleyball Portrait 25% / 50% / 25% & Zoom sân (`css/style.css`, `js/render/renderer.js`)**: Tách riêng `@media (orientation: portrait)` — 25% trên cho bảng tỷ số/combo/menu, 50% giữa zoom cận cảnh nhân vật & sân đấu, 25% dưới cho nút cảm ứng.
- **Volleyball Landscape toàn màn hình riêng biệt & Chuyển đổi mượt mà (`css/style.css`, `js/render/renderer.js`, `js/main.js`)**: Tách riêng `@media (orientation: landscape)` dùng hết bề rộng/cao màn hình (không dùng viền đen hay tỷ lệ dọc ép sang ngang), đồng bộ `data-orientation`, xử lý `orientationchange`/`visualViewport`, và nội suy mượt `cam.fov`/`cam.position` + CSS transition `0.24s` khi xoay màn hình.
- **Tăng kích thước bóng ~2× (`js/config.js`, `js/engine/ai.js`, `js/render/vfx.js`, `js/render/renderer.js`)**: Tăng `BALL_R` lên `0.88` (đồng bộ va chạm 120Hz, AI reach & vệt hạt VFX/aura/bóng đổ) mà vẫn giữ nguyên 100% tỷ lệ gốc 1:1 không bị kéo dãn.
- **Sửa lỗi dính nút cảm ứng trên iOS (`js/engine/input.js`, `css/style.css`)**: Bổ sung `pruneStaleButtonTouches()`, ẩn dứt điểm `#touch-move-knob` (`display: none; visibility: hidden; opacity: 0;`), xử lý `touchend`/`touchcancel` toàn cục khi không còn ngón chạm, chặn `contextmenu`, xóa hover dính bằng `@media (hover: hover) and (pointer: fine)` và gỡ `backdrop-filter` trên `.t-btn`.
- **Thiết kế lại nút Home cho Tháp Bánh 3D (`games/thap-banh-3d/index.html`)**: Thay pill text bằng nút icon Home SVG gọn `40×40px` ở góc trên bên phải, dịch nút âm thanh sang trái vừa khít, không thay đổi logic game.

---

## [Random Picker & Default-Collapsed Character Grid] — 2026-12-04
### Thay đổi
- **Ẩn danh sách nhân vật mặc định (`games/volleyball/index.html`, `css/style.css`, `js/render/ui.js`)**: `#char-picker-panel` mặc định ẩn gọn (`charsExpanded = false`), thay bằng thanh tóm tắt `#char-summary` hiển thị nhân vật P1 & P2/Máy và nút `#btn-toggle-chars` (`👤 Chọn nhân vật ▾` / `👤 Ẩn nhân vật ▴`) để mở/đóng danh sách 20 nhân vật khi cần.
- **Chọn ngẫu nhiên nhân vật & sân đấu (`index.html`, `css/style.css`, `js/render/ui.js`)**: Bổ sung 3 nút nhanh: **🎲 Ngẫu nhiên** (đổi ngẫu nhiên nhân vật — tôn trọng vai trò Host/Guest khi chơi Online P2P), **🎲 Sân ngẫu nhiên**, và **✨ Random Nhân vật & Sân**.

---

## [Bugfixes, +20% Chibi, Elemental Combo Trail & Hub Back] — 2026-12-04
### Thay đổi
- **Sửa chọn luật `⚡ Liên tục 90s` cho cả Máy (AI) & Online P2P (`js/render/ui.js`, `js/main.js`)**: Luôn cho phép bấm `⚡ Liên tục 90s` ở mọi chế độ (tự chuyển từ Luyện tập sang 1P vs Máy nếu cần) và đồng bộ `rallyRule` ngay khi chủ phòng đổi luật hoặc chơi lại ở Online P2P.
- **Sửa nút quay lại trong Volleyball (`index.html`, `js/render/ui.js`)**: Đổi `#btn-home-top` (`← Trang chủ`) về trang chủ/menu chọn trận của chính game Volleyball thay vì thoát ra trang chọn game chung.
- **Chống nhân vật đè lên bóng & phóng to nhân vật +20% (`js/engine/physics.js`, `js/render/chibiRig.js`, `js/render/renderer.js`)**: Phóng to rig chibi thêm **20%** (`scale = 1.20`), tách lớp chiều sâu (`z = -0.18` cho nhân vật, `z = +0.28` cho bóng), thêm khoảng tách an toàn khi render và đẩy bóng thoát sạch khi bị ép sát sàn/tường.
- **Vệt lửa / băng / tuyết theo màu nhân vật khi dùng Combo (`js/render/vfx.js`, `js/render/renderer.js`)**: Khi đánh Combo, bóng tạo vệt hạt lửa/băng/tuyết theo bảng màu nhân vật; đánh thường vẫn giữ vệt tiêu chuẩn.
- **Nút quay lại chọn game trong Tháp Bánh 3D (`games/thap-banh-3d/index.html`)**: Thêm nút `#hub-back` (`← Chọn game` trỏ về `../../`) hài hòa tông vàng ấm mà không thay đổi gameplay/vật lý/âm thanh/leaderboard.

---

## [Gameplay & Cartoon UI Polish] — 2026-12-04 — Thumbnail đồng nhất, luật Liên tục 90s, tăng lực khi nhảy, giao diện hoạt hình
### Thay đổi
- **Thumbnail & mô tả trang chủ (`assets/thumbs/volleyball.svg`, `hub/games-registry.js`)**: Vẽ lại thumbnail với 2 nhân vật chibi 3D đồng nhất tạo hình trong game (*Sấm Chớp* & *Mèo Máy Xanh*), lưới hồng-trắng và bóng cartoon, kèm tagline ngắn gọn `Bóng chuyền Chibi 3D: đấu AI, 2P & Online P2P!`.
- **Ẩn gợi ý kéo di chuyển sau 10s (`js/render/ui.js`, `css/style.css`)**: `.touch-move-hint` chỉ hiển thị 10 giây khi vào trận rồi tự mờ ẩn (`fade-out`), vẫn giữ vùng chạm nửa trái màn hình hoạt động bình thường.
- **Tăng lực khi nhảy + Đánh / Combo (`js/engine/physics.js`, `js/config.js`)**: Khi nhân vật đang bay (`inAir`), bấm `⚡ ĐÁNH` (`AIR_STRIKE_POWER_MUL = 1.16`) hoặc `🔥 COMBO` (`AIR_COMBO_POWER_MUL = 1.15`) sẽ tăng tốc độ & sức mạnh cú đập (kẹp an toàn trong `BALL_MAX_SPEED`).
- **Luật chơi tùy chọn: Liên tục 90s (`js/engine/match.js`, `js/engine/physics.js`, `js/engine/storage.js`, `index.html`, `js/render/ui.js`, `js/main.js`)**:
  - Thêm lựa chọn **🏐 Chuẩn (Giao lại)** vs **⚡ Liên tục 90s** (`rallyRule`).
  - Trong chế độ Liên tục: bóng chạm đất vẫn nảy tiếp để chơi liên tục và cộng +1 điểm cho đối thủ (kể cả khi tự làm rơi bóng bên sân mình); chỉ giao bóng lại khi bóng mất đà/không thể đẩy lên (`dead_ball_reset`); hết 90 giây tổng kết điểm (hỗ trợ thắng/thua/hòa) và đồng bộ đầy đủ qua Online P2P.
- **Giao diện hoạt hình nhẹ nhàng & kiểm tra Online P2P (`css/style.css`, `js/engine/online.js`)**: Làm mới nút topbar (`.pill-btn`, `#btn-home-top`) và nút modal theo phong cách hoạt hình bo tròn nhẹ nhàng; bổ sung STUN server, `pingInterval: 5000` và tự động `peer.reconnect()` khi rớt tín hiệu chờ phòng.

---

## [UX, Touch & Online P2P Polish] — 2026-12-04 — Nâng cấp điều khiển cảm ứng, hướng dẫn, đồng hồ & sửa tạo phòng Online
### Thay đổi
- **Di chuyển cảm ứng nửa màn hình trái (`js/engine/input.js`, `index.html`, `css/style.css`)**: Bỏ 2 nút ◀/▶ nhỏ; người chơi có thể chạm và kéo ở bất kỳ vị trí nào trong **1/2 màn hình bên trái** để di chuyển trái/phải và vuốt lên để nhảy, kèm vòng tròn `#touch-move-knob` trực quan.
- **Tối ưu nút bấm +30% & bố cục 1/4 – 2/4 – 1/4 (`index.html`, `css/style.css`, `js/render/renderer.js`)**:
  - Bỏ nút `▼ XUỐNG`, tăng kích thước nút cảm ứng thêm **>30%** (`.t-action` `88–98px`, `.t-combo` `78–88px`, `.t-jump` `78–102px`), xếp `🔥 COMBO` và `⚡ ĐÁNH` trên **cùng 1 hàng** gọn trong 1/4 dưới màn hình.
  - Bổ sung đồng hồ trận đấu `#hud-timer` (`⏱ MM:SS`) trong 1/4 trên cùng menu & tỷ số (đồng bộ cả Online P2P).
  - Thu gọn góc camera 3D (`renderer.js`) giúp sân và nhân vật hiển thị to, rõ hơn ở 2/4 giữa màn hình trên mọi trình duyệt/thiết bị.
- **Hướng dẫn trước khi vào trận (`index.html`, `js/render/ui.js`, `js/engine/storage.js`)**: Hiển thị modal `#howto-overlay` giải thích nhanh cách chơi trước khi bắt đầu, kèm tùy chọn `"Không hiển thị hướng dẫn này vào lần sau"` (`skipHowToPlay` lưu trong `localStorage`).
- **Gợi ý xoay ngang tự tắt sau 5s (`js/render/ui.js`)**: `#rotate-hint` chỉ hiển thị 5 giây khi vào trận trên màn hình dọc hẹp rồi tự ẩn, không che cố định gameplay.
- **Sửa lỗi tạo phòng Online P2P (`js/engine/online.js`, `index.html`)**: Chuyển CDN PeerJS chính sang `cdn.jsdelivr.net` kèm fallback động sang `unpkg.com`, bổ sung 3 STUN server (Google/Twilio), `try/catch` và timeout 10s báo lỗi rõ ràng.

---

## [Online P2P Update] — 2026-12-04 — Mời bạn bè chơi trực tuyến qua mã phòng & link
### Thay đổi
- Thêm chế độ **🌐 Online P2P** vào `games/volleyball/` (`js/engine/online.js`, `index.html`, `css/style.css`, `js/render/ui.js`, `js/main.js`, `js/engine/match.js`, `js/engine/storage.js`):
  - Dùng WebRTC (`PeerJS 1.5.4`), chạy trực tiếp trên GitHub Pages **không cần backend server**, không sảnh chờ công cộng, không tài khoản/cookie.
  - Chủ phòng bấm **✨ Tạo phòng mới** nhận mã 6 ký tự và **🔗 Copy Link mời** (`?room=XXXXXX`).
  - Bạn bè mở link tự động chọn tab **🌐 Online P2P**, điền sẵn mã phòng, chọn nhân vật chibi riêng và đấu trực tiếp 1v1 (Host xử lý vật lý 120Hz chuẩn, đồng bộ snapshot + hiệu ứng + âm thanh cho Guest).

---

## [Phases 2–7] — 2026-12-04 — Phát hành hoàn chỉnh Arcade Volleyball 3D
### Thay đổi
- **Phase 2 (Input, AI 3 mức & AFK 10s):**
  - `js/engine/ai.js`: AI 3 độ khó công bằng (**Dễ / Vừa / Khó**) dùng chu kỳ phản xạ, sai số dự đoán và không gian lận trạng thái tương lai.
  - `js/engine/input.js`: Bổ sung phím Combo (`Q/E/ShiftLeft` cho P1, `ShiftRight/Numpad0` cho P2), theo dõi `pointermove` để tự nhả nút khi trượt ngón tay ra ngoài, tùy chỉnh bố cục nút cảm ứng (thuận tay trái/phải, kích thước, độ đậm), auto-pause an toàn khi đổi tab (`visibilitychange`).
  - `js/engine/match.js`: Hệ thống đếm **AFK 10 giây** (cảnh báo từ giây thứ 7, xử thua giây thứ 10, reset khi có thao tác hợp lệ, theo dõi riêng từng người chơi ở 2P, miễn trừ trong Pause / Menu / Practice Mode).
- **Phase 3 (20 Nhân vật Chibi 3D & 8 Trạng thái Animation):**
  - `js/content/characters.js`: 20 nhân vật chibi nguyên bản lấy cảm hứng, chia 3 nhóm (*Thú Nguyên Tố*, *Mèo Máy & Bạn*, *Khủng Long*) đảm bảo bản quyền công khai.
  - `js/render/chibiRig.js`: Rig 3D có đầu, mắt, má hồng, tay, chân, đuôi, phụ kiện riêng từng nhân vật và **8 trạng thái animation** (`idle`, `move`, `jump`, `fall_land`, `hit`, `lose`, `win`, `combo`) tách biệt hoàn toàn với hitbox bất biến (`PLAYER_R = 0.72`).
- **Phase 4 (Combo 0–10 & 20 Tuyệt chiêu):**
  - `js/engine/combo.js` + `js/engine/physics.js`: Tích +1 năng lượng cho mỗi chạm bóng hợp lệ (chống cộng lặp), mở khóa ở `10/10`, reset về `0` sau khi kích hoạt, riêng biệt 2 người chơi; 20 hiệu ứng & quỹ đạo combo cân bằng thuộc 5 archetype (`power_drive`, `meteor_drop`, `wave_curve`, `high_feint`, `quick_cut`).
- **Phase 5 (8 Sân đấu & 8 Loại bóng):**
  - `js/content/arenas.js`: 8 sân đấu 3D (*Bãi Biển Nắng, Công Viên, Nhà Thi Đấu, Khu Rừng Mơ, Đảo Trên Mây, Băng Tuyết, Trạm Vũ Trụ, Thung Lũng Khủng Long*) có tương phản bóng rõ ràng và hiệu ứng môi trường nhẹ tắt/bật được.
  - `js/content/balls.js` + `js/render/renderer.js`: 8 texture bóng vẽ procedural (chỉ đổi hình ảnh/vệt bóng, giữ nguyên 100% vật lý & hitbox).
- **Phase 6 & 7 (UI/UX, Âm thanh BGM/SFX, Lưu cài đặt & Nghiệm thu):**
  - `js/engine/audio.js`: Nhạc nền BGM (menu + theo sân) và hiệu ứng SFX tách kênh bật/tắt & thanh âm lượng riêng, tuân thủ gesture unlock của trình duyệt.
  - `js/engine/storage.js`: Lưu và phục hồi cài đặt an toàn vào `localStorage` (`arcade_volleyball_v1_settings`) không cookie/ID cá nhân.
  - `index.html`, `css/style.css`, `js/render/ui.js`, `js/main.js`: Menu chọn trận trực quan, thanh năng lượng kép, nút Combo ẩn/khóa trước khi đủ 10 điểm, gợi ý xoay ngang có thể tắt, chế độ Đồ họa Cao/Thấp và hiệu ứng nền.
  - `tests/full.test.mjs`: Bộ test tự động cho 20 nhân vật/8 sân/8 bóng, Combo 0–10, AI 3 cấp, AFK 10s và Storage.

---

## [Phase 1] — 2026-12-04 — Gameplay Foundation (Arcade Volleyball 3D)
### Thay đổi
- Thay thế prototype đơn khối cũ bằng kiến trúc module ES6 sạch trong `games/volleyball/`:
  - `js/config.js`: Tập trung toàn bộ thông số sân, hitbox (`PLAYER_R = 0.72`, `BALL_R = 0.50`), động lực học nhân vật/bóng, chống kẹt và preset cú đánh xác định (không random).
  - `js/engine/loop.js`: Fixed-timestep accumulator `120Hz` (`FIXED_DT = 1/120`, clamp `MAX_FRAME_DT = 0.05`) độc lập FPS màn hình; dừng hoàn toàn accumulator khi Pause.
  - `js/engine/physics.js`: Vật lý thuần không phụ thuộc DOM/Three.js — swept sub-stepped collision (`SUBSTEP_MAX_DIST = 0.17`), va chạm lưới bo tròn có nudge chống cân bằng đỉnh lưới, giới hạn sàn/tường/trần (kể cả sau khi đẩy bóng khỏi người chơi), anti-double-hit cooldown (`0.11s`), coyote time/jump buffer, dive cứu bóng và cơ chế anti-stuck (`STUCK_TIME_LIMIT = 0.55s`).
  - `js/engine/match.js`: Máy trạng thái trận đấu (`menu → serve_ready → playing → point_scored → match_over`), ghi điểm mục tiêu `5 / 10 / 15`, **Practice Mode** bóng nảy tự nhiên không kết thúc trận, kèm AI sparring cơ bản cho Phase 1.
  - `js/engine/input.js`: Nhận phím 1P/2P cùng máy, đa điểm chạm theo `pointerId`, tự reset trạng thái phím khi `blur` / `visibilitychange` / Pause / Menu.
  - `js/engine/audio.js`: Bộ tổng hợp Web Audio có rate-limit chống chồng tiếng.
  - `js/render/vfx.js`: Object-pooled VFX dùng `InstancedMesh` (220 hạt), 16 shockwave ring và 14 vệt bóng tái sử dụng — không cấp phát mesh/material mới khi đánh bóng.
  - `js/render/renderer.js`: Sân bãi biển 3D, lưới 3D khớp thông số vật lý, bóng đổ tiếp xúc mặt đất, nhân vật chibi mẫu tách biệt khỏi hitbox, đóng băng toàn bộ animation/VFX khi Pause, và căn chỉnh góc nhìn lượng giác (FOV 50° trên màn hình dọc) để hiển thị trọn sân trên điện thoại.
  - `js/render/ui.js`, `css/style.css`, `index.html`, `js/main.js`: Menu chọn chế độ (có nút `← Về Menu chính` hiển thị trực tiếp), HUD tỷ số/rally, thanh topbar gọn 1 hàng trên mobile, Menu Pause, màn hình Thắng/Thua và cụm nút cảm ứng tách rõ Lên/Xuống.
- Thêm bộ test tự động headless `games/volleyball/tests/physics.test.mjs` (6 nhóm test độc lập).
- Gỡ bỏ `PeerJS` ở giai đoạn đầu theo định hướng Master Brief v1.0.

### Chưa triển khai (thuộc các Phase sau)
- Phase 2: Polish điều khiển multi-touch tùy chỉnh vị trí/kích thước, nâng cấp AI 3 cấp (Easy/Normal/Hard), bộ đếm AFK 10 giây (cảnh báo giây thứ 7).
- Phase 3: Hệ thống 8 trạng thái animation & 3–5 → 20 nhân vật chibi.
- Phase 4: Hệ thống năng lượng Combo 0–10 và 20 hiệu ứng combo cân bằng.
- Phase 5–7: Mở rộng 5–10 sân/bóng, BGM + âm lượng, lưu cài đặt cục bộ (`localStorage`), tối ưu đồ họa Low/High.

---

## [Phase 0.5] — 2026-12-04 — Chuẩn hóa kiến trúc Arcade Hub & Cô lập Game
### Thay đổi
- Thêm `.nojekyll` ở gốc repository để GitHub Pages serve file tĩnh nguyên bản.
- Tạo 2 git tag backup:
  - `backup/thap-banh-original` (`efb5c18`): bản Tháp Bánh 3D nguyên bản độc lập.
  - `backup/pre-arcade-refactor` (`a100821`): trạng thái trước khi tái cấu trúc Phase 0.5.
- Cô lập game **Tháp Bánh 3D** vào `games/thap-banh-3d/index.html` (giữ nguyên 100% từng byte so với commit `efb5c18`).
- Di chuyển prototype **Arcade Volleyball 3D** sang `games/volleyball/index.html` và cập nhật đường dẫn `← Menu Game` thành `../../`.
- Tạo các trang redirect nhẹ giữ tương thích URL cũ:
  - `thap-banh-3d/index.html` -> `../games/thap-banh-3d/`
  - `Thap_Banh_3D.html` -> `./games/thap-banh-3d/`
  - `bong-chuyen-chibi/index.html` -> `../games/volleyball/`
- Xây dựng Arcade Hub chuẩn Mục 9.1 Master Brief:
  - `index.html`: khung menu chính tối giản.
  - `hub/games-registry.js`: registry khai báo game (thêm game mới chỉ cần 1 object).
  - `hub/hub.css`: lưới card responsive PC/mobile, mô tả tối đa 1 dòng, đồng đều kích thước.
  - `hub/hub.js`: render card an toàn bằng DOM API.
  - `assets/thumbs/thap-banh-3d.svg` và `assets/thumbs/volleyball.svg`: thumbnail SVG 16:10 sắc nét.
- Khởi tạo bộ tài liệu kỹ thuật & kiểm thử trong `docs/`: `CHANGELOG.md`, `TECHNICAL_NOTES.md`, `ASSET_INVENTORY.md`, `TEST_REPORT.md`.

### Chưa triển khai (chờ các Phase sau)
- Chưa refactor và nâng cấp lõi vật lý/gameplay/nhân vật/combo của `games/volleyball/` (bắt đầu từ Phase 1 theo `Arcade_Volleyball_Master_Development_Brief.md`).

---

## [a100821] — 2026-12-04 — Prototype Hub & Bóng Chuyền Chibi 3D
- Tạo trang chủ menu chọn game sơ khai tại `index.html`.
- Di chuyển `Thap_Banh_3D.html` sang `thap-banh-3d/index.html`.
- Tạo prototype `bong-chuyen-chibi/index.html`.

## [efb5c18] — 2026-12-04 — Bản phát hành công khai Tháp Bánh 3D
- Bản hoàn chỉnh độc lập của game **Tháp Bánh 3D** (không còn leaderboard Claude/debug hooks).
