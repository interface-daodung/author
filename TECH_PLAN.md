# KẾ HOẠCH CÔNG NGHỆ — App tự động viết truyện (AI local)

> ⚠ **Tài liệu lịch sử (đã superseded):** stack thực tế đã chốt là **Node/Express +
> React/Vite + SQLite + `llama-server` sidecar** (không phải Rust/axum nhúng in-process).
> Nguồn sự thật hiện tại: `AGENTS/DECISIONS.md` (ADR-001) + `AGENTS/PROJECT_STATE.md`.
> Phần dưới giữ lại để tham khảo lịch sử/quyết định.

> Tài liệu này chốt **stack công nghệ**, **cơ chế hoạt động**, **cấu hình GPU 8GB**
> và **lộ trình**. Đọc kèm `README.md` (luật dự án) và `require.txt` (phụ thuộc).

---

## 0. Tóm tắt nhanh

| Hạng mục        | Lựa chọn                                              |
|-----------------|-------------------------------------------------------|
| Backend         | **Rust** (axum + tokio) — nhúng llama.cpp in-process   |
| Inference       | llama.cpp (embedded) + Aion-RP-Llama-3.1-8B Q4_K_M     |
| Dashboard + PWA | **React + TypeScript** (Vite) + Tailwind + shadcn/ui   |
| Offline/PWA     | `vite-plugin-pwa` (Workbox) + IndexedDB (Dexie)        |
| Lưu trữ         | **SQLite** (sqlx) — file local, portable               |
| Streaming       | SSE/WebSocket (token realtime)                         |
| GPU             | RTX 3060 Ti **8GB VRAM** — cấu hình vừa 8GB            |

---

## 1. Có nên dùng Rust cho app này? — **CÓ, rất hợp**

### Vì sao Rust hợp
- **Nhúng llama.cpp trực tiếp**: crate `llama-cpp-2` (+ `llama-cpp-sys-2`) bind thẳng
  C API của llama.cpp → chạy **in-process**, không cần service Python/Node trung gian.
  Đúng Luật 2 (nhúng trực tiếp, không server rời).
- **1 binary portable**: build ra 1 file chạy được, dễ đóng gói self-contained trên
  Windows, không cần cài runtime.
- **Stream token mượt**: tokio + axum xử lý async tốt, đẩy token về UI qua SSE.
- **Job chạy dài, ổn định**: sinh truyện là tác vụ nặng, chạy lâu → Rust không có GC,
  ít rủi ro OOM, kiểm soát bộ nhớ tốt.
- **An toàn bộ nhớ** khi thao tác buffer/model — ít bug crash hơn C/C++ thuần.

### Khi nào Rust *không* phải lựa chọn tốt nhất
- Nếu bạn muốn **prototype cực nhanh** phần AI glue → Python nhanh hơn, nhưng đóng gói
  & nhúng llama.cpp khó hơn (GIL, phụ thuộc Python runtime).
- Nếu bạn muốn **một ngôn ngữ duy nhất** cho cả frontend + backend → Node/TypeScript,
  nhưng nhúng llama.cpp trong Node phải dùng native addon (phức tạp hơn Rust).

### Kết luận
- **Frontend chắc chắn là TypeScript/React** (vì cần PWA).
- **Backend: chọn Rust** nếu bạn thoải mái với Rust → đây là lựa chọn sạch nhất cho
  yêu cầu "nhúng trực tiếp + self-contained".
- Nếu muốn đi nhanh mà chấp nhận sidecar: dùng Rust/Node **gọi tiến trình
  `llama-server`** (đã tải sẵn) → đổi sau sang embedded mà không phải viết lại nhờ
  lớp trừu tượng `LlmEngine` (xem §3).

> ⚠️ Lưu ý build: crate `llama-cpp-2` build llama.cpp qua CMake. Để bật **CUDA** cần
> **CUDA Toolkit + MSVC Build Tools + cmake** (máy hiện chưa có). Giai đoạn 0 dùng
> **binary prebuilt CUDA** (đã tải) để test; khi làm embedded sẽ cài toolchain.
> Phương án không cần CUDA Toolkit: backend **Vulkan** (cần Vulkan SDK để build).

---

## 2. Kiến trúc tổng thể

```
┌──────────────────────────────┐        ┌──────────────────────────────┐
│  Reader PWA (React/TS)       │        │  Dashboard (React/TS)        │
│  - offline (IndexedDB/SW)    │        │  - quản lý truyện/job/prompt │
└───────────────┬──────────────┘        └───────────────┬──────────────┘
                │ HTTPS/SSE                              │ REST/SSE
                └───────────────┬────────────────────────┘
                                ▼
                 ┌───────────────────────────────┐
                 │  Backend (Rust: axum + tokio) │
                 │  ┌─────────────────────────┐  │
                 │  │ Job queue (1 job/GPU)   │  │
                 │  │ Story pipeline          │  │
                 │  │ Prompt builder (Jinja)  │  │
                 │  │ Memory/Rolling summary  │  │
                 │  └───────────┬─────────────┘  │
                 │   LlmEngine trait             │
                 │   ├─ Embedded (llama-cpp-2)   │  ← chuẩn (Luật 2)
                 │   └─ Sidecar (spawn llama-srv)│  ← fallback giai đoạn 0
                 └───────────────┬───────────────┘
                                 ▼
                    ┌──────────────────────────┐
                    │ SQLite (stories, chars,   │
                    │ chapters, jobs, summaries)│
                    └──────────────────────────┘
```

