# author

> README định hướng dự án: **mục tiêu**, **luật bắt buộc khi code**, và **quy ước phụ thuộc**.
> Đọc kỹ file này trước khi viết bất kỳ dòng code nào.

---

## 1. Định mục tiêu

### 1.1. Mục tiêu cốt lõi (đã chốt)

- **Sidecar portable**: dùng llama.cpp bản portable trong `vendor/`, chạy `llama-server`
  như service riêng (OpenAI-compatible HTTP). Không yêu cầu cài đặt toàn hệ thống.
- **Ứng dụng tự chứa (self-contained)**: sau khi clone + `make install` là chạy được,
  không phụ thuộc file nằm ngoài thư mục dự án.
- **Mọi phụ thuộc được khai báo và lưu vết** trong `require.txt`; cài đặt/kiểm tra
  tự động bằng `make install`.

### 1.2. Mục tiêu chi tiết (sản phẩm)

Xây một ứng dụng **tự động viết truyện bằng AI local**, gồm 3 khối:

1. **Dashboard quản trị (web UI)** để điều khiển quá trình sáng tác:
   - Quản lý truyện, chương, nhân vật, bối cảnh ("story bible").
   - Tạo và theo dõi **job sinh truyện tự động** (dàn ý → chương → cảnh), xem tiến trình realtime.
   - Cấu hình prompt, tham số sinh (temperature, context…), chọn model.
2. **Web đọc truyện dạng PWA** cho người đọc:
   - Cài được như app (Add to Home Screen), chạy được icon riêng.
   - Đọc **offline** (cache chương đã tải), tự đồng bộ khi có mạng.
   - Giao diện đọc mượt, có mục lục, đánh dấu tiến độ đọc.
3. **Backend viết truyện bằng AI local**:
   - Chạy model **Ternary-Bonsai-2.5-27B Q2_0** (mặc định) qua **llama-server sidecar**
     (xem Luật 2); có thể đổi sang NeuralDaredevil / EtherealRainbow để so sánh.
   - Pipeline sinh truyện nhiều bước, giữ mạch truyện bằng "story bible" + tóm tắt cuộn (rolling summary) trong giới hạn context.
   - Hàng đợi job (GPU chỉ chạy 1 job/lần), stream token về UI.
   - Toàn bộ chạy **local, self-contained, tối ưu GPU 8GB VRAM**.

**Mục tiêu kỹ thuật:**

- [x] Chạy được model local trên **RTX 3060 Ti 8GB VRAM**, cấu hình vừa 8GB.
- [x] llama-server sidecar portable (binary + model trong dự án, gọi qua HTTP).
- [ ] Dashboard điều khiển được job sinh truyện + xem tiến trình realtime
  (queue/cancel đã code + unit test, chờ smoke test runtime trên máy GPU).
- [ ] Reader là PWA: cài được + đọc offline + đồng bộ.
- [ ] Dữ liệu lưu local (SQLite), đóng gói self-contained, `make install` dựng lại được.

**Ngoài phạm vi (non-goals) giai đoạn đầu:**

- Không huấn luyện/fine-tune model (chỉ suy luận).
- Không multi-user/cloud; ưu tiên chạy máy đơn.
- Không hỗ trợ đa GPU / model > 8GB VRAM ở bản đầu.

---

## 2. Luật bất biến khi code (MUST / MUST NOT)

Các luật dưới đây là **bắt buộc**. Mọi PR/thay đổi vi phạm đều bị coi là sai.

### Luật 1 — Không để file ngoài dự án

- Mọi file tạm (**tmp**) mà dự án **cần dùng** đều **phải nhúng vào trong dự án**
  (ví dụ: `vendor/`, `third_party/`, `assets/`), **không** được để ở thư mục tmp của
  hệ thống hay ngoài repo.
- File tạm dùng một lần / không cần giữ thì đặt trong `.tmp/` **của dự án**, được phép
  xóa bất cứ lúc nào. Thư mục `.tmp/` phải nằm trong `.gitignore`.
- **Cấm** code/script tham chiếu đường dẫn tuyệt đối ra ngoài dự án
  (vd: `C:\Users\...\Temp\...`, `/tmp/...`, `$HOME/...`).
