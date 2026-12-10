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

> **Kiến trúc mô hình đã chốt (cập nhật theo quyết định người dùng):**
>
> - **CHỈ 1 llama-server chạy tại 1 thời điểm** (VRAM 8GB không đủ 2 model).
> - **Bonsai 2.5 27B (Q2_0, ~7.25GB) là model DUY NHẤT — làm MỌI việc**:
>   viết chương (writer) + điều phối chính (orchestrator) + kiểm tra/review (validator/judge).
> - Aion-RP-8B / NeuralDaredevil / EtherealRainbow: chỉ là **ứng viên đổi qua lại** khi
>   BNS-07 chứng minh được năng lực chuyên biệt (vd: chuyên tóm tắt, chuyên dàn ý) mà
>   Bonsai không bằng — KHÔNG dùng mặc định cho đến khi có bằng chứng.
> - Model phụ trợ chuyên vai (tóm tắt/dàn ý) CHỈ được đưa vào pipeline sau khi vượt
>   bài test so sánh trực tiếp với Bonsai trên cùng prompt (xem V6.9).
>
> Nguồn Bonsai: https://huggingface.co/prism-ml/Ternary-Bonsai-2.5-27B-GGUF
> File chuẩn: `Ternary-Bonsai-2.5-27B-Q2_0.gguf` (7.25GB, chạy stock llama.cpp ≥ b11556;
> bản PTQ1_0/PQ2_0 cần fork PrismML — để dành, xem V6.10).
> Params khuyến nghị từ model card: thinking `temp=1.0 top_p=0.95 top_k=20 min_p=0`;
> instruct `temp=0.7 top_p=0.80 top_k=20 min_p=0 presence_penalty=1.5`; **luôn `-np 1`**
> (tránh auto-parallel 4 slot ngốn VRAM — known issue trên GPU <10GB); reasoning effort
> `medium` cho tác vụ nhanh, `xhigh` mặc định.

- [ ] **BNS-01 — Audit dự án và phần cứng** ✅ ĐÃ LÀM MỘT PHẦN (kết luận dưới đây)
  - Kết luận từ model card: Q2_0 = 7.25GB file → cần `-np 1`, `-c` vừa phải (bắt đầu 8192),
    KV cache q8_0 nếu cần context dài hơn. User xác nhận **đã test chạy được** trên máy này.
  - Việc còn lại: đo VRAM thực tế khi load + sinh (nvidia-smi), chốt `-c`/KV type,
    ghi vào `PROGRESS_LOG.md`.

- [ ] **BNS-02 — Chọn GGUF và runtime tương thích** ✅ ĐÃ CHỐT (cần verify runtime)
  - Chốt: **Q2_0** (stock llama.cpp). Runtime hiện tại b12977 (CUDA 13.5) > b11556 → hỗ trợ
    Hadamard/FWHT kernels cần thiết. **CẢNH BÁO: build < b11556 load Q2_0 không báo lỗi
    nhưng ra output rác** — verify `llama-server.exe --version` trước khi chạy.
  - Kiểm tra kiến trúc `qwen35` (Qwen3.8-27B hybrid-attention) được b12977 nhận: chạy thử
    1 prompt ngắn, kiểm tra output có nghĩa (không rác/loop).

- [ ] **BNS-03 — Tải model và xác minh SHA256**
  - Tải `Ternary-Bonsai-2.5-27B-Q2_0.gguf` (7.25GB) vào `assets/models/` (gitignore sẵn).
  - LFS oid (sha256): `84496171ca79d4d33fb45612a2afd8303ec494baf916281023b7dc9cb3b3b9fa`
    (lấy từ HF API tree/main — đối chiếu sau khi tải).
  - Thêm dòng vào `require.txt`; cập nhật `scripts/install.ps1` nếu cần.
  - Verify: hash khớp 100%.

- [ ] **BNS-04 — Chạy thử độc lập + benchmark**
  - Script `scripts/run-bonsai-8gb.ps1` (mô phỏng run-llama-server-8gb.ps1):
    `-m Q2_0 -ngl 99 -c 8192 -fa on --cache-type-k q8_0 --cache-type-v q8_0 -np 1 -t 8
    --temp 0.7 --top-p 0.8 --top-k 20 --min-p 0 --port 8080`.
  - Benchmark: tok/s generation + prefill (llama-bench có sẵn trong vendor), RAM/VRAM dùng.
  - Test 5 prompt tiếng Việt: title, premise, world, characters, outline → đánh giá chất lượng.
  - Ghi bảng số liệu vào `PROGRESS_LOG.md` + `MODELS.md`.

