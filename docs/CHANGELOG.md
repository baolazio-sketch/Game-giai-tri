# CHANGELOG — Kho Game Giải Trí (Arcade Hub)

Tài liệu ghi nhận lịch sử thay đổi theo từng giai đoạn phát triển.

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
