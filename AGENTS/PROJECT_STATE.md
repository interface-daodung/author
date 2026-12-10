# PROJECT STATE — Trạng thái dự án (cập nhật cuối mỗi vòng)

> **Cập nhật lần cuối:** Vòng 0 — Nền tảng + khung monorepo + schema DB + LLM service.

## 1. Tổng quan sản phẩm

App **viết truyện tự động** bằng LLM cục bộ, gồm 3 phần trong **1 monorepo**:

- **`services/llm`** — llama-server chạy riêng (OpenAI-compatible API), dùng model
  `Aion-RP-3.1-8B` (Q4_K_M) trên GPU 8GB.
- **`apps/server`** — backend Node/Express: quản lý truyện/chương/cảnh, pipeline sinh
  chương bằng AI (outline → chương → cảnh), tóm tắt, lưu DB.
- **`apps/web`** — frontend React/Vite + Tailwind + Font Awesome: **giao diện truyện**
  (thư viện, đọc chương, đổi chương) + dashboard quản trị + theo dõi job realtime.

## 2. Nguyên tắc kiến trúc (bất biến)

| # | Nguyên tắc | Lý do |
|---|-----------|-------|
| 1 | File tạm/model/binary tải về luôn nằm **trong dự án** | Luật 1 trong `README.md` |
| 2 | llama.cpp **portable, nhúng qua service riêng** | Luật 2 |
| 3 | Mọi deps khai báo trong `require.txt` (root) | Luật 3 |
| 4 | `make install` idempotent, không tải trùng | Luật 4 |
| 5 | **DB-agnostic**: repo pattern, chỉ đổi driver | Yêu cầu người dùng |
| 6 | **LLM server = service riêng**, gọi qua HTTP | Yêu cầu người dùng |
| 7 | UI dùng **Tailwind + bảng màu config được**, không nhúng CSS inline | Yêu cầu người dùng |
| 8 | Icon dùng **Font Awesome** | Yêu cầu người dùng |
| 9 | **Không đăng nhập** | Yêu cầu người dùng |
| 10 | Code **từng vòng**, lưu tiến độ ở `AGENTS/` | Yêu cầu người dùng |

## 3. Stack kỹ thuật (đã chốt)

- **Backend:** Node 22 + TypeScript + Express + `ws` (realtime) + `better-sqlite3`.
- **DB abstraction:** `db/client.ts` (driver) + `db/repositories/*` (nghiệp vụ).
  → Chuyển PostgreSQL: viết `PostgresClient` implements cùng interface, đổi 1 dòng env.
- **Frontend:** Vite + React 18 + TS + Tailwind + Font Awesome + Zustand + Dexie (offline) + SSE.
- **LLM:** llama.cpp b12977 CUDA 13.5 (prebuilt) — `services/llm` chạy `llama-server`.

## 4. Trạng thái theo vòng (xem `PROGRESS_LOG.md` để biết chi tiết)

- [x] **Vòng 0** — Nền tảng: khung monorepo, `require.txt`, schema DB, LLM service, env,
      backend API (CRUD + SSE generate), frontend UI (library + reader + dashboard).
- [ ] **Vòng 1** — Chạy llama-server + test end-to-end sinh chương qua UI.
- [ ] **Vòng 2** — PWA offline (Dexie), chỉnh sửa chương, tối ưu UX.
- [ ] **Vòng 3** — Rolling summary pipeline, context management, multi-scene refine.
- [ ] **Vòng 4** — Realtime job queue (WebSocket), multi-story management.
- [ ] **Vòng 5** — Tối ưu GPU, batch generation, export.

## 5. Việc đang làm / tiếp theo

**Tiếp theo (Vòng 1):** Chạy `make -f Makefile run-server` (llama-server), rồi mở UI
tạo truyện mới → bấm "Viết chương mới" → xem AI sinh chương realtime qua SSE.

## 6. Địa chỉ nhanh

- Model: `assets/models/Aion-RP-3.1-8B-Q4_K_M.gguf` (4.58 GB, gitignore)
- llama.cpp: `vendor/llama.cpp/bin/` (gitignore)
- Cấu hình 8GB: `scripts/run-llama-server-8gb.ps1`
- Prompt format model: `__SYSTEM__: ... __USER__: ... __ASSISTANT__: ...`, temp 0.7
