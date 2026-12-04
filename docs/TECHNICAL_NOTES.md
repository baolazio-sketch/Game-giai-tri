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

## 5. Kiến trúc `games/volleyball/` (Đã triển khai Phase 1 & Lộ trình Phase 2–7)
Đã chuyển sang module ES6 thuần (`<script type="module">`, không bundler):
```text
games/volleyball/
├── index.html
├── css/style.css
├── tests/
│   └── physics.test.mjs   # 6 suite test headless chạy bằng Node.js
└── js/
    ├── main.js            # Vòng đời game, Pause (ESC/P), resize, dọn listener
    ├── config.js          # Thông số tập trung: FIXED_DT=1/120, PLAYER_R=0.72, BALL_R=0.50, COURT_HALF_W=8.4...
    ├── engine/
    │   ├── loop.js        # Fixed-timestep 120Hz + clamp dt (0.05s) + reset accumulator khi pause
    │   ├── physics.js     # Quỹ đạo 2D-trong-3D, swept substep (0.17u, max 8), rounded net, hit cooldown 0.11s, anti-stuck 0.55s
    │   ├── input.js       # Keyboard 1P/2P + pointerId multi-touch + blur/visibility reset
    │   ├── match.js       # State machine (menu/serve_ready/playing/point_scored/match_over), 5/10/15, Practice, AI cơ bản
    │   └── audio.js       # Web Audio SFX rate-limited
    └── render/
        ├── renderer.js    # Three.js r128, shadow tiếp xúc, FOV/Z lượng giác cho portrait mobile, freeze khi Pause
        ├── vfx.js         # Object pooling (220 InstancedMesh particles, 16 rings, 14 trails)
        └── ui.js          # Menu chế độ, HUD, Pause, Thắng/Thua, toggle nút cảm ứng
```

### Quy ước quan trọng trong Physics Phase 1
- **Hitbox bất biến:** `PLAYER_R = 0.72`, `BALL_R = 0.50`, tách biệt hoàn toàn khỏi hiệu ứng squash/stretch của mesh 3D.
- **Tách vị trí giao bóng:** `PLAYER_SPAWN_X = ±5.6`, `SERVE_X = ±4.0` (khoảng cách `1.6 > PLAYER_R + BALL_R = 1.22`) để bóng giao không chạm đỉnh đầu nhân vật đứng yên.
- **Các module dự kiến bổ sung ở Phase 2–7:** `engine/ai.js` (Easy/Normal/Hard), `engine/combo.js` (năng lượng 0–10 & 20 hiệu ứng), `engine/storage.js` (`arcade_volleyball_v1_settings`), `content/characters.js`, `content/arenas.js`, `content/balls.js`.
