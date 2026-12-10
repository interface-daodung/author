# MODELS — Ma trận mô hình AI của dự án

> File này ghi **vai trò chính thức** của từng model, params chạy, và kết quả kiểm tra.
> Cập nhật sau mỗi lần thử model (BNS-02 → BNS-08 trong `BACKLOG.md`).

## Quy tắc vai trò (bất biến)

1. **Writer mặc định = Aion-RP-3.1-8B Q4_K_M** — chỉ nó viết nội dung chương (scene text).
2. **Bonsai 2.5 27B = PHỤ TRỢ** — CHỈ làm các tác vụ planning/kiểm tra:
   Generate Story Title, Premise, World, Characters, Main Plot, Chapter Outline,
   Chapter Title, Chapter Summary. **KHÔNG được viết chương truyện.**
3. Model thay thế (NeuralDaredevil, EtherealRainbow) chỉ thay writer khi BNS-07 chứng minh
   chất lượng tiếng Việt tốt hơn.

## Danh sách model

### Aion-RP-3.1-8B (Q4_K_M) — WRITER MẶC ĐỊNH

| | |
|---|---|
| File | `assets/models/Aion-RP-3.1-8B-Q4_K_M.gguf` (4.58 GB) |
| Nguồn | đã tải + verify SHA256 (xem `require.txt`) |
| Prompt format | `__SYSTEM__: ... __USER__: ... __ASSISTANT__: ...`, temp 0.7 |
| Params 8GB VRAM | `-ngl 99 -c 8192 -fa on --cache-type-k f16 --cache-type-v f16 -t 8` |
| Benchmark | ~80 tok/s generation, ~1400 tok/s prefill (bench đã chạy) |
| Endpoint | `http://127.0.0.1:8080` (`LLM_BASE_URL`) |
| Trạng thái | ✅ Đang dùng |

### Ternary-Bonsai-2.5-27B — PHỤ TRỢ (chưa tích hợp)

| | |
|---|---|
| Nguồn | https://huggingface.co/prism-ml/Ternary-Bonsai-2.5-27B-GGUF |
| Size | 27B — **không vừa 8GB VRAM toàn bộ** → cần offload MoE sang CPU/RAM (`-ot`) hoặc quant nhỏ |
| Params dự kiến | chưa chốt — xem BNS-01/BNS-02 |
| Endpoint dự kiến | `http://127.0.0.1:8081` (`LLM_AUX_BASE_URL`) |
| Việc cần làm | BNS-01 → BNS-08 trong `BACKLOG.md` |
| Trạng thái | ⏳ Chưa tải |

### NeuralDaredevil-8B — ỨNG VIÊN WRITER THAY THẾ

| | |
|---|---|
| Vai trò | Dark fantasy, sáng tác tự do — model viết thay thế |
| Trạng thái | ⏳ Chưa thử (BNS-07) |

### EtherealRainbow v0.3-8B — ỨNG VIÊN WRITER THAY THẾ

| | |
|---|---|
| Vai trò | Văn phong sáng tạo, truyện dài |
| Lưu ý | **Bắt buộc kiểm tra tiếng Việt** (BNS-07) trước khi dùng |
| Trạng thái | ⏳ Chưa thử |

## Log thử nghiệm (append-only)

| Ngày | Model | Việc | Kết quả |
|------|-------|------|---------|
| (vòng 0) | Aion-RP-8B | Bench GPU + text-gen | PASS (~80 tok/s) |
| | | | |
