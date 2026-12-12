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

- [x] **T4.1 — Job queue persist** (lõi xong 2026-12-12)
  - `JobQueue` trong tiến trình, **concurrency 1** (bảo vệ VRAM), persist status/progress
    vào bảng `jobs`, SSE replay history, `POST /api/jobs/:id/cancel` (hủy chờ + đang chạy
    qua `AbortController`), recovery sau restart (đánh dấu `error`, chưa auto-resume).
  - Verify: unit test `jobQueue.test.ts` + `generationService.test.ts` (mock LLM/DB).
  - Còn lại: auto-resume job sau restart (cần payload đầy đủ / worker tách riêng).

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

- [x] **BNS-01 — Audit dự án và phần cứng** ✅ (kết luận dưới đây; còn đo VRAM thực tế)
  - Kết luận từ model card: Q2_0 = 7.25GB file → cần `-np 1`, `-c` vừa phải (bắt đầu 8192),
    KV cache q8_0 nếu cần context dài hơn. User xác nhận **đã test chạy được** trên máy này.
  - Việc còn lại: đo VRAM thực tế khi load + sinh (nvidia-smi) ở BNS-04.

- [x] **BNS-02 — Chọn GGUF và runtime tương thích** ✅
  - Chốt: **Q2_0** (stock llama.cpp). Runtime hiện tại **b12977** > b11556 → hỗ trợ
    Hadamard/FWHT kernels. Đã verify `llama-server --version` = build 12977. OK.
  - Bonsai vẫn cần chạy thử 1 prompt ngắn để chắc chắn output không rác (BNS-04).

- [x] **BNS-03 — Tải model và xác minh SHA256** ✅
  - Đã tải `Ternary-Bonsai-2.5-27B-Q2_0.gguf` (7.15 GiB) vào `assets/models/`.
  - SHA256 khớp `84496171...3b9fa` (LFS oid). Kèm NeuralDaredevil (4.58 GiB),
    EtherealRainbow (4.58 GiB) — đều verify khớp sau khi sửa hash đúng (LFS oid, không phải xetHash).
  - Đã cập nhật `require.txt` cho cả 3 model + TTS (hash đúng).

- [x] **BNS-04 — Chạy thử độc lập + benchmark** ✅ (đủ dữ liệu chốt params)
  - Script: `scripts/run-bonsai-8gb.ps1` / `make -f Makefile run-bonsai` (đã tạo).
  - Đo thực tế (RTX 3060 Ti 8GB, `-ngl 99 -c 4096 -fa on --cache-type-k/v q8_0`):
    load vừa VRAM, **generation ~40 tok/s**, prompt ~94–130 tok/s.
  - Test prompt tiếng Việt ("tả bình minh trên biển"): câu trả lời cuối **tiếng Việt
    chuẩn, giàu hình ảnh, KHÔNG lẫn tiếng Anh**. ✅
  - **Phát hiện quan trọng:** model chạy *thinking mode* (suy luận nội bộ bằng tiếng Anh,
    bọc trong `[Start thinking]...[End thinking]`). Backend BẮT BUỘC tách bỏ phần thinking,
    chỉ lấy câu trả lời cuối; dùng `--reasoning-effort medium` để giảm token thinking.
  - Việc còn lại: đo VRAM chi tiết bằng nvidia-smi + thử ctx 8192/16384.

- [x] **BNS-05 — Tích hợp vào backend và web app** (ĐƠN GIẢN HÓA còn 1 model) ✅ 2026-12-11
  - Backend: `settings` repo (`SettingsRepository` key-value) + routes `/api/system/model`
    (GET xem active/configured/runtime, POST đổi model active ghi vào settings).
  - `/api/health` trả thêm `llm.activeModel` + `llm.endpoint` + `llm.reasoningEffort`;
    model id gửi kèm request đọc từ settings (fallback env `LLM_MODEL`), sync lại khi
    server start (`llm.syncModel()`).
  - UI Dashboard: card LLM Server hiển thị model đang chạy.
  - Verify: `npm run typecheck` PASS; `curl /api/health`, `/api/system/model` OK;
    POST đổi model → GET phản ánh đúng (persist qua restart, đọc từ SQLite settings).
  - Còn lại (task V6.9): reload process llama-server khi đổi model file thật sự.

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
  - **Đã có harness 2026-12-12:** `evals/prompts/story-vi.json` (10 prompt),
    `scripts/eval-story.mjs` (chấm điểm + phát hiện lẫn tiếng Anh/lặp), `scripts/eval-models.ps1`
    (`make eval-models` — tự switch 3 model). Cần chạy trên máy GPU để có số liệu.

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
  - **Đã code 2026-12-12 (chưa chạy runtime):** `modelRegistry.ts` (đọc `require.txt`),
    `modelReloader.ts`, `POST /api/system/reload-model`, `scripts/switch-model.ps1`,
    `scripts/run-model-8gb.ps1`, UI Model Lab ở Dashboard, queue pause/resume khi reload.
    Còn: verify trên máy GPU + auto-retry job bị chặn khi reload.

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

