# services/llm — LLM Service (llama-server)

Thư mục này chứa các script/cấu hình để chạy **llama-server như một service riêng**.

## Cách chạy

```powershell
# Từ root dự án:
make -f Makefile run-server
# hoặc trực tiếp:
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/run-llama-server-8gb.ps1
```

Service lắng nghe tại `http://127.0.0.1:8080` (OpenAI-compatible).

## Cấu hình 8GB VRAM

| Tham số | Giá trị | Ghi chú |
|---------|---------|---------|
| `-ngl` | 99 | Full 32 layer trên GPU |
| `-c` | 8192 | Context window |
| `-fa` | on | Flash attention |
| `--cache-type-k/v` | f16 | KV cache |
| `-t` | 8 | CPU threads |

Fallback nếu OOM: `-ngl 28 -c 4096 --cache-type-k/v q8_0`

## Binary

- `vendor/llama.cpp/bin/llama-server.exe` (build b12977 CUDA 13.5)
- Model: `assets/models/Aion-RP-3.1-8B-Q4_K_M.gguf`