- Quy tắc nhớ nhanh: *"Thứ gì cần để chạy → nằm trong repo. Thứ gì bỏ được → nằm trong `.tmp/`."*

### Luật 2 — llama.cpp chạy sidecar portable (đã chốt)

- llama.cpp dùng bản **portable** trong `vendor/llama.cpp/bin/`, chạy `llama-server`
  như **service riêng** ở `127.0.0.1:8080`; backend gọi qua OpenAI-compatible API.
- Binary/archive phải khai báo trong `require.txt` và nằm trong dự án (self-contained).
- **Không** phụ thuộc cài đặt toàn hệ thống; **không** tự ý đổi sang nhúng in-process.
  Nhúng trực tiếp là hướng dài hạn tùy chọn (xem `AGENTS/DECISIONS.md` ADR-001).

### Luật 3 — Lưu vết mọi thư viện / file tải về trong `require.txt`

- Mọi **thư viện bên thứ ba** và mọi **file được tải về** (model, archive, binary…)
  đều **phải** được khai báo trong `require.txt`.
- **Cấm** commit/đưa vào dự án một phụ thuộc mà không có dòng khai báo tương ứng
  trong `require.txt`.
- Mỗi mục phải có **checksum (sha256)** để xác minh tính toàn vẹn.

### Luật 4 — `make install` là nguồn cài đặt duy nhất, idempotent

`make install` **phải**:

1. Đọc `require.txt`.
2. Kiểm tra từng mục đã có trong dự án chưa.
3. **Chỉ tải/cài những mục còn thiếu — không tải trùng** cái đã có.
4. Xác minh `sha256` sau khi tải; sai thì báo lỗi và dừng.
5. In báo cáo tổng kết (đã có / vừa tải / lỗi).

Yêu cầu: chạy lại nhiều lần **không lỗi** và **không tải lại** tài nguyên đã tồn tại.

---

## 3. Cấu trúc thư mục đề xuất

```
author/
├── README.md          # file này — mục tiêu + luật
├── require.txt        # kê khai toàn bộ phụ thuộc (thư viện + file tải về)
├── Makefile           # chứa target `install`
├── .gitignore         # phải ignore .tmp/, build/, vendor tải động...
├── .tmp/              # file tạm, được phép xóa (KHÔNG commit)
├── vendor/            # thư viện nhúng trong dự án, vd llama.cpp
│   └── llama.cpp/
├── third_party/       # thư viện bên thứ ba khác
├── assets/            # model, dữ liệu cần để chạy
└── src/               # mã nguồn dự án
```

---

## 4. Định dạng `require.txt`

Mỗi dòng là một phụ thuộc, các trường phân tách bằng dấu `|`. Dòng bắt đầu bằng `#`
là chú thích.

```
# name | type | version | url | sha256 | dest
```

| Trường    | Ý nghĩa                                                        |
|-----------|----------------------------------------------------------------|
| `name`    | Tên định danh phụ thuộc                                        |
| `type`    | `git` · `archive` · `file`                                      |
| `version` | Tag/commit/biến thể (ghi rõ để truy vết)                       |
| `url`     | Nguồn tải (repo git hoặc link file)                            |
| `sha256`  | Mã băm để xác minh (`-` nếu là `git` và pin bằng commit)       |
| `dest`    | Đường dẫn **bên trong dự án** để đặt phụ thuộc                 |

Ví dụ:

```
# name            | type    | version   | url                                                       | sha256     | dest
llama.cpp         | git     | b4000     | https://github.com/ggml-org/llama.cpp.git                 | -          | vendor/llama.cpp
nlohmann-json     | archive | v3.11.3   | https://github.com/nlohmann/json/archive/refs/tags/v3.11.3.tar.gz | <sha256> | third_party/json
model-q4_k_m      | file    | q4_k_m    | https://example.com/models/model.gguf                     | <sha256>   | assets/models/model.gguf
```

> Mọi `dest` **bắt buộc** nằm trong dự án — đúng Luật 1.

---

## 5. Hành vi `make install` (đặc tả)

