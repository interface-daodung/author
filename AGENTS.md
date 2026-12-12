# AGENTS.md — Điểm vào cho agent (root)

Repo này dùng thư mục [`AGENTS/`](./AGENTS/) làm **bộ nhớ tiến độ**. Đọc theo thứ tự:

1. [`AGENTS/PROJECT_STATE.md`](./AGENTS/PROJECT_STATE.md) — dự án đang ở đâu, kiến trúc.
2. [`AGENTS/BACKLOG.md`](./AGENTS/BACKLOG.md) — chọn task `[ ]` đầu tiên.
3. [`AGENTS/LOOP.md`](./AGENTS/LOOP.md) — quy trình READ → PICK → DO → VERIFY → LOG.
4. [`AGENTS/TESTING.md`](./AGENTS/TESTING.md) — luật kiểm thử (mock LLM, chạy trên máy dev).
5. [`AGENTS/COMMITS.md`](./AGENTS/COMMITS.md) — luật commit (1 task = 1 commit).
6. [`AGENTS/DECISIONS.md`](./AGENTS/DECISIONS.md) — các quyết định kiến trúc đã chốt.
7. [`AGENTS/MODELS.md`](./AGENTS/MODELS.md) — ma trận model + params.
8. [`AGENTS/PROGRESS_LOG.md`](./AGENTS/PROGRESS_LOG.md) — nhật ký từng vòng.

## Luật cứng

- **1 task = 1 commit**, message Conventional Commits (`feat|fix|refactor|test|docs|chore`).
- Trước commit: `npm run verify` (typecheck + test + build). Chỉ sửa docs: `npm run typecheck`.
- Test tự động **không gọi LLM thật / DB thật**; dùng mock (`LlmLike`, `JobStore`).
- Không commit model/binary/DB runtime/`.tmp/`; mọi file tải về khai báo `require.txt`.
- Không force-push, không sửa lịch sử git.
- **LLM = sidecar `llama-server`** (xem `AGENTS/DECISIONS.md` ADR-001), backend gọi HTTP.

## Lệnh nhanh

```powershell
npm test                 # unit test (mock LLM)
npm run verify           # typecheck + test + build
make verify              # tương đương, kèm hướng dẫn nếu thiếu Node
make hooks               # cài git hook commit-msg + pre-commit
make run-model           # chạy llama-server với 1 model bất kỳ (máy GPU)
make switch-model        # đổi model đang chạy (máy GPU)
make eval-models         # chấm 3 model trên cùng bộ prompt (máy GPU)
make smoke               # smoke E2E thật (máy GPU + model)
```