**Nguyên tắc:** mọi thứ chạy local trong 1 gói. GPU chỉ 1 job sinh truyện tại một thời
điểm (tránh tranh VRAM); các request đọc truyện vẫn phục vụ song song.

---

## 3. Cơ chế cốt lõi

### 3.1. Lớp trừu tượng `LlmEngine`
Tách inference sau một trait để **đổi implementation mà không đổi phần còn lại**:

```rust
#[async_trait]
trait LlmEngine {
    async fn complete_stream(&self, req: GenReq) -> Stream<Item = Token>;
    async fn complete(&self, req: GenReq) -> String; // gom stream
}
```
- `EmbeddedEngine`: dùng `llama-cpp-2` (chuẩn lâu dài).
- `SidecarEngine`: spawn `vendor/llama.cpp/bin/llama-server.exe`, gọi HTTP localhost
  (dùng cho giai đoạn 0 vì chưa có toolchain CUDA). Sau này thay bằng embedded.

### 3.2. Pipeline tự động viết truyện
Sinh truyện nhiều bước, có kiểm soát (không "một phát ra cả truyện"):

1. **Story Bible**: nhân vật, thế giới, quy tắc, giọng văn → lưu SQLite, dùng làm
   ngữ cảnh nền.
2. **Dàn ý (outline)**: sinh dàn ý tổng → dàn ý từng chương (structured output).
3. **Sinh chương**: từng cảnh/nhịp, có "trạng thái truyện" (ai đang ở đâu, biết gì).
4. **Kiểm tra & tóm tắt**: sau mỗi chương, sinh **rolling summary** + cập nhật các
   "fact" quan trọng → nạp lại vào context chương sau.
5. **Lặp** tới khi đủ số chương hoặc hết job.

**Giữ mạch truyện trong context hẹp** (8GB VRAM ⇒ context ~8k):
- Luôn chèn: system + story bible rút gọn + tóm tắt các chương trước + trạng thái.
- **Rolling summary**: nén chương cũ thành vài câu; chỉ giữ bản nén, không giữ toàn văn.
- **Retrieval nhẹ** (tuỳ chọn): tìm fact/nhân vật liên quan theo từ khoá hoặc embedding
  local nhỏ để chèn đúng phần cần.
- Cắt/đệm context theo **token budget**, không theo số ký tự.

### 3.3. Structured output
- Dùng **GBNF grammar** hoặc JSON schema của llama.cpp để ép model trả **JSON hợp lệ**
  cho dàn ý / kế hoạch chương → backend parse chắc chắn, không phải "đoán" văn xuôi.
- Văn xuôi (nội dung chương) thì sinh tự do (không grammar) để giữ văn phong.

### 3.4. Prompt format của model này (QUAN TRỌNG)
Model `Aion-RP-Llama-3.1-8B` dùng format **RIÊNG**, không phải chat template chuẩn
của Llama 3.1:

```
__SYSTEM__: <system>
__USER__: <user>
__ASSISTANT__: <assistant>
```
- Nhiệt độ khuyến nghị **0.7** (đặt 1.0 dễ sinh vô nghĩa).
- Hỗ trợ context tới 131k về lý thuyết, nhưng ta **giới hạn ~8k** vì VRAM 8GB.
- Prompt builder phải render đúng format này.

### 3.5. Job queue & realtime
- Bảng `jobs` (SQLite): `id, story_id, type, status, progress, created_at`.
- Worker tokio: pop job → chạy pipeline → cập nhật progress → stream token qua SSE.
- **1 GPU job/lần** (mutex/semaphore), các job khác xếp hàng (`queued`).
- UI dashboard theo dõi qua SSE; reader chỉ đọc chương đã publish.

### 3.6. PWA & offline (reader)
- `manifest.webmanifest` + service worker (Workbox) → cài được, cache app shell.
- **IndexedDB (Dexie)** cache: danh sách truyện + chương đã đọc/tải.
- Chiến lược: network-first cho API mới, stale-while-revalidate cho nội dung tĩnh.
- Background sync: khi online, đồng bộ chương mới + tiến độ đọc.
- Đánh dấu "tải để đọc offline" từng truyện.

---

## 4. Cấu hình GPU 8GB VRAM (RTX 3060 Ti)

### 4.1. Vì sao phải tinh chỉnh
Card có **8GB VRAM** nhưng desktop/browser đang chiếm ~6.7GB. Model Q4_K_M + KV cache
+ buffer cần ~6–7GB ⇒ phải canh để **tổng ≤ 8GB**, nếu không sẽ OOM.