```
make install:
  for entry in require.txt:
      if dest tồn tại và checksum khớp:
          → bỏ qua (không tải trùng)
      else:
          → tải theo type (git clone / archive / file)
          → đặt vào dest
          → xác minh sha256  (nếu không khớp → xóa, báo lỗi, dừng)
  in tổng kết: [ok] đã có, [new] vừa tải, [err] lỗi
```

Nguyên tắc:
- **Idempotent**: chạy lại an toàn, không tải lại thứ đã có.
- **Fail fast**: checksum sai → dừng, không để lại rác.
- **Self-contained**: chỉ tải vào `dest` trong dự án, không ghi ra ngoài.

---

## 6. Quy ước code

- Không hard-code đường dẫn tuyệt đối; dùng đường dẫn tương đối trong dự án.
- Không tự ý thêm thư viện ngoài: mọi thư viện mới → thêm dòng vào `require.txt` trước.
- File tạm chỉ sinh ra trong `.tmp/`; không ghi lung tung ra hệ thống.
- Giữ thay đổi nhất quán với cấu trúc, đặt tên và phong cách code xung quanh.
- Trước khi kết thúc task: chạy `make install` để đảm bảo đủ phụ thuộc.

---

## 7. Quy trình làm việc

1. Đọc `README.md` (file này) — nắm mục tiêu và luật.
2. Cần phụ thuộc mới? → khai báo vào `require.txt`.
3. Chạy `make install` để cài/kiểm tra (không tải trùng).
4. Code trong `src/`, tài nguyên trong `assets/`, thư viện trong `vendor/` / `third_party/`.
5. Rác tạm → `.tmp/` (được xóa, không commit).

---

## 8. Trạng thái hiện tại & việc tiếp theo

### 8.1. Đã hoàn thành (Phase 0 — nền tảng)

- [x] **Model AI**: `Aion-RP-Llama-3.1-8B` bản **Q4_K_M** (4.58 GiB) → `assets/models/`,
      đã xác minh sha256.
- [x] **llama.cpp CUDA 13.5** (build b12977) → `vendor/llama.cpp/bin/`, có CUDA runtime DLLs.
- [x] **Chạy thử trên GPU** (RTX 3060 Ti 8GB): `ngl 99`, full layer trên VRAM,
      **~80 tok/s** sinh văn bản, **~1400 tok/s** prefill. Sinh truyện đúng format model.
- [x] `require.txt` khai báo đủ phụ thuộc + checksum.
- [x] `Makefile` target `install` + `scripts/install.ps1` (idempotent, không tải trùng).
- [x] `.gitignore` cho `.tmp/`, model và binary tải động.
- [x] `TECH_PLAN.md` — kế hoạch công nghệ chi tiết.

### 8.2. Việc tiếp theo

- [x] **Phase 1**: backend Node/Express + SQLite + llama-server sidecar, API sinh 1 chương.
- [x] **Phase 2**: pipeline outline → chương → cảnh + rolling summary.
- [ ] **Phase 3**: dashboard quản trị + job queue realtime (SSE) + hủy job
  (đã code, chờ smoke test trên máy GPU).
- [ ] **Phase 4**: reader PWA (offline + sync).
- [ ] **Phase 5 (tùy chọn)**: đánh giá nhúng llama.cpp in-process thay sidecar.
- [ ] Chủ dự án có thể bổ sung **Mục tiêu chi tiết** (mục 1.2) nếu cần.

---

## 9. Lưu ý môi trường Windows (quan trọng)

Dự án có thể nằm ở đường dẫn có **dấu tiếng Việt** (ví dụ `D:\dự án\author`). Bản `make`
cài qua winget **không tự dò được `Makefile`** trong đường dẫn Unicode, nên `make install`
trần có thể báo *"No rule to make target 'install'"*.

**Cách chạy đúng** (chỉ định rõ makefile):

```powershell
make -f Makefile install
# hoặc chạy thẳng script (tương đương):
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install.ps1
```

Nếu chuyển dự án sang đường dẫn **không dấu** (ví dụ `D:\author`), `make install`
trần sẽ chạy bình thường.
