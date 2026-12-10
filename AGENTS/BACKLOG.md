# BACKLOG — Hàng đợi công việc (task queue)

> **Cách dùng:** Agent/người làm việc chọn task **đầu tiên** có trạng thái `[ ]` (chưa làm),
> theo đúng thứ tự ưu tiên trong từng vòng. Sau khi xong: đổi `[ ]` → `[x]`, ghi ngày + commit
> vào dòng task, và thêm mục vào `PROGRESS_LOG.md`.
>
> **Trạng thái:** `[ ]` chưa làm · `[~]` đang làm · `[x]` xong · `[!]` bị chặn (ghi lý do)
>
> **Quy tắc:** 1 task = 1 commit riêng (hoặc nhóm commit nhỏ cùng mục đích). Task nào không
> tự kiểm chứng được thì phải có bước "Verify" rõ ràng.

---

## Vòng 1 — Chạy thật + test end-to-end (ưu tiên cao nhất)

- [ ] **T1.1 — Smoke test llama-server từ backend**
  - Chạy `make -f Makefile run-server` (llama-server, port 8080).
  - Gọi `GET /health` của backend, xác nhận `llm.ok === true`.
  - Verify: curl backend health trả về llm online.

- [ ] **T1.2 — Test sinh chương end-to-end qua API**
  - Tạo truyện qua REST, gọi `POST /api/stories/:id/chapters/generate`, xem SSE stream.
  - Kiểm tra: progress events chạy đúng stage (outline → scene → summarize → done),
    chương được lưu DB với content + word_count > 0.
  - Verify: `GET /api/stories/:id/chapters` có chương mới, nội dung tiếng Việt hợp lý.

- [ ] **T1.3 — Test UI: tạo truyện → sinh chương → đọc**
  - Chạy `make -f Makefile dev` (backend + web).
  - Trên UI: tạo truyện, bấm "Viết chương mới", xem progress bar SSE realtime,
    đọc chương sau khi xong, chuyển dark/light theme.
  - Verify: toàn bộ flow không lỗi console, progress bar cập nhật %, chương hiển thị đẹp.

- [ ] **T1.4 — Xử lý OOM VRAM (nếu có)**
  - Nếu llama-server crash/OOM khi sinh chương (desktop dùng ~6.7GB/8GB VRAM):
    thử `-ngl 28 -c 4096` hoặc `--cache-type-k q8_0 --cache-type-v q8_0`.
  - Ghi kết quả benchmark vào `PROGRESS_LOG.md` + cập nhật `scripts/run-llama-server-8gb.ps1`
    nếu đổi tham số.

---

## Vòng 2 — PWA offline + chỉnh sửa chương + UX

- [ ] **T2.1 — Chỉnh sửa chương (edit UI)**
  - Backend: `PUT /api/stories/:id/chapters/:chapterId` (title, content) + recount word_count.
  - Frontend: nút sửa trong Reader, textarea chỉnh content, lưu + hiện lại prose.
  - Verify: sửa 1 chương, reload trang, nội dung giữ nguyên.

- [ ] **T2.2 — Xóa truyện / xóa chương**
  - Backend: `DELETE` endpoints + cascade scenes/summaries.
  - Frontend: nút xóa (có confirm) ở Library và Reader.

- [ ] **T2.3 — PWA offline (Dexie cache)**
  - Cài `dexie` + `vite-plugin-pwa`; cache danh sách truyện + chương đã đọc.
  - Reader đọc được chương đã cache khi offline; sync lại khi online.
  - Verify: tắt mạng vẫn đọc được chương đã mở.

- [ ] **T2.4 — UX polish**
  - Loading skeleton, empty state đẹp, toast thông báo (thay vì alert),
    tự scroll lên đầu chương, phím tắt điều hướng (←/→ đổi chương).

---

## Vòng 3 — Rolling summary + context management

- [ ] **T3.1 — Pipeline tóm tắt rolling**
  - Sau khi sinh xong chương: tạo summary chương từ scenes (đã có summarize stage —
    kiểm tra chất lượng), và lưu `summaries` bảng rolling cho toàn truyện.
  - Context khi sinh chương mới: title + synopsis + N summary gần nhất + 2 chương gần nhất
    (cắt theo token ngân sách `LLM_MAX_CONTEXT` trong env).
  - Verify: chương 5+ sinh ra nhớ nhân vật/sự kiện cũ (test bằng prompt có chi tiết cụ thể).

- [ ] **T3.2 — Regenerate chương (viết lại)**
  - Nút "Viết lại" trên Reader: giữ title/outline, sinh lại content scene bằng sceneRepository.

- [ ] **T3.3 — Tóm tắt thủ công cho truyện/chương**
  - Endpoint `POST /api/stories/:id/summarize` + nút trên UI.

---

## Vòng 4 — Realtime job queue + multi-story

- [ ] **T4.1 — Job queue persist**
  - Jobs bảng `jobs` đã có schema; nối vào generationService: tạo job khi generate,
    update status theo SSE event, restart server không mất job đang chạy (resume/retry).

