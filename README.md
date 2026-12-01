# Vinyl

App nghe nhạc cá nhân, không quảng cáo (PWA), kèm thư viện chung cho nhóm bạn.

Mở app: https://nhac.lethiendat0505.workers.dev

- Nhạc trong máy lưu ngay trên thiết bị (IndexedDB). Trên máy tính có thể liên kết thư mục nhạc để tự đồng bộ.
- Thư viện chung: nhạc lưu trên Backblaze B2, vào bằng mã mời.
- Lời bài hát chạy theo nhạc, tự tìm ảnh bìa, gợi ý bài mới, playlist riêng/chung, hàng chờ, hẹn giờ tắt, nền Ambient.

## Cài trên máy mới
1. Cài **Git** và **Node.js 20+** (bản LTS).
2. `git clone https://github.com/LeDat0505/nhac.git` rồi `cd nhac` và chạy `npm install`.
3. Chép `access-keys.json` từ máy cũ vào **thư mục cha** của thư mục `nhac` (cần để tạo/thu hồi mã mời).
4. `powershell -File .\scripts\wr.ps1 login` để đăng nhập Cloudflare. Các khóa B2 và mã mời đã nằm sẵn trên Cloudflare, không cần nhập lại.
5. Kiểm tra: `node tests/run-all.mjs`. Chạy thử: `node tests/mock-server.mjs` rồi mở http://localhost:8787.
6. Đưa lên mạng: `powershell -File .\scripts\wr.ps1 deploy`.

Chi tiết kỹ thuật và lưu ý: xem `CLAUDE.md`.
