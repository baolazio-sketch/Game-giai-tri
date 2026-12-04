# TECHNICAL NOTES — Kiến trúc Arcade Multi-Game

## 1. Kiến trúc tổng thể (Multi-Page App Isolation)
Website triển khai trên **một repository GitHub** và **một GitHub Pages deployment** tại:
`https://baolazio-sketch.github.io/Game-giai-tri/`

Để đảm bảo các game hoàn toàn độc lập, không xung đột lẫn nhau:
- Mỗi game nằm trong thư mục riêng dưới `games/<game-id>/` với `index.html` riêng.
- Mỗi game sở hữu hoàn toàn độc lập: DOM, CSS, JavaScript, `requestAnimationFrame` loop, `WebGLRenderer`, `AudioContext`, input listener và khóa lưu trữ dữ liệu.
- Trang chủ gốc (`index.html`) chỉ đóng vai trò Arcade Hub đọc từ `hub/games-registry.js`.

## 2. Quy ước đường dẫn trên GitHub Pages
- GitHub Pages phục vụ project site dưới subpath `/Game-giai-tri/`.
- **Bắt buộc** dùng đường dẫn tương đối (`./games/...`, `../../`, `../games/...`), **không** dùng đường dẫn bắt đầu bằng `/` (sẽ trỏ nhầm về root domain).
- File `.nojekyll` ở gốc repository giúp GitHub Pages phục vụ toàn bộ file tĩnh trực tiếp.
- Các đường dẫn cũ (`Thap_Banh_3D.html`, `thap-banh-3d/`, `bong-chuyen-chibi/`) giữ redirect nhẹ kèm bảo toàn query string & hash.

## 3. Cô lập dữ liệu lưu trữ (`localStorage`)
- **Tháp Bánh 3D (`games/thap-banh-3d/index.html`):** Không dùng `localStorage`, `sessionStorage` hay `cookie`. Được giữ nguyên 100% byte so với `efb5c18`.
- **Volleyball & các game sau:** Nếu lưu cài đặt cục bộ (theo Mục XII Brief), bắt buộc dùng prefix namespace riêng theo từng game, ví dụ:
  - `arcade_volleyball_v1_settings`
  - Không dùng cookie, không lưu ID/mật khẩu/thông tin cá nhân.
  - Luôn bọc `try/catch` và validate schema khi đọc/ghi.

## 4. Quy trình Backup & Rollback
Đã tạo các Git tag cố định (không di chuyển):
- `backup/thap-banh-original` -> `efb5c18` (bản Tháp Bánh 3D gốc trước khi có Hub).
- `backup/pre-arcade-refactor` -> `a100821` (bản trước Phase 0.5).

Cách rollback khi cần:
- Khôi phục riêng Tháp Bánh 3D: `git checkout backup/thap-banh-original -- index.html`
- Quay lại trạng thái trước Phase 0.5: `git checkout backup/pre-arcade-refactor` hoặc `git revert <commit>`

## 5. Kiến trúc hoàn chỉnh `games/volleyball/` (Phases 1–7)
Module ES6 thuần (`<script type="module">`, không bundler, chạy trực tiếp trên GitHub Pages):
```text
games/volleyball/
├── index.html
├── css/style.css
├── tests/
│   ├── physics.test.mjs   # 6 suite test vật lý 120Hz, swept collision, anti-stuck, Practice & 5/10/15
│   └── full.test.mjs      # 5 suite test 20 nhân vật/8 sân/8 bóng, Combo 0-10, AI 3 cấp, AFK 10s, Storage
└── js/
    ├── main.js            # Vòng đời game, Pause (ESC/P), auto-pause khi blur tab, throttle HUD 10Hz
    ├── config.js          # Thông số tập trung (vật lý, hitbox, Combo, AFK, AI, STORAGE_KEY)
    ├── content/
    │   ├── characters.js  # 20 chibi nguyên bản (3 nhóm) & 20 combo riêng thuộc 5 archetype cân bằng
    │   ├── arenas.js      # 8 sân đấu 3D + bảng màu tương phản + hiệu ứng môi trường nhẹ
    │   └── balls.js       # 8 loại bóng (thuần hình ảnh, không đổi vật lý/hitbox)
    ├── engine/
    │   ├── loop.js        # Fixed-timestep 120Hz + clamp dt (0.05s) + reset accumulator khi pause
    │   ├── physics.js     # Quỹ đạo, swept substep (0.17u, max 8), rounded net, hit cooldown 0.11s, anti-stuck
    │   ├── combo.js       # Năng lượng 0-10 (anti-double-count), kích hoạt/reset, quỹ đạo combo giới hạn tốc độ
    │   ├── ai.js          # Easy / Normal / Hard phản xạ theo chu kỳ & sai số dự đoán công bằng
    │   ├── input.js       # Keyboard 1P/2P + pointerId multi-touch + slide-off release + layout trái/phải
    │   ├── match.js       # State machine, 5/10/15, Practice Mode, AFK 10s (cảnh báo giây 7)
    │   ├── audio.js       # BGM (menu + sân) & SFX tách kênh, chỉnh âm lượng, rate-limit
    │   └── storage.js     # arcade_volleyball_v1_settings với sanitize & fallback lỗi JSON
    └── render/
        ├── chibiRig.js    # Rig chibi 3D 20 tạo hình & 8 trạng thái animation (tách khỏi hitbox)
        ├── renderer.js    # Three.js r128, 8 sân, 8 texture bóng, FOV/Z lượng giác, Đồ họa Cao/Thấp
        ├── vfx.js         # Object pooling (240 InstancedMesh particles, 18 rings, 14 trails)
        └── ui.js          # Menu chọn trận, thanh Combo kép, AFK banner, Pause, Cài đặt, Thắng/Thua
```

### Quy ước kỹ thuật cốt lõi đã khóa
- **Hitbox bất biến:** `PLAYER_R = 0.72`, `BALL_R = 0.50` — animation 8 trạng thái và 8 loại bóng không làm sai lệch collider.
- **Tách vị trí giao bóng:** `PLAYER_SPAWN_X = ±5.6`, `SERVE_X = ±4.0` (`1.6 > 1.22`).
- **Tách biệt dữ liệu:** Chỉ dùng `localStorage` cho `arcade_volleyball_v1_settings` (không cookie, không lưu thông tin cá nhân). `Tháp Bánh 3D` giữ nguyên 100% độc lập.
