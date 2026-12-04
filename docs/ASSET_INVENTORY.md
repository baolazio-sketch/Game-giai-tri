# ASSET INVENTORY — Danh mục tài nguyên & bản quyền

## 1. Tài sản nội bộ (trong repository)
| Đường dẫn | Loại | Nguồn / Tác giả | Ghi chú bản quyền |
| --- | --- | --- | --- |
| `assets/thumbs/thap-banh-3d.svg` | SVG 16:10 (320×200) | Tạo thủ công nội bộ cho Arcade Hub | Nguyên bản, sử dụng tự do trong repo |
| `assets/thumbs/volleyball.svg` | SVG 16:10 (320×200) | Tạo thủ công nội bộ cho Arcade Hub | Nguyên bản, sử dụng tự do trong repo |
| `games/thap-banh-3d/index.html` | Procedural 3D + Canvas2D + Web Audio | Tác giả dự án | Toàn bộ texture (12 loại bánh, tường gỗ, bầu trời) và SFX sinh bằng code |
| `games/volleyball/index.html` (prototype) | Procedural 3D + Web Audio | Tác giả dự án | Prototype tạm thời trước Phase 1 |

## 2. Thư viện & CDN bên ngoài
| Tên | Phiên bản / Nguồn | Nơi dùng | Mục đích |
| --- | --- | --- | --- |
| `Three.js` | `r128` (`cdnjs.cloudflare.com`) | `games/thap-banh-3d/`, `games/volleyball/` | Engine dựng hình WebGL 3D |
| `Google Fonts (Baloo 2)` | `fonts.googleapis.com` | `index.html`, `games/thap-banh-3d/`, `games/volleyball/` | Typography tiếng Việt (có fallback `system-ui, sans-serif`) |
| `PeerJS` | `1.5.4` (`unpkg.com`) | `games/volleyball/` (prototype cũ) | Dự kiến gỡ ở Phase 1 để bám Master Brief v1.0 (offline/local-first) |

## 3. Chính sách bản quyền nhân vật (Volleyball Phases 3–5)
- Website chạy công khai trên GitHub Pages. Theo Mục 2.3 Master Brief v1.0, **không sử dụng tên, logo hoặc tạo hình sao chép nhân vật có bản quyền** (Pokemon, Doraemon, v.v.).
- Toàn bộ 20 nhân vật chibi 3D ở Phase 3 sẽ là **thiết kế nguyên bản lấy cảm hứng (inspired-by)** chia 3 nhóm:
  1. Thú Nguyên Tố (7 nhân vật)
  2. Mèo Máy & Hội Bạn (6 nhân vật)
  3. Thế Giới Khủng Long (7 nhân vật)
