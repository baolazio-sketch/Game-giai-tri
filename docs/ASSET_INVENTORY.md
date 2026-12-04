# ASSET INVENTORY — Danh mục tài nguyên & bản quyền

## 1. Tài sản nội bộ (trong repository)
| Đường dẫn | Loại | Nguồn / Tác giả | Ghi chú bản quyền |
| --- | --- | --- | --- |
| `assets/thumbs/thap-banh-3d.svg` | SVG 16:10 (320×200) | Tạo thủ công nội bộ cho Arcade Hub | Nguyên bản, sử dụng tự do trong repo |
| `assets/thumbs/volleyball.svg` | SVG 16:10 (320×200) | Tạo thủ công nội bộ cho Arcade Hub | Nguyên bản, sử dụng tự do trong repo |
| `games/thap-banh-3d/index.html` | Procedural 3D + Canvas2D + Web Audio | Tác giả dự án | Toàn bộ texture (12 loại bánh, tường gỗ, bầu trời) và SFX sinh bằng code |
| `games/volleyball/` (Phases 1–7) | Procedural 3D + Canvas2D + Web Audio | Tác giả dự án | 20 nhân vật chibi 3D, 8 sân đấu 3D, 8 texture bóng procedural, BGM & SFX sinh bằng code |

## 2. Thư viện & CDN bên ngoài
| Tên | Phiên bản / Nguồn | Nơi dùng | Mục đích |
| --- | --- | --- | --- |
| `Three.js` | `r128` (`cdnjs.cloudflare.com`) | `games/thap-banh-3d/`, `games/volleyball/` | Engine dựng hình WebGL 3D |
| `Google Fonts (Baloo 2)` | `fonts.googleapis.com` | `index.html`, `games/thap-banh-3d/`, `games/volleyball/` | Typography tiếng Việt (có fallback `system-ui, sans-serif`) |
| ~~`PeerJS`~~ | ~~`1.5.4`~~ | Đã gỡ bỏ ở Phase 1 | Gỡ bỏ để tập trung local gameplay theo Master Brief v1.0 |

## 3. Chính sách bản quyền & Danh mục nhân vật đã triển khai
- Website chạy công khai trên GitHub Pages. Tuân thủ Mục 2.3 Master Brief v1.0: **không sao chép tên, logo hay tài sản có bản quyền**.
- Toàn bộ **20 nhân vật chibi 3D nguyên bản lấy cảm hứng** đã hoàn thành trong `games/volleyball/js/content/characters.js`:
  1. **Thú Nguyên Tố (7):** *Sấm Chớp, Rồng Lửa, Rùa Sóng, Cáo Mầm, Mây Hồng, Bóng Đêm, Cáo Tuyết*
  2. **Mèo Máy & Bạn (6):** *Mèo Máy Xanh, Mèo Nơ Vàng, Cậu Bé Kính, Cô Bé Bím Tóc, Khổng Lồ Cam, Mỏ Nhọn Xanh*
  3. **Khủng Long (7):** *T-Rex Đỏ, Ba Sừng Xanh, Khủng Long Gai, Dực Long Tím, Cổ Dài Vàng, Thiết Giáp Xám, Vận Tốc Lục*
- **8 sân đấu (`content/arenas.js`):** *Bãi Biển Nắng, Sân Công Viên, Nhà Thi Đấu, Khu Rừng Mơ, Đảo Trên Mây, Sân Băng Tuyết, Trạm Vũ Trụ, Thung Lũng Khủng Long*.
- **8 loại bóng (`content/balls.js`):** *Cổ Điển, Đỏ Trắng, Neon, Lửa Rực, Pha Lê Băng, Vũ Trụ, Trứng Khủng Long, Cầu Vồng*.
