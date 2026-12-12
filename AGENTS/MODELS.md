# MODELS — Ma trận mô hình AI của dự án

> File này ghi **vai trò chính thức** của từng model, params chạy, và kết quả kiểm tra.
> Cập nhật sau mỗi lần thử model (BNS-02 → BNS-08, V6.9–V6.10 trong `BACKLOG.md`).

## Quy tắc vai trò (bất biến — chốt theo quyết định người dùng)

1. **CHỈ 1 llama-server chạy tại 1 thời điểm** (VRAM 8GB không đủ chứa 2 model cùng lúc).
   Muốn đổi model → pipeline reload (xem task V6.9), không chạy song song.
2. **Ternary-Bonsai-2.5-27B (Q2_0) là model DUY NHẤT mặc định — làm MỌI việc**:
   - **Writer**: viết nội dung chương (scene text).
   - **Orchestrator (điều phối chính)**: title, premise, world, characters, main plot,
     chapter outline, chapter title, chapter summary — các pha planning.
   - **Reviewer (kiểm tra)**: AI-as-judge trong validation pipeline (V7.4) + repair.
   - Tách vai bằng **system prompt + sampling params khác nhau theo pha**, không phải
     bằng model khác nhau (xem BNS-06).
3. Aion-RP-8B, NeuralDaredevil-8B, EtherealRainbow v0.3: **ứng viên thay thế/đổi qua lại**.
   CHỈ model nào chứng minh được **năng lực chuyên biệt** vượt Bonsai ở một vai cụ thể
   (vd: chuyên tóm tắt, chuyên dàn ý) qua bài test BNS-07 mới được gán vai đó — và ghi
   bằng chứng vào file này. Không có bằng chứng → không dùng.
4. Bonsai **KHÔNG phải** "chỉ phụ trợ" nữa — đây là thay đổi so với thiết kế ban đầu,
   do người dùng xác nhận model chạy được trên máy (5.6GB bản PTQ1_0 / 7.25GB bản Q2_0).

## Danh sách model

### Ternary-Bonsai-2.5-27B — MODEL MẶC ĐỊNH (mọi vai trò)

| | |
|---|---|
| Nguồn | https://huggingface.co/prism-ml/Ternary-Bonsai-2.5-27B-GGUF |
| File chuẩn | `Ternary-Bonsai-2.5-27B-Q2_0.gguf` (7.25GB) — chạy **stock llama.cpp ≥ b11556** |
| SHA256 (LFS oid) | `84496171ca79d4d33fb45612a2afd8303ec494baf916281023b7dc9cb3b3b9fa` |
| Variant MTP | `Ternary-Bonsai-2.5-27B-Q2_0-mtp.gguf` (7.91GB) — thử speculative decoding (BNS-08) |
| Runtime | `vendor/llama.cpp/bin` b12977 (≥ b11556, có FWHT/Hadamard kernels) — OK |
| Kiến trúc | Qwen3.8-27B hybrid-attention, ternary g128, context 262K, reasoning xhigh/medium |
| Params khuyến nghị | thinking: `temp=1.0 top_p=0.95 top_k=20 min_p=0` · instruct: `temp=0.7 top_p=0.80 top_k=20 min_p=0 presence_penalty=1.5` · **luôn `-np 1`** (known issue VRAM) · `--min-p 0` bắt buộc (override default 0.05) |
| Params dự kiến 8GB | `-ngl 99 -c 8192 -fa on --cache-type-k q8_0 --cache-type-v q8_0 -np 1 -t 8` (chỉnh theo BNS-04) |
| Endpoint | `http://127.0.0.1:8080` (`LLM_BASE_URL`) |
| Trạng thái | ✅ Đã tải + verify SHA256 + chạy thử OK (40 tok/s, output tiếng Việt chuẩn) |

**Lưu ý runtime:** build stock < b11556 load Q2_0 **không báo lỗi nhưng ra output rác** —
verify `llama-server.exe --version` trước khi chạy. Bản PTQ1_0/PQ2_0 cần fork PrismML
(xem V6.10, tùy chọn).

### Aion-RP-3.1-8B (Q4_K_M) — ỨNG VIÊN (hiện chưa vai trò chính thức)

| | |
|---|---|
| File | `assets/models/Aion-RP-3.1-8B-Q4_K_M.gguf` (4.58 GB) |
| Nguồn | đã tải + verify SHA256 (xem `require.txt`) |
| Prompt format | `__SYSTEM__: ... __USER__: ... __ASSISTANT__: ...`, temp 0.7 |
| Params 8GB VRAM | `-ngl 99 -c 8192 -fa on --cache-type-k f16 --cache-type-v f16 -t 8` |
| Benchmark | ~80 tok/s generation, ~1400 tok/s prefill (bench đã chạy, vòng 0) |
| Trạng thái | ⏸ Tạm giữ làm baseline so sánh (BNS-07); model đã tải sẵn |

### NeuralDaredevil-8B — ỨNG VIÊN CHƯA TẢI

| | |
|---|---|
| Vai trò tiềm năng | Dark fantasy, sáng tác tự do — thay writer nếu chứng minh được (BNS-07) |
| Trạng thái | ✅ Đã tải + verify SHA256 (Q4_K_M, 4.58 GiB) — chờ test BNS-07 |

### EtherealRainbow v0.3-8B — ỨNG VIÊN CHƯA TẢI

| | |
|---|---|
| Vai trò tiềm năng | Văn phong sáng tạo, truyện dài — thay writer nếu chứng minh được (BNS-07) |
| Lưu ý | **Bắt buộc kiểm tra tiếng Việt** trước khi xét dùng |
| Trạng thái | ✅ Đã tải + verify SHA256 (Q4_K, 4.58 GiB) — chờ test BNS-07 |

## Eval harness — so sánh 3 model (BNS-07)

Chạy trên **máy GPU** (model thật), không chạy trong CI:

```powershell
make eval-models                       # tự switch 3 model rồi chấm
# hoặc chấm 1 model đang chạy:
node scripts/eval-story.mjs --model bonsai
```

- Bộ prompt: `evals/prompts/story-vi.json` (10 prompt tiếng Việt: mở đầu, đối thoại,
  miêu tả, hành động, cao trào, kết, kinh dị, hài, lãng mạn, dàn ý JSON).
- Chấm tự động: độ dài, có dấu tiếng Việt, **câu lẫn tiếng Anh**, **tỉ lệ lặp 8-gram**,
  JSON hợp lệ (prompt dàn ý).
- Report JSON lưu ở `evals/reports/` (đã gitignore). Ghi kết quả tóm tắt vào bảng
  "Log thử nghiệm" bên dưới + cập nhật vai trò model nếu có bằng chứng vượt Bonsai.

## Log thử nghiệm (append-only)

| Ngày | Model | Việc | Kết quả |
|------|-------|------|---------|
| (vòng 0) | Aion-RP-8B | Bench GPU + text-gen | PASS (~80 tok/s) |
| 2026-12-10 | Bonsai 2.5 27B Q2_0 | Tải + verify SHA256 | ✅ khớp (7.15 GiB) |
| 2026-12-10 | NeuralDaredevil 8B Q4_K_M | Tải + verify SHA256 | ✅ khớp (4.58 GiB) |
| 2026-12-10 | EtherealRainbow v0.3 Q4_K | Tải + verify SHA256 | ✅ khớp (4.58 GiB) |
| 2026-12-10 | VieNeu-TTS int8 + MOSS codec | Tải + verify SHA256 | ✅ khớp (~158 MB) |
