# Vinyl: app nghe nhạc riêng (ghi chú bàn giao cho Claude)

Người dùng nói **tiếng Việt**. Hãy trả lời bằng tiếng Việt dễ hiểu, không quá thuật ngữ. Nếu có phương án hiệu quả hơn ý họ, cứ **đề xuất** rồi để họ chọn.

## App là gì
- PWA nghe nhạc không quảng cáo, giao diện tím "VibeViolet", logo chữ **N** sóng âm (giữ logo N dù tên là Vinyl).
- Chạy ở **https://nhac.lethiendat0505.workers.dev**: Cloudflare Worker phục vụ cả trang lẫn API.
- Nhạc trong máy: IndexedDB (+ liên kết thư mục bằng File System Access, đọc .lrc đi kèm).
- **Thư viện chung** cho 2–3 người quen: file trên **Backblaze B2** (gói miễn phí 10 GB), mục lục trên **Cloudflare KV**, đăng nhập bằng **mã mời** (cookie HttpOnly).
- Người dùng chính: điện thoại **POCO X6 Pro (HyperOS)**. Một bạn trong nhóm dùng iPhone.

## Cấu trúc
- `docs/index.html`: **toàn bộ app** (HTML + CSS + JS trong 1 file, ~3000 dòng).
- `docs/sw.js`: service worker (lấy mạng trước, mất mạng thì dùng bản lưu).
- `docs/manifest.webmanifest`, `docs/icon-*.png`: thông tin cài app và icon.
- `worker/index.js`: API.
  - `/api/login`, `/api/logout`, `/api/me`, `/api/library`.
  - `/api/songs/<id>`, `/api/covers/<id>`, `/api/lyrics/<id>`.
  - `/api/art/<id>` (lưu ảnh bìa từ link iTunes/CoverArtArchive).
  - `/api/discover` (ca sĩ tương tự qua Deezer).
  - `/api/playlists[/<id>]` (playlist chung).
- `wrangler.jsonc`: tên worker `nhac`, KV `INDEX`, assets `./docs`.
- `scripts/wr.ps1`: chạy wrangler. `scripts/invite.ps1`: tạo/thu hồi mã mời.
- `tests/`: kiểm thử Worker với KV/B2 giả, và `mock-server.mjs` (chạy app thật ở http://localhost:8787 với dữ liệu giả).

## Việc hay làm
- Chạy kiểm thử: `node tests/run-all.mjs` (cần Node 20+).
- Chạy thử app: `node tests/mock-server.mjs`, mở http://localhost:8787. Mã đăng nhập thử nằm trong file mock-server, **chỉ dùng cho bản thử**.
- Đưa lên mạng: `powershell -File .\scripts\wr.ps1 deploy`, rồi `git push`.
- **Mỗi lần sửa `docs/`**:
  - Tăng **cùng lúc** `window.APP_VER` trong index.html và `VERSION` trong sw.js (vd. v28 → v29).
  - App tự so 2 số này để tự cập nhật trên điện thoại.
- Mã mời:
  - Tạo mã: `powershell -File .\scripts\invite.ps1 -Name "Tên"`. Thêm `-Owner` nếu là chủ thư viện.
  - Thu hồi: `-Remove "Tên"`. Xem danh sách: `-List`.

## Bí mật: KHÔNG BAO GIỜ đưa vào repo hay vào khung chat
- Secret của Worker đã nằm sẵn trên Cloudflare: `B2_KEY_ID`, `B2_APP_KEY`, `B2_ENDPOINT`, `B2_BUCKET`, `ACCESS_KEYS`.
  - Chỉ cần `wr.ps1 login` là deploy được, không phải nhập lại.
  - Nếu phải đặt lại: `wr.ps1 secret put <TÊN>`, **để người dùng tự dán giá trị vào terminal**.
- `access-keys.json` (bản băm mã mời + tên) nằm ở **thư mục cha của repo**, không có trên GitHub.
  - Máy mới phải chép tay file này sang.
  - Thiếu file thì `invite.ps1` từ chối chạy, vì nếu chạy sẽ ghi đè làm mất mã của bạn bè.
- Nếu người dùng lỡ dán khóa hay mã mời vào chat: **không dùng**, khuyên họ đổi khóa hoặc thu hồi mã.

## Những điều đã học (đừng lặp lại lỗi)
- **Cloudflare (máy chủ HKG) bị chặn khi gọi ra ngoài:**
  - Deezer chặn phần bài hát và nghe thử, chỉ còn tìm ca sĩ và ca sĩ tương tự.
  - iTunes và MusicBrainz trả lỗi 429 (quá nhiều yêu cầu).
  - Vì vậy **tìm ảnh bìa và bài khám phá chạy trên điện thoại/trình duyệt**; máy chủ chỉ tải ảnh từ các tên miền cho phép (`ART_HOSTS`).
- **Điện thoại không dùng Web Audio** (`canBeat` = chỉ máy tính), vì dễ làm tắt nhạc khi thoát app. Vòng sóng quanh đĩa than và nhịp "thở" của Ambient trên điện thoại là **mô phỏng**.
- **POCO/HyperOS:**
  - Thanh điều khiển nhạc nằm ở **Trung tâm điều khiển** (vuốt từ góc phải trên xuống).
  - Icon chữ N cũ từng mở bằng trình duyệt khác (không phải Chrome), làm nhạc tắt khi thoát app. App có dải nhắc "Mở bằng Chrome" và ô **Tùy chỉnh → Nâng cao → Kiểm tra thông báo** để chẩn đoán.
  - Cài app bị kẹt thì dùng **⋮ → Thêm vào màn hình chính → Tạo lối tắt**. Thiếu icon thì bật quyền **Lối tắt trên màn hình chính** cho Chrome.
- KV chậm đồng bộ (tới khoảng 60 giây). App giữ danh sách thêm/xóa tạm trong 5 phút (`pending`) để không thấy bài "nhảy lại".
- Sửa file bằng heredoc trong Git Bash sẽ **làm mất dấu `\`** (vd. `\n`, `\d` trong regex). Nên dùng công cụ Edit/Write, hoặc viết script Python ra file rồi mới chạy.
- Đừng giúp tải nhạc lậu (vd. Spotify sang MP3). Gợi ý nguồn hợp pháp.

## Đã hoãn (chỉ làm khi người dùng nhắc)
- **Tự nén khi tải lên:** FLAC/WAV sang AAC 256 kbps, giữ nguyên MP3/M4A, có công tắc "Giữ bản gốc". Làm khi thư viện gần đầy 10 GB.