- [ ] **T4.2 — Theo dõi tiến độ mọi truyện trên Dashboard**
  - Dashboard hiển thị job đang chạy (story nào, %, stage), bấm vào mở Reader tương ứng.

- [ ] **T4.3 — Sinh nhiều chương liên tiếp (batch)**
  - Checkbox "Viết tiếp N chương" trong modal generate; queue tuần tự.

---

## Vòng 5 — Tối ưu GPU + export

- [ ] **T5.1 — Benchmark + profile prompt**
  - Đo tok/s prefill/generation với các kích thước context; ghi vào PROGRESS_LOG;
    tinh chỉnh `-c`, `-ngl`, cache type trong `scripts/run-llama-server-8gb.ps1`.

- [ ] **T5.2 — Export truyện**
  - `GET /api/stories/:id/export?format=md|txt|epub` — tải file về (nút trên Reader).

- [ ] **T5.3 — PostgreSQL driver (khi cần)**
  - Viết `PostgresClient` implements cùng interface + `schema.pgsql.sql`;
    đổi `DB_DRIVER=postgres` trong env, **không sửa code nghiệp vụ**.

---

## Vòng 6 — Model Lab: thử nghiệm & tích hợp Bonsai 2.5 27B (BNS series)

> **Ma trận mô hình (quyết định vai trò):**
>
> | Model | Size | Vai trò | Ghi chú |
> |-------|------|---------|---------|
> | Aion-RP-3.1-8B Q4_K_M | 8B | **Writer mặc định** (viết chương) | Ưu tiên thử nghiệm, đang dùng |
> | NeuralDaredevil 8B | 8B | Model viết thay thế | Dark fantasy, sáng tác tự do |
> | EtherealRainbow v0.3 8B | 8B | Model viết thay thế | Văn phong sáng tạo; **phải kiểm tra tiếng Việt** |
> | Ternary-Bonsai-2.5-27B | 27B | **Phụ trợ, KHÔNG viết chương** | Chỉ làm: title, premise, world, characters, plot, outline, chapter title/summary |
>
> Nguồn Bonsai: https://huggingface.co/prism-ml/Ternary-Bonsai-2.5-27B-GGUF

- [ ] **BNS-01 — Audit dự án và phần cứng**
  - Kiểm tra VRAM/RAM còn trống khi chạy song song Aion-8B (writer) + Bonsai-27B (aux).
  - Đánh giá: 27B Q4 (~16GB) không vừa 8GB VRAM → phương án: offload MoE layers sang CPU/RAM
    (`-ot "blk\.[0-9]+\.ffn_.*_exps\.=CPU"` kiểu run.bat Qwen4), hoặc chỉ chạy Bonsai khi
    không cần writer, hoặc chạy CPU-only cho tác vụ phụ (chậm nhưng chấp nhận được).
  - Kết luận + ghi vào `PROGRESS_LOG.md`, cập nhật `require.txt`.

- [ ] **BNS-02 — Chọn GGUF và runtime tương thích**
  - Chọn quant phù hợp phần cứng (vd: Bonsai Q3_K_M/Q4_K_S hoặc UD-IQ3_XXS nếu cần context lớn).
  - Kiểm tra runtime hiện có (`vendor/llama.cpp/bin` b12977) hỗ trợ kiến trúc Bonsai; nếu không
    → tải bản llama.cpp mới nhất vào dự án (KHÔNG nằm ngoài dự án — Luật 1).
  - Ghi model + link + params dự kiến vào `AGENTS/MODELS.md`.

- [ ] **BNS-03 — Tải model và xác minh SHA256**
  - Tải GGUF từ HuggingFace vào `assets/models/` (gitignore sẵn).
  - Đối chiếu SHA256 với trang HF; thêm dòng model vào `require.txt` (kèm sha256, URL).
  - Verify: hash khớp 100%.

- [ ] **BNS-04 — Chạy thử độc lập + benchmark**
  - Chạy llama-server riêng cho Bonsai (port khác, vd 8081), test prompt tạo title/premise/outline.
  - Benchmark: tok/s generation + prefill, RAM/VRAM dùng, độ trễ phản hồi.
  - So sánh chất lượng đầu ra (tiếng Việt, bám prompt) giữa Bonsai và Aion-RP trên cùng prompt.
  - Ghi bảng số liệu vào `PROGRESS_LOG.md`.

- [ ] **BNS-05 — Tích hợp vào backend và web app**
  - `.env`: thêm `LLM_AUX_BASE_URL` (endpoint Bonsai) bên cạnh `LLM_BASE_URL` (writer).
  - `llmClient.ts`: factory cho phép gọi 2 endpoint (writer/aux) — cùng interface.
  - UI: chọn model khi generate (dropdown writer model trong settings modal).

- [ ] **BNS-06 — Phân công Bonsai vào pipeline AI**
  - Aux (Bonsai) làm: Generate Story Title, Premise, World, Characters, Main Plot,
    Chapter Outline, Chapter Title, Chapter Summary.
  - Writer (Aion-RP mặc định) chỉ làm: viết nội dung chương (scene text).
  - Cập nhật `generationService.ts`: tách 2 pha "planning" (aux) và "writing" (writer),
    SSE event ghi rõ model nào đang chạy pha nào.

