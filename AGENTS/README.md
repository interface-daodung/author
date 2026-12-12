# AGENTS — Hướng dẫn cho người / agent khác nắm bắt dự án

Thư mục này là **bộ nhớ tiến độ** của dự án. Bất kỳ ai (người hay AI agent) vào làm
việc tiếp theo đều nên đọc các file sau trước khi code:

| File | Mục đích |
|------|----------|
| [`PROJECT_STATE.md`](./PROJECT_STATE.md) | **Hiện tại dự án đang ở đâu**, đã làm gì, còn gì, quyết định kiến trúc. |
| [`BACKLOG.md`](./BACKLOG.md) | **Hàng đợi task** theo vòng — chọn task `[ ]` đầu tiên để làm. |
| [`MODELS.md`](./MODELS.md) | **Ma trận mô hình AI** — model nào làm gì (writer/aux), params, benchmark. |
| [`LOOP.md`](./LOOP.md) | **Giao thức loop** — quy trình 5 bước (READ → PICK → DO → VERIFY → LOG) để chạy dài hạn. |
| [`TESTING.md`](./TESTING.md) | **Luật kiểm thử** — unit test mock LLM, smoke E2E riêng, DoD. |
| [`COMMITS.md`](./COMMITS.md) | **Luật commit** — Conventional Commits, 1 task = 1 commit, hook. |
| [`DECISIONS.md`](./DECISIONS.md) | **ADR** — quyết định kiến trúc đã chốt (sidecar, queue, eval). |
| [`PROGRESS_LOG.md`](./PROGRESS_LOG.md) | **Nhật ký từng vòng** (loop) — làm gì, chạy sao, lỗi gì, sửa sao. |

## Quy tắc làm việc

1. **Làm từng vòng nhỏ (vertical slice)** — mỗi vòng phải chạy được + ghi log vào `PROGRESS_LOG.md`.
2. **DB-agnostic**: mọi truy cập DB đi qua `apps/server/src/repositories/`. Chỉ đổi driver
   trong `db/client.ts` khi chuyển SQLite → PostgreSQL, **không sửa code nghiệp vụ**.
3. **LLM là service riêng (sidecar)**: backend gọi `llama-server` qua HTTP
   (OpenAI-compatible), không nhúng in-process — xem `DECISIONS.md` ADR-001.
4. **Không đăng nhập** — app dùng nội bộ, không có auth.
5. **Test trước khi commit**: `npm run verify`; test tự động dùng mock LLM (xem `TESTING.md`).
6. **File tạm / model / binary tải về** → nằm trong `.gitignore` (xem root `README.md` Luật 1–2).

## Lệnh thường dùng

```bash
# Cài + tải model/llama.cpp (chỉ lần đầu)
make -f Makefile install

# Cài git hook (một lần): commit-msg + pre-commit
make -f Makefile hooks

# Unit test (mock LLM, không cần GPU) + typecheck + build
make -f Makefile verify

# Chạy llama-server (sidecar) — port 8080
make -f Makefile run-bonsai
make -f Makefile run-model MODEL=neuraldaredevil

# Đổi model đang chạy / chấm 3 model (máy GPU)
make -f Makefile switch-model MODEL=etherealrainbow
make -f Makefile eval-models

# Chạy backend API — port 3000
cd apps/server && npm run dev

# Chạy frontend — port 5173
cd apps/web && npm run dev

# Chạy cả backend + frontend
make -f Makefile dev

# Smoke E2E thật (cần llama-server + model)
make -f Makefile smoke
```

## Muốn phát triển tiếp? (quick start cho agent)

1. Đọc `PROJECT_STATE.md` → biết dự án đang ở đâu.
2. Mở `BACKLOG.md` → tìm task `[ ]` đầu tiên **chưa làm**.
3. Làm theo giao thức trong `LOOP.md` (5 bước: READ → PICK → DO → VERIFY → LOG).
4. Xong 1 task: commit + push + đánh dấu `[x]` trong BACKLOG + ghi `PROGRESS_LOG.md`.
5. Lặp lại cho đến khi hết task hoặc gặp blocker (đánh dấu `[!]`, dừng, hỏi người dùng).
