# DECISIONS.md — Nhật ký quyết định kiến trúc (ADR)

Mỗi quyết định lớn ghi 1 mục: bối cảnh → quyết định → hệ quả. Khi mâu thuẫn tài liệu,
**file này là nguồn sự thật** cho các điểm đã chốt.

---

## ADR-001 — LLM chạy dạng sidecar `llama-server`, không nhúng in-process

- **Bối cảnh:** `README.md` (bản cũ) ghi "Luật 2: nhúng trực tiếp llama.cpp"; `AGENTS/`
  và code thực tế lại gọi `llama-server` qua HTTP. `TECH_PLAN.md` còn ghi Rust/axum.
- **Quyết định:** Runtime hiện tại là **sidecar**: binary portable trong
  `vendor/llama.cpp/bin/llama-server.exe`, chạy local `127.0.0.1:8080`, backend gọi qua
  OpenAI-compatible API. Đây là kiến trúc **đã hoạt động** và được giữ cho tới khi có
  lý do rõ ràng để nhúng.
- **Hệ quả:**
  - `README.md` Luật 2 đã cập nhật theo sidecar.
  - "Nhúng in-process" là **hướng dài hạn tùy chọn** (Phase 5), không phải điều kiện
    của bản hiện tại.
  - Vẫn giữ nguyên tắc self-contained: binary + model nằm trong dự án, khai báo
    `require.txt`.

## ADR-002 — Job queue trong tiến trình, concurrency = 1, hủy được

- **Bối cảnh:** GPU 8GB chỉ chứa 1 model + 1 context. Hai request generate song song
  tranh VRAM → OOM. Chưa cần worker/Redis ở quy mô máy đơn.
- **Quyết định:**
  - `JobQueue` chạy **tuần tự 1 job/lần**, persist trạng thái/progress vào bảng `jobs`.
  - Mỗi job có `AbortController`; `POST /api/jobs/:id/cancel` hủy job chờ hoặc đang chạy.
  - SSE replay history để reload trang không mất tiến trình.
  - **Không** auto-cancel khi client ngắt SSE (mất mạng không làm mất chương đang viết).
  - Server restart: job dở dang bị đánh dấu `error` (chưa auto-resume).
- **Hệ quả:** đơn giản, đủ cho máy đơn; auto-resume/worker tách rời để dành task T4.1 mở rộng.

## ADR-003 — Kiểm thử 3 model qua eval harness, không tự động trong CI

- **Bối cảnh:** Cần so sánh Bonsai, NeuralDaredevil, EtherealRainbow về khả năng viết
  truyện tiếng Việt. Máy dev **không chạy được model**.
- **Quyết định:**
  - Unit test dùng **mock LLM** (không cần model).
  - Đánh giá chất lượng model dùng `scripts/eval-story.mjs` + `evals/prompts/story-vi.json`,
    chạy trên máy GPU với `llama-server` đang phục vụ.
  - `POST /api/system/reload-model` + `scripts/switch-model.ps1` để đổi model nhanh.
  - Kết quả ghi vào `AGENTS/MODELS.md`, kèm mã lỗi (LANGUAGE_MIXING, REPETITION…).
- **Hệ quả:** CI xanh không cần GPU; đánh giá model là bước thủ công có chủ đích.

## ADR-004 — Bỏ workspace ảo `packages/shared`

- **Bối cảnh:** root `package.json` + lockfile khai báo `packages/shared` nhưng thư mục
  không tồn tại → `npm run build` fail.
- **Quyết định:** Bỏ workspace này khỏi `package.json` và `package-lock.json`. Type dùng
  chung tạm khai báo trong từng app (`apps/web/src/types.ts`).
- **Hệ quả:** build chạy được; nếu sau này cần shared package thật thì tạo đầy đủ
  (`package.json` + `tsconfig.json` + build) rồi mới thêm lại workspace.
