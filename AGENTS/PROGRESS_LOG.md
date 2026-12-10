# PROGRESS LOG — Nhật ký từng vòng làm việc

> Mỗi vòng ghi lại: **mục tiêu · đã làm · cách chạy · kết quả · lỗi & cách sửa · việc lại**.
> Newest first. Đây là "bộ nhớ" để người/agent khác nối tiếp mà không mất ngữ cảnh.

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
