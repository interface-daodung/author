# LOOP.md — Giao thức chạy vòng lặp dài (long-running loop protocol)

> File này định nghĩa **cách một agent (hoặc người) tự động làm việc từng bước một**
> cho đến khi hết backlog. Bất kỳ agent nào được yêu cầu "loop tiếp" đều phải làm
> theo đúng quy trình dưới đây.

## when to loop

Chỉ bắt đầu vòng lặp khi người dùng ra lệnh rõ ràng, ví dụ:

- "loop phát triển tiếp dự án" / "continue the loop"
- "làm hết vòng 1" / "complete round N"
- "continue until backlog done"

Nếu người dùng không ra lệnh loop, chỉ làm 1 task duy nhất rồi dừng, hỏi lại.

## loop procedure (mỗi lượt = 1 task)

Mỗi lượt loop thực hiện đúng 5 bước sau, **không bỏ bước nào**:

1. **READ** — Đọc lại trạng thái hiện tại:
   - `AGENTS/PROJECT_STATE.md` (dự án đang ở đâu, nguyên tắc kiến trúc)
   - `AGENTS/BACKLOG.md` (tìm task `[ ]` đầu tiên chưa làm — theo thứ tự ưu tiên vòng)
   - `AGENTS/PROGRESS_LOG.md` 50 dòng cuối (bài học lỗi gần nhất)

2. **PICK** — Chọn đúng **1 task** từ BACKLOG (không làm 2 task cùng lượt, trừ khi
   task quá nhỏ và liên quan chặt). Đánh dấu task `[~]` (đang làm) ngay trong BACKLOG.

3. **DO** — Code theo nguyên tắc:
   - Mỗi task = 1 commit riêng, message theo chuẩn `feat|fix|refactor|test|docs|chore|perf(scope): ...`
     (xem `COMMITS.md`).
   - Code phải **typecheck được** trước khi commit (`npm run typecheck`).
   - **Logic mới phải có unit test** (mock LLM/DB, không cần GPU) — xem `TESTING.md`.
   - Không phá nguyên tắc kiến trúc trong PROJECT_STATE.md §2 (đặc biệt: DB-agnostic,
     LLM sidecar HTTP, file tạm trong dự án, deps khai báo trong `require.txt`).
   - Nếu task cần chạy server/LLM thật → dùng lệnh trong `AGENTS/README.md` §Lệnh thường dùng.

4. **VERIFY** — Kiểm chứng task theo mục "Verify" trong BACKLOG:
   - Tối thiểu: `npm run verify` (typecheck + test + build).
   - Task cần runtime thật: `make smoke` / gọi API thật / mở UI thật.
   - Nếu không verify được (máy dev không có Node/GPU) → ghi lý do vào PROGRESS_LOG,
     đánh dấu task `[~]` (chưa verify runtime, KHÔNG phải `[x]`), và nêu rõ còn thiếu gì.

5. **LOG + COMMIT + PUSH** — Ghi nhật ký và đồng bộ:
   - Thêm mục vào `AGENTS/PROGRESS_LOG.md`: task đã làm, cách verify, lỗi gặp + cách sửa,
     quyết định kiến trúc mới (nếu có)
   - Đánh dấu task `[x]` trong BACKLOG + ngày hoàn thành
   - Cập nhật `AGENTS/PROJECT_STATE.md` §4 (check vòng) và §5 (việc tiếp theo) nếu cần
   - `git add -A && git commit && git push origin main`

**Sau đó lặp lại từ bước 1** cho đến khi:
- Hết task `[ ]` trong backlog, HOẶC
- Gặp blocker cần người dùng quyết định (đánh dấu `[!]` và dừng, báo cáo), HOẶC
- Hết thời gian/ngân sách lượt mà người dùng cấp

## báo cáo sau mỗi lượt (kết thúc assistant turn)

Mỗi khi hoàn thành 1 lượt loop, luôn kết thúc bằng bảng ngắn:

```
TASK: <id + tên task>
DONE: <1-2 dòng mô tả đã làm gì>
VERIFY: <kết quả kiểm chứng>
NEXT: <task tiếp theo trong backlog>
STATE: đã push commit <short-sha> lên origin/main
```

## quy tắc an toàn (bất biến)

- **Không** force-push, **không** xóa commit, **không** sửa lịch sử git.
- **Không** tự ý đổi kiến trúc đã chốt trong PROJECT_STATE.md §2–3 hoặc `DECISIONS.md` — nếu cần, dừng và hỏi.
- **Không** tải deps mới ngoài `require.txt` — nếu cần deps mới, cập nhật `require.txt`
  trước rồi mới `make -f Makefile install`. Với npm: không thêm dependency khi chưa
  regenerate được `package-lock.json`.
- Model/llama.cpp **không** commit (đã gitignore). File DB runtime không commit.
- Nếu một task lặp lại lỗi cùng 1 lần → thử cách khác; lỗi 2 lần tiếp → `[!]` + dừng, hỏi.
- Đường dẫn dự án có thể chứa ký tự Unicode (`D:\dự án\author`) — lệnh shell dùng
  **đường dẫn tương đối**, và với `make` phải dùng `make -f Makefile <target>` (xem PROGRESS_LOG vòng 0).

## cách người dùng điều khiển loop

| Lệnh người dùng | Ý nghĩa |
|-----------------|---------|
| "loop đi" / "continue" | Chạy 1 lượt tiếp theo, rồi dừng chờ lệnh mới |
| "loop đến hết vòng N" | Chạy nhiều lượt liên tục cho tới hết task vòng N |
| "skip T1.4" | Bỏ qua task, đánh dấu `[!]` kèm lý do người dùng yêu cầu |
| "ưu tiên T2.1 trước" | Đưa task lên đầu backlog vòng hiện tại |
| "dừng" | Dừng ngay sau lượt hiện tại |
