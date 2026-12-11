# PROJECT STATE — Trạng thái dự án (cập nhật cuối mỗi vòng)

> **Cập nhật lần cuối:** Vòng 0 — Nền tảng + khung monorepo + schema DB + LLM service.
> **Backlog task:** xem [`BACKLOG.md`](./BACKLOG.md) · **Giao thức loop:** xem [`LOOP.md`](./LOOP.md)

## 1. Tổng quan sản phẩm

App **viết truyện tự động** bằng LLM cục bộ, gồm 3 phần trong **1 monorepo**:

- **`services/llm`** — llama-server chạy riêng (OpenAI-compatible API), model chính
  `Ternary-Bonsai-2.5-27B Q2_0` (writer + orchestrator + reviewer); ứng viên thay thế
  Aion-RP / NeuralDaredevil / EtherealRainbow (xem `MODELS.md`).
- **`services/tts`** — VieNeu-TTS (ONNX **int8, CPU-only**) đọc truyện thành tiếng,
  `127.0.0.1:8001`; VRAM để dành cho LLM.
- **`services/comfyui`** — sinh ảnh minh hoạ SDXL (Obsidian Anise v1 + Manga Ink LoRA +
  IP-Adapter FaceID + ControlNet OpenPose), bật khi cần, low-VRAM.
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

## 4. Trạng thái theo vòng (chi tiết task: xem `BACKLOG.md`, log: `PROGRESS_LOG.md`)

- [x] **Vòng 0** — Nền tảng: khung monorepo, `require.txt`, schema DB, LLM service, env,
      backend API (CRUD + SSE generate), frontend UI (library + reader + dashboard).
- [ ] **Vòng 1** — Chạy llama-server + test end-to-end sinh chương qua UI. (T1.1–T1.4)
- [ ] **Vòng 2** — PWA offline (Dexie), chỉnh sửa chương, tối ưu UX. (T2.1–T2.4)
- [ ] **Vòng 3** — Rolling summary pipeline, context management, regenerate. (T3.1–T3.3)
- [ ] **Vòng 4** — Realtime job queue, multi-story management, batch. (T4.1–T4.3)
- [ ] **Vòng 5** — Tối ưu GPU, export. (T5.1–T5.3)
- [ ] **Vòng 6** — Model Lab: Bonsai 2.5 27B Q2_0 làm model DUY NHẤT (writer + orchestrator
      + reviewer, tách vai theo system prompt/params — BNS-06), reload pipeline khi đổi
      model (V6.9), MTP (BNS-08). Chi tiết: `MODELS.md`.
      → BNS-01→BNS-04 xong (model + benchmark + params). BNS-05 (integration settings +
      system routes + health model) vừa xong 2026-12-11. Còn: BNS-06/07/08, V6.9, V6.10.
- [ ] **Vòng 7** — Validation pipeline: LANGUAGE_MIXING / REPETITION / WORD_LOOP /
      FORMAT_ERROR / CONTINUITY_ERROR / EMPTY_OUTPUT + AI Review + regenerate loop.
- [ ] **Vòng 8** — Character Cards, Lorebook, Author's Note, Chat History (story events).
- [ ] **Vòng 9** — TTS service (VieNeu-TTS CPU int8): đọc đoạn bôi đen + đọc toàn chương
      (chia khổ), cache, highlight. (TTS-01→05)
- [ ] **Vòng 10** — Sinh ảnh minh hoạ (ComfyUI + Obsidian Anise v1 SDXL + Manga Ink LoRA +
      IP-Adapter FaceID + ControlNet OpenPose, 8GB low-VRAM). (IMG-01→02)

## 5. Việc đang làm / tiếp theo

**Việc tiếp theo:** task `BNS-06` (phân công Bonsai vào pipeline theo pha — planning/
writing/review) trong `BACKLOG.md`. Phần planning/writing/summarize đã tách vai trong
`llmPhases.ts` + `generationService.ts` từ BNS-05; còn thiếu pha **review** (V7.4) và
cập nhật SSE event ghi rõ pha nào. Sau đó: `T1.1` smoke test llama-server (Vòng 1) khi
model được chạy lại.

## 6. Địa chỉ nhanh

- Model: `assets/models/Ternary-Bonsai-2.5-27B-Q2_0.gguf` (7.15 GiB, gitignore)
- llama.cpp: `vendor/llama.cpp/bin/` (gitignore)
- Cấu hình 8GB: `scripts/run-llama-server-8gb.ps1`
- Prompt format model: `__SYSTEM__: ... __USER__: ... __ASSISTANT__: ...`, temp 0.7
