# PROGRESS LOG — Nhật ký từng vòng làm việc

> Mỗi vòng ghi lại: **mục tiêu · đã làm · cách chạy · kết quả · lỗi & cách sửa · việc lại**.
> Newest first. Đây là "bộ nhớ" để người/agent khác nối tiếp mà không mất ngữ cảnh.

---

## Harness hardening + job queue/cancel + eval 3 model

**Ngày:** 2026-12-12
**Trạng thái:** ✅ Code xong — ⚠ **chưa verify runtime** (máy dev không có Node/npm/GPU)

### Mục tiêu
Sửa các lỗi "harness" cơ bản, chuẩn hóa luật test + luật commit, thêm hàng đợi job có
ưu tiên/hủy, và chuẩn bị harness để test cả 3 model LLM về khả năng viết truyện.

### Đã làm
- **Luật & tài liệu:** root `AGENTS.md`; `AGENTS/TESTING.md` (3 tầng test, mock LLM,
  DoD); `AGENTS/COMMITS.md` (Conventional Commits, 1 task = 1 commit); `AGENTS/DECISIONS.md`
  (ADR-001 sidecar vs nhúng, ADR-002 queue/cancel, ADR-003 eval model, ADR-004 bỏ
  `packages/shared`); cập nhật `README.md` (Luật 2 = sidecar), `AGENTS/README.md`,
  `LOOP.md`, `PROJECT_STATE.md`, `BACKLOG.md`.
- **Harness:** `scripts/verify.ps1` (`make verify`), `scripts/smoke.ps1` (`make smoke`),
  `.githooks/commit-msg` + `.githooks/pre-commit` + `scripts/install-git-hooks.ps1`
  (`make hooks`), CI `.github/workflows/ci.yml`, `Makefile` targets mới.
- **Queue/cancel:** `services/progress.ts`, `services/jobQueue.ts` (tuần tự 1 job,
  persist progress, SSE history replay, `AbortController` cancel, pause/resume,
  recover sau restart); `routes/jobs.ts` (`GET /api/jobs`, `GET /:id/events`,
  `POST /:id/cancel`); `routes/stories.ts` chuyển generate sang queue; `index.ts` wiring
  + graceful shutdown; `jobRepository.listByStatus` + status `cancelled`.
- **Generation:** gom toàn bộ scene trong bộ nhớ rồi mới ghi chapter/scenes (transaction
  nếu có + cleanup khi lỗi) → không còn chapter rỗng; nhận `AbortSignal`, kiểm tra trước
  mỗi pha; bỏ SSE error trùng.
- **LLM client:** timeout + retry/backoff cho non-stream, tôn trọng abort, sửa parse SSE
  (`data:` không bắt buộc space).
- **Model Lab:** `services/modelRegistry.ts` (đọc `require.txt`), `services/modelReloader.ts`,
  `GET /api/system/models` + `POST /api/system/reload-model` (pause queue → switch →
  resume), `scripts/run-model-8gb.ps1`, `scripts/switch-model.ps1`,
  `scripts/eval-models.ps1`, `scripts/eval-story.mjs`, `evals/prompts/story-vi.json`
  (10 prompt tiếng Việt: mở đầu, đối thoại, miêu tả, hành động, cao trào, kết, kinh dị,
  hài, lãng mạn, dàn ý JSON).
- **UI:** Reader có nút **Hủy** + banner lỗi; Dashboard có **Model Lab** (đặt mặc định /
  nạp lại model, trạng thái queue); `types.ts`/`api.ts` cập nhật.
- **Fix lặt vặt:** bỏ workspace ảo `packages/shared` (root + lockfile), thêm `src/db/reset.ts`
  cho script `db:reset`.
- **Test:** `textUtils.test.ts`, `jobQueue.test.ts` (tuần tự, cancel chờ/chạy, lỗi,
  recover), `generationService.test.ts` (happy path, abort trước/giữa, lỗi DB → cleanup),
  dùng mock LLM + store in-memory.

### Cách chạy
```bash
npm install
make -f Makefile hooks       # cài git hook
make -f Makefile verify      # typecheck + test + build
make -f Makefile run-bonsai  # máy GPU
make -f Makefile smoke       # E2E thật (máy GPU)
make -f Makefile eval-models # chấm 3 model (máy GPU)
```

### Kết quả
- ✅ Đã code đầy đủ + test (mock).
- ⚠ **Chưa chạy được** `npm run verify` trong môi trường này vì `node`/`npm` không có
  trên PATH → cần chạy lại trên máy có Node trước khi tin tưởng hoàn toàn.