- [ ] **BNS-07 — Kiểm tra chất lượng tiếng Việt**
  - Test 20 prompt tiếng Việt (title, premise, outline, summary) trên từng model writer
    (Aion-RP, NeuralDaredevil, EtherealRainbow) + Bonsai aux.
  - Chấm điểm: đúng ngữ pháp, không lẫn tiếng Anh, văn phong tự nhiên.
  - Kết luận model nào mặc định cho writer; EtherealRainbow nếu lỗi tiếng Việt → loại.

- [ ] **BNS-08 — Thử nghiệm MTP và tối ưu hiệu năng**
  - Nếu Bonsai có MTP (multi-token prediction) head: thử `--spec-type` / draft model,
    đo tốc độ tăng tok/s.
  - Tối ưu context/parallel/cache-type theo kết quả BNS-04; chốt params chạy chính thức.

---

## Vòng 7 — Validation pipeline (chống lỗi nội dung AI)

> Luồng chuẩn: `Generate → Static Validation → (FAIL: Find Error → Send to Writer →
> Regenerate → Validate Again) → AI Review → (FAIL: Repair) → PASS → Save Chapter`

- [ ] **V7.1 — Static validator: mã lỗi cơ bản**
  - Module `apps/server/src/services/validators/` với các check:
    - `LANGUAGE_MIXING`: câu tiếng Anh lẫn trong nội dung tiếng Việt → **Dừng**
    - `REPETITION`: lặp câu/đoạn (so sánh n-gram/đoạn trùng) → **Dừng**
    - `WORD_LOOP`: lặp từ bất thường (vd "của của", từ lặp >3 lần liên tiếp) → **Dừng**
    - `EMPTY_OUTPUT`: model không tạo nội dung → **Dừng**
  - Unit test cho từng validator (vitest, task N3).

- [ ] **V7.2 — Format + continuity validator**
  - `FORMAT_ERROR`: nội dung sai cấu trúc (outline sai format JSON/đoạn, thiếu tiêu đề...) → **Dừng**
  - `CONTINUITY_ERROR`: mâu thuẫn thông tin truyện (tên nhân vật, sự kiện) so với lorebook/summary
    → **Cảnh báo hoặc dừng** (cấu hình env `VALIDATOR_CONTINUITY=warn|stop`).

- [ ] **V7.3 — Regenerate loop có giới hạn**
  - Nối validator vào `generationService`: FAIL → gửi mô tả lỗi + lỗi cụ thể về writer
    ("Viết lại, tránh: <lỗi>"), validate lại, tối đa `VALIDATOR_MAX_RETRY` lần (default 3).
  - Hết retry vẫn FAIL → dừng job, báo lỗi rõ trên SSE.

- [ ] **V7.4 — AI Review (LLM-as-judge)**
  - Sau static pass: gọi model (aux hoặc writer) chấm điểm chương theo rubric
    (ngữ pháp, mạch lạc, bám outline, văn phong) → FAIL thì repair (gửi review + nội dung,
    yêu cầu sửa cụ thể) → validate lại → PASS mới lưu.
  - Bật/tắt qua env `VALIDATOR_AI_REVIEW=on|off`.

---

## Vòng 8 — Tính năng quản lý nội dung truyện

- [ ] **V8.1 — Character Cards**
  - Schema + repo `characters` (tên, vai, mô tả, trạng thái, qtys với story_id).
  - UI: trang/quản lý nhân vật trong Reader (sidebar), inject vào prompt khi viết chương.
  - Bonsai aux sinh profile nhân vật tự động (nối BNS-06).

- [ ] **V8.2 — World Info / Lorebook**
  - Schema `lorebook` entries (khóa từ, nội dung, phạm vi) + repo.
  - UI: quản lý thế giới/lịch sử/địa danh; khi viết chương, entry nào khớp keyword sẽ được
    inject vào context (cập nhật `contextBuilder`).

- [ ] **V8.3 — Author's Note**
  - Trường `style_notes` trên story + inject vào system prompt khi viết (điều khiển văn phong).
  - UI: ô chỉnh note trong settings truyện.

- [ ] **V8.4 — Chat History (diễn biến truyện)**
  - Bảng `story_events` (timeline sự kiện chính) — tự động cập nhật từ summary chương (V3.1),
    xem/sửa trên UI; dùng làm context cho chương mới thay vì chỉ summary thô.

---

## Việc kỹ thuật nhỏ (xen kẽ, làm khi rảnh)

- [ ] **N1 — Tạo `packages/shared` workspace** (đang khai báo trong root package.json nhưng
  chưa tồn tại — chuyển type chung Story/Chapter sang đó).
- [ ] **N2 — ESLint + Prettier** cho cả 2 app.
- [ ] **N3 — Script test tự động** (vitest cho server: repository + generationService mock LLM).
- [ ] **N4 — README.md cập nhật ảnh chụp UI** khi giao diện ổn định.
