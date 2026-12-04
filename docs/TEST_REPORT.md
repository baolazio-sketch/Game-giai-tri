# TEST REPORT — Kiểm thử & Nghiệm thu

Quy ước trạng thái theo Mục 15.7 Master Brief:
- **PASS:** Đã triển khai và kiểm thử đạt, có bằng chứng.
- **PARTIAL:** Đã triển khai một phần, ghi rõ phần còn thiếu.
- **FAIL:** Chưa đạt hoặc có lỗi.
- **BLOCKED:** Bị chặn bởi giới hạn kỹ thuật/tài nguyên/quyền sử dụng.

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
| Nút quay lại Menu từ Volleyball | Trong `/games/volleyball/`, kiểm tra nút `← Menu Game` (`href="../../"`) | Khi vào trận (đóng modal `#overlay`), bấm `← Menu Game` quay về đúng `http://localhost:8765/` với 0 console error. *(Ghi chú UX cho Phase 1/6: khi modal `#overlay` đang mở ở màn hình chọn trận, lớp `#overlay` che nút góc trên trái — cần thêm nút về Menu ngay trong modal ở Phase 6).* | **PASS** |

**Tổng kết Phase 0.5:** Toàn bộ hạng mục kiểm thử đạt **PASS**. Không phát hiện console error hay 404.