- ⚠ Eval 3 model + smoke cần GPU/model thật → chưa có số liệu, để cho lần chạy trên máy GPU.

### Việc lại
- Chạy `npm run verify` trên máy có Node; sửa nếu typecheck/test báo lỗi.
- Chạy `make eval-models` + ghi điểm vào `AGENTS/MODELS.md` (BNS-07).
- BNS-06: pha review (AI-as-judge). T4.1 mở rộng: auto-resume job sau restart.

---

## BNS-05 — Tích hợp model active vào backend + web app

**Ngày:** 2026-12-11
**Trạng thái:** ✅ Hoàn thành

### Mục tiêu
Bonsai 2.5 27B là model DUY NHẤT; backend/web cần biết model nào đang chạy và cho phép
đổi model active (chỉ tên gửi kèm request — reload process thật sự là V6.9).

### Đã làm
- `SettingsRepository` (bảng `settings` key-value, `ON CONFLICT` — DB-agnostic).
- Route `routes/system.ts`: `GET /api/system/model` (active/configured/runtime),
  `POST /api/system/model` (đổi + persist).
- `LlmClient`: `attachSettings()` + `syncModel()` (đọc settings khi server start),
  `setModel()`/`modelId`, `GenerateOptions.model` ghi đè tên model mỗi request.
- `/api/health` trả thêm `llm.activeModel`, `llm.endpoint`, `llm.reasoningEffort`.
- Web: `api.getModel/setModel`, `HealthResponse` type, Dashboard hiển thị model active
  trong card LLM Server.
- Bonus từ working tree trước đó: `llmPhases.ts` (profile planning/writing/summarize/review),
  `textUtils.ts` (`stripThinking`/`cleanLlmOutput`), pipeline generationService dùng
  1-model + parse JSON loose có retry.

### Verify
- `npm run typecheck` PASS (server + web).
- `curl /api/health` → `{ok:true, db:'sqlite', llm:{...}}`; model active = Bonsai.
- `POST /api/system/model {NeuralDaredevil-8B}` → `GET` phản ánh đúng; đổi lại Bonsai OK.
- Restart server → settings persist trong SQLite, syncModel đọc lại đúng.
- LLM offline (không chạy llama-server) → `llm.ok:false`, message rõ; pipeline
  generate vẫn trả SSE event `error` đúng format (không crash).

### Lỗi & cách sửa
- Escape PowerShell khi nhiều lệnh `;` → dùng `node -e "fetch(...)"` cho test nhanh.
- Server cũ giữ port 3000 → kill PID trước khi restart.

### Việc lại
- BNS-06: nối pha **review** (V7.4 AI-as-judge) + SSE event ghi rõ pha nào.
- V6.9: reload llama-server thật sự khi đổi model file.
- T1.1–T1.4 (Vòng 1) cần llama-server chạy lại để test end-to-end.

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
- ✅ Tải + verify SHA256 cả 3 model LLM:
  Bonsai Q2_0 7.15GiB, NeuralDaredevil Q4_K_M 4.58GiB, EtherealRainbow Q4_K 4.58GiB.
- ✅ Smoke test Bonsai: load vừa 8GB VRAM, **~40 tok/s**, output tiếng Việt chuẩn.
- ⚠️ Bonsai chạy **thinking mode** (suy luận tiếng Anh bọc `[Start thinking]...[End thinking]`)
  → backend phải strip phần thinking, chỉ lấy đáp án cuối.

### Lỗi & cách sửa
- `hf download` fail: `'charmap' codec can't encode '\u1ef1'` do đường dẫn Unicode `D:\dự án\...`
  → fix bằng `$env:PYTHONUTF8=1; $env:PYTHONIOENCODING=utf-8` (đã thêm vào `install.ps1`).
- Commit nhầm 2 file json model TTS vào git → `git rm --cached` + bổ sung `.gitignore`.
- `install.ps1` so sha với `'-'` sẽ tải lại vô hạn → cho phép `sha '-'` = có sẵn, không verify.
- **Nhầm hash:** lần đầu điền *xetHash* (không phải sha256) cho EtherealRainbow + 5 file TTS.
  Verify thực tế phát hiện mismatch → sửa `require.txt` dùng đúng **LFS oid** (sha256), đã khớp 100%.
- Nhiều `hf download` cùng thư mục gây "Still waiting to acquire lock" → chạy tuần tự/kiên nhẫn,
  lock tự nhả khi process trước xong.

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
