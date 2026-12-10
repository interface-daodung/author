# BACKLOG — Hàng đợi công việc (task queue)

> **Cách dùng:** Agent/người làm việc chọn task **đầu tiên** có trạng thái `[ ]` (chưa làm),
> theo đúng thứ tự ưu tiên trong từng vòng. Sau khi xong: đổi `[ ]` → `[x]`, ghi ngày + commit
> vào dòng task, và thêm mục vào `PROGRESS_LOG.md`.
>
> **Trạng thái:** `[ ]` chưa làm · `[~]` đang làm · `[x]` xong · `[!]` bị chặn (ghi lý do)
>
> **Quy tắc:** 1 task = 1 commit riêng (hoặc nhóm commit nhỏ cùng mục đích). Task nào không
> tự kiểm chứng được thì phải có bước "Verify" rõ ràng.

---

## Vòng 1 — Chạy thật + test end-to-end (ưu tiên cao nhất)

- [ ] **T1.1 — Smoke test llama-server từ backend**
  - Chạy `make -f Makefile run-server` (llama-server, port 8080).
  - Gọi `GET /health` của backend, xác nhận `llm.ok === true`.
  - Verify: curl backend health trả về llm online.

- [ ] **T1.2 — Test sinh chương end-to-end qua API**
  - Tạo truyện qua REST, gọi `POST /api/stories/:id/chapters/generate`, xem SSE stream.
  - Kiểm tra: progress events chạy đúng stage (outline → scene → summarize → done),
    chương được lưu DB với content + word_count > 0.
  - Verify: `GET /api/stories/:id/chapters` có chương mới, nội dung tiếng Việt hợp lý.

- [ ] **T1.3 — Test UI: tạo truyện → sinh chương → đọc**
  - Chạy `make -f Makefile dev` (backend + web).
  - Trên UI: tạo truyện, bấm "Viết chương mới", xem progress bar SSE realtime,
    đọc chương sau khi xong, chuyển dark/light theme.
  - Verify: toàn bộ flow không lỗi console, progress bar cập nhật %, chương hiển thị đẹp.

- [ ] **T1.4 — Xử lý OOM VRAM (nếu có)**
  - Nếu llama-server crash/OOM khi sinh chương (desktop dùng ~6.7GB/8GB VRAM):
    thử `-ngl 28 -c 4096` hoặc `--cache-type-k q8_0 --cache-type-v q8_0`.
  - Ghi kết quả benchmark vào `PROGRESS_LOG.md` + cập nhật `scripts/run-llama-server-8gb.ps1`
    nếu đổi tham số.

---

## Vòng 2 — PWA offline + chỉnh sửa chương + UX

- [ ] **T2.1 — Chỉnh sửa chương (edit UI)**
  - Backend: `PUT /api/stories/:id/chapters/:chapterId` (title, content) + recount word_count.
  - Frontend: nút sửa trong Reader, textarea chỉnh content, lưu + hiện lại prose.
  - Verify: sửa 1 chương, reload trang, nội dung giữ nguyên.

- [ ] **T2.2 — Xóa truyện / xóa chương**
  - Backend: `DELETE` endpoints + cascade scenes/summaries.
  - Frontend: nút xóa (có confirm) ở Library và Reader.

- [ ] **T2.3 — PWA offline (Dexie cache)**
  - Cài `dexie` + `vite-plugin-pwa`; cache danh sách truyện + chương đã đọc.
  - Reader đọc được chương đã cache khi offline; sync lại khi online.
  - Verify: tắt mạng vẫn đọc được chương đã mở.

- [ ] **T2.4 — UX polish**
  - Loading skeleton, empty state đẹp, toast thông báo (thay vì alert),
    tự scroll lên đầu chương, phím tắt điều hướng (←/→ đổi chương).

---

## Vòng 3 — Rolling summary + context management

- [ ] **T3.1 — Pipeline tóm tắt rolling**
  - Sau khi sinh xong chương: tạo summary chương từ scenes (đã có summarize stage —
    kiểm tra chất lượng), và lưu `summaries` bảng rolling cho toàn truyện.
  - Context khi sinh chương mới: title + synopsis + N summary gần nhất + 2 chương gần nhất
    (cắt theo token ngân sách `LLM_MAX_CONTEXT` trong env).
  - Verify: chương 5+ sinh ra nhớ nhân vật/sự kiện cũ (test bằng prompt có chi tiết cụ thể).

- [ ] **T3.2 — Regenerate chương (viết lại)**
  - Nút "Viết lại" trên Reader: giữ title/outline, sinh lại content scene bằng sceneRepository.

- [ ] **T3.3 — Tóm tắt thủ công cho truyện/chương**
  - Endpoint `POST /api/stories/:id/summarize` + nút trên UI.

---

## Vòng 4 — Realtime job queue + multi-story

- [ ] **T4.1 — Job queue persist**
  - Jobs bảng `jobs` đã có schema; nối vào generationService: tạo job khi generate,
    update status theo SSE event, restart server không mất job đang chạy (resume/retry).

- [ ] **T4.2 — Theo dõi tiến độ mọi truyện trên Dashboard**
  - Dashboard hiển thị job đang chạy (story nào, %, stage), bấm vào mở Reader tương ứng.

- [ ] **T4.3 — Sinh nhiều chương liên tiếp (batch)**
  - Checkbox "Viết tiếp N chương" trong modal generate; queue tuần tự.

---

## Vòng 5 — Tối ưu GPU + export

- [ ] **T5.1 — Benchmark + profile prompt**
  - Đo tok/s prefill/generation với các kích thước context; ghi vào PROGRESS_LOG;
    tinh chỉnh `-c`, `-ngl`, cache type trong `scripts/run-llama-server-8gb.ps1`.

- [ ] **T5.2 — Export truyện**
  - `GET /api/stories/:id/export?format=md|txt|epub` — tải file về (nút trên Reader).

- [ ] **T5.3 — PostgreSQL driver (khi cần)**
  - Viết `PostgresClient` implements cùng interface + `schema.pgsql.sql`;
    đổi `DB_DRIVER=postgres` trong env, **không sửa code nghiệp vụ**.

---

## Việc kỹ thuật nhỏ (xen kẽ, làm khi rảnh)

- [ ] **N1 — Tạo `packages/shared` workspace** (đang khai báo trong root package.json nhưng
  chưa tồn tại — chuyển type chung Story/Chapter sang đó).
- [ ] **N2 — ESLint + Prettier** cho cả 2 app.
- [ ] **N3 — Script test tự động** (vitest cho server: repository + generationService mock LLM).
- [ ] **N4 — README.md cập nhật ảnh chụp UI** khi giao diện ổn định.