### 4.2. Tham số llama.cpp đề xuất (vừa 8GB)
```powershell
# Toàn bộ layer lên GPU, context 8k, flash-attention bật
-ngl 99            # 99 = đẩy hết layer (32 layer) lên GPU
-c 8192            # context 8192 token
-fa on             # flash attention (giảm bộ nhớ KV + nhanh hơn)
--cache-type-k f16 --cache-type-v f16
-t 8               # số thread CPU (tuỳ chỉnh theo CPU)
```

Ước lượng bộ nhớ (Llama-3.1-8B, GQA 8 KV-head, 32 layer):
- Weights Q4_K_M: **~4.9 GB**
- KV cache @ 8192 ctx, f16: **~1.0 GB**
- Compute buffer + overhead: **~0.5–0.9 GB**
- **Tổng ≈ 6.3–6.8 GB < 8 GB** ✅

### 4.3. Nếu vẫn OOM / máy lag (giảm dần)
- Giảm context: `-c 4096` (KV cache còn ~0.5GB).
- Giảm layer GPU: `-ngl 28` hoặc `24` (đẩy phần đuôi xuống CPU).
- Nén KV cache: `--cache-type-k q8_0 --cache-type-v q8_0` (giảm ~một nửa KV).
- Đóng app ngốn VRAM (trình duyệt bật hardware accel, game, overlay…).

### 4.4. Script chạy sẵn
Xem `scripts/run-llama-server-8gb.ps1` — khởi động `llama-server` với cấu hình trên
(OpenAI-compatible API ở `http://127.0.0.1:8080`). Dùng để **test model + làm sidecar
giai đoạn 0**.

---

## 5. Stack chi tiết theo lớp

### Backend (Rust)
| Thư viện            | Vai trò                                   |
|---------------------|-------------------------------------------|
| `axum`              | HTTP server + SSE streaming               |
| `tokio`             | async runtime, job worker                 |
| `llama-cpp-2`       | nhúng llama.cpp in-process (chuẩn)        |
| `serde` / `serde_json` | JSON API + structured output          |
| `sqlx` (SQLite)     | lưu truyện/chương/job/summary             |
| `minijinja`         | render prompt (`__SYSTEM__/__USER__/...`) |
| `tracing`           | logging                                   |
| `uuid` / `chrono`   | id & thời gian                            |

### Frontend (TypeScript)
| Thư viện            | Vai trò                                   |
|---------------------|-------------------------------------------|
| React + Vite + TS   | UI dashboard + reader                     |
| Tailwind + shadcn/ui| giao diện nhanh, đẹp                      |
| TanStack Query      | data fetching/cache                       |
| vite-plugin-pwa     | service worker + manifest (PWA)           |
| Dexie (IndexedDB)   | offline cache chương                      |
| React Router        | route dashboard vs reader                 |

### Dữ liệu (SQLite)
Bảng chính: `stories`, `characters`, `world_facts`, `chapters`, `scenes`,
`summaries`, `jobs`, `settings`, `reading_progress`.

---

## 6. Lộ trình triển khai (roadmap)

**Phase 0 — Nền & kiểm chứng (đã xong phần lớn)**
- [x] Tải model Q4_K_M + llama.cpp CUDA (8GB) — sha256 đã xác minh.
- [x] Chạy thử trên GPU: `ngl 99`, Q4_K_M, **~80 tok/s sinh / ~1400 tok/s prefill**.
- [x] `require.txt` + `make install` (idempotent, không tải trùng).

**Phase 1 — Backend MVP (Rust)**
- [ ] axum + SQLite + `LlmEngine` (Sidecar trước, Embedded sau).
- [ ] API: tạo truyện, sinh 1 chương, stream token.
- [ ] Prompt builder đúng format `__SYSTEM__/__USER__/__ASSISTANT__`.
- [ ] Job queue 1-GPU.

**Phase 2 — Pipeline tự động**
- [ ] Outline → chapter → scene; rolling summary; story bible.
- [ ] Structured output (grammar/JSON) cho dàn ý.

**Phase 3 — Dashboard**
- [ ] Quản lý truyện/nhân vật/prompt; theo dõi job realtime (SSE).

**Phase 4 — Reader PWA**
- [ ] Manifest + service worker + offline IndexedDB + sync.

**Phase 5 — Đóng gói & embedded**
- [ ] Cài CUDA Toolkit + MSVC + cmake → build `llama-cpp-2` CUDA.
- [ ] Chuyển `SidecarEngine` → `EmbeddedEngine`; đóng gói 1 gói portable.

---

## 7. Rủi ro & cách xử lý

| Rủi ro                                 | Cách xử lý                                         |
|----------------------------------------|----------------------------------------------------|
| VRAM 8GB chật, desktop chiếm nhiều     | Giảm `-ngl`/`-c`, nén KV `q8_0`, đóng app nặng      |
| Build CUDA embedded cần toolchain      | Phase 0 dùng prebuilt sidecar; Phase 5 cài toolkit |
| Model quên mạch truyện ở context ngắn  | Rolling summary + story bible + retrieval nhẹ      |
| Sinh truyện nhiều bước → chậm          | Job queue + stream tiến trình + cho chạy nền       |
| Model RP "uncensored"                  | Đặt system prompt/guardrail theo mục đích dự án    |
