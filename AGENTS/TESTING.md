# TESTING.md — Luật kiểm thử

> Mục tiêu: **mọi thay đổi logic phải có test chạy được mà không cần GPU / model thật**.
> Máy dev (không có model) vẫn phải chạy được toàn bộ test suite.

## 1. Ba tầng kiểm thử

| Tầng | Chạy ở đâu | Cần gì | Mục đích |
|------|-----------|--------|----------|
| **Unit test** | `npm test` (root) | Node ≥ 20, không cần model | Logic thuần: text, queue, cancel, pipeline với LLM giả |
| **Typecheck + build** | `npm run verify` | Node ≥ 20 | Bắt lỗi type/import trước khi commit |
| **Smoke E2E** | `make smoke` | llama-server + model thật | Xác nhận sinh chương thật qua HTTP/SSE |

- Test tự động **không được** gọi LLM thật, không đọc/ghi DB thật, không phụ thuộc mạng.
- Test E2E (smoke) chỉ chạy trên máy GPU; **không** đưa vào CI.

## 2. Quy tắc viết test

1. Dùng **Node built-in test runner** (`node:test` + `node:assert/strict`) — không thêm
   framework mới khi chưa cập nhật `require.txt`/lockfile.
2. File test đặt cạnh module: `foo.ts` → `foo.test.ts`, import bằng đuôi `.js`
   (theo `moduleResolution: bundler` của repo).
3. **Mock LLM**: implement `LlmLike` (xem `generationService.test.ts`) thay vì gọi mạng.
4. **Mock store**: implement `JobStore` in-memory (xem `jobQueue.test.ts`) thay vì SQLite.
5. Mỗi test phải **độc lập**, không phụ thuộc thứ tự; không để timer/handle treo
   (job chờ phải được `cancel()` ở cuối test).
6. Tên test tiếng Việt, mô tả **hành vi** chứ không mô tả implementation:
   `'JobQueue: hủy job đang chạy qua AbortSignal'`.
7. Test lỗi phải khẳng định **trạng thái cuối** (DB/queue/event), không chỉ `throws`.

## 3. Bắt buộc có test cho

- Hàm xử lý text/LLM output (`textUtils`).
- Hàng đợi job: tuần tự, hủy khi chờ, hủy khi chạy, lỗi, recover sau restart.
- Pipeline sinh chương: happy path, abort trước/giữa chừng, lỗi ghi DB
  (**không để chapter rác**).
- Mọi bug fix: thêm test tái hiện bug trước khi sửa (regression test).

## 4. Lệnh

```powershell
# Toàn bộ unit test (mock LLM — chạy được trên máy dev)
npm test

# Typecheck + test + build
npm run verify
make verify

# Chỉ typecheck
npm run typecheck

# Smoke thật (cần llama-server + model, KHÔNG chạy trên máy dev)
make smoke
```

## 5. Definition of Done (DoD) cho mọi task

- [ ] `npm run typecheck` PASS.
- [ ] `npm test` PASS (test mới cho logic mới).
- [ ] `npm run build` PASS (trừ task chỉ sửa docs).
- [ ] Không có `console.log` debug sót lại.
- [ ] Đã ghi kết quả verify vào `AGENTS/PROGRESS_LOG.md`.

> Nếu máy không có Node/model: ghi rõ **"chưa verify runtime"** trong log và đánh dấu
> task tương ứng `[~]`, **không** đánh `[x]` như đã kiểm chứng.
