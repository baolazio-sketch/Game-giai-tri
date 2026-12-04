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

## 5. Cấu trúc module dự kiến cho `games/volleyball/` (Phases 1–7)
Khi bắt đầu Phase 1, `games/volleyball/` sẽ được tách module ES6 sạch sẽ (chạy trực tiếp bằng `<script type="module">` trên HTTP/HTTPS của GitHub Pages):
```text
games/volleyball/
├── index.html
├── css/style.css
└── js/
    ├── main.js            # Lifecycle, state machine, pause/resume, cleanup
    ├── config.js          # Thông số vật lý, hitbox, cân bằng tập trung
    ├── engine/
    │   ├── loop.js        # Fixed-timestep 120Hz + clamp dt
    │   ├── physics.js     # Quỹ đạo, swept collision, anti-stuck, anti-double-hit
    │   ├── input.js       # Keyboard + Multi-touch (pointerId) + blur reset
    │   ├── ai.js          # Easy / Normal / Hard công bằng
    │   ├── combo.js       # Tích 0-10 chạm hợp lệ & 20 hiệu ứng cân bằng
    │   ├── match.js       # Score 5/10/15, Practice Mode, AFK 10s (warn 7s)
    │   ├── audio.js       # BGM + SFX kênh riêng, rate-limit chống chồng tiếng
    │   └── storage.js     # arcade_volleyball_v1_settings an toàn
    ├── content/
    │   ├── characters.js  # 3-5 mẫu -> 20 chibi (8 animation states, hitbox cố định)
    │   ├── arenas.js      # 2-3 mẫu -> 5-10 sân đấu tương phản tốt
    │   └── balls.js       # 2-3 mẫu -> 5-10 loại bóng
    └── render/
        ├── renderer.js    # Three.js scene, lighting, low/high quality
        ├── vfx.js         # Object-pooled particles, trails, rings
        └── ui.js          # Menu chọn trận, HUD, Pause, Thắng/Thua
```