## Vòng 9 — TTS service (VieNeu-TTS, CPU int8 — đọc truyện thành tiếng)

> **Kiến trúc:** TTS là **service riêng thứ 3** (song song backend + llama-server), chạy
> **CPU int8** để nhường toàn bộ VRAM cho LLM. Fork của user:
> https://github.com/interface-daodung/VieNeu-TTS (engine ONNX int8, model local `model/`,
> 23 giọng preset, stream WAV 48kHz, bind `127.0.0.1:8001`).
> Model files đã khai báo trong `require.txt` (vieneu-tts-*, moss-audio-tokenizer-*).

- [ ] **TTS-01 — Dựng service TTS (repo fork + model local)**
  - Clone fork vào `services/tts/` (hoặc dùng submodule) — nhưng **model/** tải bằng
    `make install` từ `require.txt` vào `services/tts/model/`.
  - `services/tts/.env` với `VIENEU_PRECISION=int8`, `PYTHONUTF8=1`.
  - Script `scripts/run-tts-server.ps1`: `uv run python -m apps.web_stream` → `127.0.0.1:8001`.
  - Verify: `GET http://127.0.0.1:8001/docs` mở được; `curl ".../stream?text=Xin chào"` ra WAV nghe được.

- [ ] **TTS-02 — Backend proxy + endpoint TTS**
  - `apps/server`: route `POST /api/tts/synthesize {text, voice?}` → gọi service 8001,
    trả audio stream (WAV) hoặc lưu file tạm trong `.tmp/` rồi trả URL.
  - `GET /api/tts/voices` → danh sách 23 giọng; lưu giọng chọn trong settings.
  - Health check: `/api/health` thêm `tts.ok`.
  - Verify: curl endpoint ra file WAV hợp lệ.

- [ ] **TTS-03 — UI: bôi đen text → nút "Đọc"**
  - Reader: khi bôi đen đoạn text → hiện nút nổi "🔊 Đọc đoạn này" (hoặc selection menu).
  - Gọi `/api/tts/synthesize` với đoạn bôi đen → phát audio (HTML5 Audio), có nút dừng.
  - Verify: bôi đen 1 khổ văn, bấm đọc, nghe đúng đoạn đó.

- [ ] **TTS-04 — UI: đọc toàn chương (chia khổ)**
  - Nút "Đọc toàn chương" ở header Reader: chia nội dung chương thành các khổ (theo dòng
    trống / câu), phát tuần tự từng khổ, highlight khổ đang đọc, tự chuyển khổ tiếp.
  - Điều khiển: play/pause, chuyển khổ trước/sau, tốc độ (1.0/1.25/1.5), chọn giọng.
  - Verify: đọc hết 1 chương dài liên tục, đúng thứ tự, highlight khớp.

- [ ] **TTS-05 — Cache + đánh dấu khổ đã nghe**
  - Cache audio theo hash(text+voice) trong `.tmp/tts/` (hoặc IndexedDB phía client) →
    đọc lại không gọi server.
  - Lưu trạng thái "khổ đã nghe" (localStorage/Dexie) để tiếp tục sau khi reload.
  - Verify: nghe lại đoạn cũ không phát sinh request mới (xem network).

---

## Vòng 10 — Sinh ảnh minh hoạ truyện (ComfyUI + SDXL)

> **Stack đã chốt (8GB VRAM, dùng chung với LLM → phải bật low-VRAM mode):**
> ComfyUI → **Obsidian Anise v1** (SDXL Illustrious) → Style LoRA **Manga Ink Screentone**
> → **IP-Adapter FaceID (Plus v2)** giữ nhận diện mặt → **ControlNet OpenPose** giữ tư thế.
> Output: **truyện đen trắng kiểu manga**, 768×1024, batch 1, 25–30 steps,
> sampler **DPM++ 2M Karras**, CFG 4–5, LoRA strength 0.75–0.85.
> Dài hạn (bộ truyện hàng trăm trang): **Character LoRA riêng cho từng nhân vật chính**.
>
> **Phụ thuộc:** chỉ chạy ComfyUI khi LLM không cần VRAM (hoặc dùng chung + `--lowvram`);
> dự án dùng ComfyUI làm service riêng thứ 4 hoặc bật theo yêu cầu.

- [ ] **IMG-01 — Dựng ComfyUI service + profile SDXL 8GB (character portrait)**
  - Cài ComfyUI vào `services/comfyui/` (portable, trong dự án — Luật 1); model/checkpoint/
    LoRA/IP-Adapter/ControlNet tải vào `services/comfyui/models/` bằng `require.txt`
    (checkpoint Obsidian Anise v1, LoRA Manga Ink Screentone, ip-adapter-faceid-plusv2,
    controlnet-openpose-sdxl).
  - Workflow mẫu `services/comfyui/workflows/character_portrait.json`:
    checkpoint + style LoRA (0.8) + IP-Adapter FaceID Plus v2 (ảnh tham chiếu mặt nhân vật)
    → ảnh chân dung nhất quán, 768×1024, DPM++ 2M Karras, CFG 4.5, 28 steps, low-VRAM.
  - API: bật `--listen 127.0.0.1 --port 8188`; backend gọi `/prompt` + `/history` để lấy ảnh.
  - Verify: chạy 1 ảnh chân dung từ ảnh tham chiếu, mặt giữ đúng nhân vật qua 2 prompt khác nhau.

- [ ] **IMG-02 — Minh hoạ theo cảnh (OpenPose) + nhân vật nhất quán xuyên chương**
  - Workflow `services/comfyui/workflows/scene_illustration.json`: IP-Adapter FaceID
    (nhân vật) + ControlNet OpenPose (tư thế từ ảnh pose tham chiếu) + Manga Ink style
    → ảnh minh hoạ cảnh đen trắng.
  - Backend: `POST /api/stories/:id/chapters/:cid/illustrate {scene, characterIds}` →
    ghép workflow, trả URL ảnh lưu trong `data/illustrations/` (hoặc `.tmp/`).
  - Character Cards (V8.1) lưu `ref_image` (ảnh mặt) dùng làm FaceID input.
  - UI Reader: nút "Vẽ minh hoạ" cho cảnh đang xem, hiển thị ảnh trong chương.
  - Dài hạn (task con, chưa bắt buộc): train **Character LoRA** riêng cho nhân vật chính
    khi đã có đủ ảnh tham chiếu — ghi chú lại trong `MODELS.md`/`AGENTS/`.
  - Verify: 2 cảnh khác nhau (2 pose) cùng nhân vật → mặt nhất quán, tư thế đúng pose.

---

## Việc kỹ thuật nhỏ (xen kẽ, làm khi rảnh)

- [x] **N1 — Bỏ `packages/shared` ảo** ✅ 2026-12-12
  - Thư mục không tồn tại nhưng root `package.json` + lockfile vẫn khai báo → build fail.
  - Đã bỏ khỏi workspace/build; type dùng chung tạm ở `apps/web/src/types.ts`
    (xem `DECISIONS.md` ADR-004). Nếu cần shared package thật → tạo đầy đủ rồi thêm lại.
- [ ] **N2 — ESLint + Prettier** cho cả 2 app.
- [x] **N3 — Script test tự động** ✅ 2026-12-12
  - Node built-in test runner (`node --import tsx --test`), không thêm dependency.
  - Đã có: `textUtils.test.ts`, `jobQueue.test.ts`, `generationService.test.ts` (mock LLM/DB).
  - `npm test` ở root; CI: `.github/workflows/ci.yml`.
- [ ] **N4 — README.md cập nhật ảnh chụp UI** khi giao diện ổn định.
- [x] **N5 — Harness hardening: luật test + commit + hook + verify** ✅ 2026-12-12
  - `AGENTS/TESTING.md`, `AGENTS/COMMITS.md`, `AGENTS/DECISIONS.md`, root `AGENTS.md`.
  - `.githooks/commit-msg` + `.githooks/pre-commit` + `scripts/install-git-hooks.ps1` (`make hooks`).
  - `scripts/verify.ps1` (`make verify`), `scripts/smoke.ps1` (`make smoke`), CI workflow.
  - `src/db/reset.ts` (fix script `db:reset` trỏ file không tồn tại).