- [ ] **BNS-05 — Tích hợp vào backend và web app** (ĐƠN GIẢN HÓA còn 1 model)
  - KHÔNG cần `LLM_AUX_BASE_URL` nữa — cùng 1 endpoint, cùng 1 model.
  - Backend: bảng `settings` lưu model hiện active; `/api/health` trả model name + params.
  - UI: hiển thị model đang chạy (dashboard), nút đổi model (chỉ khi swap pipeline V6.7 sẵn sàng).

- [ ] **BNS-06 — Phân công Bonsai vào pipeline AI** (1 model làm tất cả, tách theo PHA)
  - Cùng 1 model nhưng đổi **system prompt + sampling params theo pha**:
    - Pha planning (title/premise/world/characters/plot/outline): system prompt "trợ lý
      sáng tác", reasoning `xhigh` (chất lượng cao).
    - Pha writing (nội dung chương): system prompt "tiểu thuyết gia", temp 0.7,
      presence_penalty 1.5 (chống lặp), reasoning `medium` (nhanh).
    - Pha review (V7.4 AI-as-judge): system prompt "biên tập viên khắt khe", output
      JSON rubric, reasoning `xhigh`.
  - Cập nhật `generationService.ts`: pipeline tuần tự planning → writing → review,
    mỗi pha gọi cùng 1 endpoint với params khác nhau; SSE event ghi rõ pha nào.

- [ ] **BNS-07 — Kiểm tra chất lượng tiếng Việt** (bài test so sánh, không thiên vị)
  - Test 20 prompt tiếng Việt trên Bonsai (mặc định) vs Aion-RP vs NeuralDaredevil vs
    EtherealRainbow (mỗi model chạy riêng lẻ, đổi model bằng cách restart llama-server).
  - Chấm: đúng ngữ pháp, không lẫn tiếng Anh (mã LANGUAGE_MIXING), văn phong tự nhiên,
    bám prompt.
  - **Chỉ model nào CHỨNG MINH được năng lực chuyên biệt vượt Bonsai ở 1 vai cụ thể
    (vd: tóm tắt tốt hơn, dàn ý sáng tạo hơn) mới được gán vai đó** — ghi bằng chứng
    vào `MODELS.md`.

- [ ] **BNS-08 — Thử nghiệm MTP và tối ưu hiệu năng**
  - Bonsai có biến thể MTP (draft head): `Q2_0-mtp.gguf` (7.91GB) — tải thêm, chạy
    speculative decoding (`--spec-type` / draft model), đo tốc độ tăng tok/s trên
    RTX 3060 Ti (kỳ vọng 1.5–1.8× decode theo model card).
  - Nếu MTP ổn → đổi mặc định sang bản mtp; nếu không → giữ bản thường.
  - Tinh chỉnh `-c`, cache-type theo kết quả; chốt params chính thức vào `MODELS.md`.

- [ ] **V6.9 — Pipeline hoán đổi model (model swap orchestrator)**
  - Backend quản lý 1 process llama-server duy nhất: khi cần đổi model →
    `POST /api/system/reload-model {model}` → backend gửi signal cho sidecar script
    (kill + restart llama-server với model mới, chờ `/health` OK) → job hiện tại được
    đánh dấu `pending`, chạy lại sau khi reload xong.
  - UI: dropdown chọn model active + cảnh báo "đang reload ~30s".
  - Mục đích: cho phép thử Aion-RP/NeuralDaredevil/EtherealRainbow từng vai mà không
    phải tắt/mở server thủ tục.

- [ ] **V6.10 — (Tùy chọn) PrismML llama.cpp fork + PTQ1_0/MTP kernels**
  - Fork hỗ trợ PTQ1_0 (5.99GB, decode nhanh hơn trên NVIDIA) + MTP kernels trong testing.
  - Chỉ làm khi BNS-08 chứng minh cần; tải về `vendor/llama.cpp-fork/` (trong dự án,
    khai báo `require.txt`).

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
