# PROGRESS LOG — Nhật ký từng vòng làm việc

> Mỗi vòng ghi lại: **mục tiêu · đã làm · cách chạy · kết quả · lỗi & cách sửa · việc lại**.
> Newest first. Đây là "bộ nhớ" để người/agent khác nối tiếp mà không mất ngữ cảnh.

---

## Vòng 6/9/10 kickoff — Tải model + dựng service TTS (chuẩn bị)

**Ngày:** 2026-12-10
**Trạng thái:** 🚧 Đang làm (tải model LLM chạy nền)

### Mục tiêu
Chuyển sang Bonsai 2.5 27B làm model duy nhất (Aion-RP sinh tiếng Anh quá nhiều),
thêm service TTS (CPU int8) và khai báo Vòng 10 (sinh ảnh ComfyUI).

### Đã làm
- Chốt kiến trúc **1 model tại 1 thời điểm**; Bonsai Q2_0 = writer + orchestrator + reviewer
  (tách vai theo system prompt/params). Ứng viên thay thế: NeuralDaredevil, EtherealRainbow.
- Cập nhật `AGENTS/MODELS.md`, `AGENTS/BACKLOG.md` (V6.9 model-swap, V7 validation, V8 lorebook,
  **V9 TTS** TTS-01→05, **V10 ảnh** IMG-01→02).
- `require.txt`: khai báo Bonsai Q2_0, NeuralDaredevil Q4_K_M, EtherealRainbow Q4_K (sha256 từ LFS),
  VieNeu-TTS int8 (7 file onnx/data) + MOSS codec.
- Vendor `services/tts/vieneu` (fork user), `scripts/run-tts-server.ps1`, `make run-tts`,
  `services/tts/README.md`.
- `.gitignore`: chặn `services/tts/model/`, `services/comfyui/models/`, `*.onnx`, `*.data`, `*.npz`.

### Kết quả
- ✅ Tải xong VieNeu-TTS int8 (~158MB) vào `services/tts/model/` (backbone 99MB, heads 50MB, codec 42MB).
- ⏳ Đang tải Bonsai Q2_0 (7.25GB), NeuralDaredevil (4.92GB), EtherealRainbow (4.92GB) — nền.

### Lỗi & cách sửa
- `hf download` fail: `'charmap' codec can't encode '\u1ef1'` do đường dẫn Unicode `D:\dự án\...`
  → fix bằng `$env:PYTHONUTF8=1; $env:PYTHONIOENCODING=utf-8` (đã thêm vào `install.ps1`).
- Commit nhầm 2 file json model TTS vào git → `git rm --cached` + bổ sung `.gitignore`.
- `install.ps1` so sha với `'-'` sẽ tải lại vô hạn → cho phép `sha '-'` = có sẵn, không verify.

### Việc lại
- Verify SHA256 3 model LLM sau khi tải xong (BNS-03).
- BNS-04 benchmark Bonsai; TTS-01 chạy `vieneu/uv sync` + test `/stream`; tiến tới Vòng 7 (validator).

---

## Vòng 0 — Nền tảng + khung monorepo + schema + LLM service

**Ngày:** 2026-12-10
**Trạng thái:** ✅ Hoàn thành

### Mục tiêu
Dựng khung dự án chạy được ngay: monorepo, cấu hình DB-agnostic, env, và service LLM
tách riêng để backend gọi được.

### Đã làm
- Tạo khung monorepo: `apps/server`, `apps/web`, `services/llm`, root config.
- Schema DB SQL chuẩn (bảng: `stories`, `chapters`, `scenes`, `summaries`, `jobs`,
  `settings`) → `apps/server/db/schema.sqlite.sql`.
- Lớp DB abstraction: `db/client.ts` (interface) + `db/sqlite.ts` (driver better-sqlite3).
- Repositories: Story, Chapter, Scene, Summary, Job (DB-agnostic business layer).
- Client llama-server OpenAI-compatible: `services/llmClient.ts` (stream + non-stream).
- Generation service: pipeline sinh chương AI (outline → scenes → summarize).
- Express routes: CRUD stories/chapters + SSE generate endpoint.
- `.env.example` + load env qua `dotenv`.
- Frontend: Vite + React + TS + Tailwind + Font Awesome + routing.
  - Layout với sidebar (thư viện + dashboard).
  - Library page: grid stories, create modal.
  - Reader page: đọc chương, sidebar chapter list, generate modal với progress SSE.
  - Dashboard: health status, story overview.
- Cập nhật `Makefile` (thêm targets dev, dev-server, dev-web, build).
- `services/llm/README.md` — hướng dẫn chạy llama-server.

### Cách chạy
```bash
npm install                             # cài deps (root workspace)
make -f Makefile install                # tải model + llama.cpp (idempotent)
make -f Makefile run-server             # llama-server @ :8080 (service LLM riêng)
make -f Makefile dev-server             # API @ :3000
make -f Makefile dev-web                # UI @ :5173
# hoặc cùng lúc:
make -f Makefile dev                    # chạy cả server + web
```

### Kết quả
- ✅ Backend compile + chạy OK (test CRUD thành công: tạo story, list, tạo chapter).
- ✅ Frontend compile clean (TypeScript, no errors).
- ✅ DB abstraction: chỉ cần viết `PostgresClient` để đổi engine.
- ✅ LLM client: gọi llama-server qua OpenAI API (stream SSE).

### Lỗi & cách sửa
- TS error: `countWords` declared async → fix bỏ async (pure function).
- TS error: `jobs.update` Pick type không đủ → fix mở rộng patch type.
- PowerShell timeout khi chạy server foreground → dùng background.

### Việc lại (todo)
- ~~Vòng 1~~ đã gộp vào vòng 0 (backend API + frontend UI cơ bản đã xong).
- **Vòng 1 tiếp theo:** Chạy llama-server + test end-to-end sinh chương qua UI.
- **Vòng 2:** PWA offline (Dexie), tối ưu UI/UX, thêm chỉnh sửa chương.
- **Vòng 3:** Rolling summary pipeline hoàn thiện, context management.

---
