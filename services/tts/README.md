# services/tts — VieNeu-TTS (đọc truyện thành tiếng)

Service TTS **riêng**, chạy **CPU (ONNX int8)** để nhường toàn bộ VRAM cho LLM.

- Source: `services/tts/vieneu/` (vendor từ fork [interface-daodung/VieNeu-TTS](https://github.com/interface-daodung/VieNeu-TTS), Apache-2.0).
- Model: `services/tts/model/onnx_int8/` + `services/tts/model/codec/` (gitignored, tải qua `require.txt`).
- Endpoint: `http://127.0.0.1:8001` — `GET/POST /stream`, docs tại `/docs`.
- 23 giọng preset tiếng Việt, mặc định `Minh Quân`; hỗ trợ cue `[cười]`, `[thở dài]`.

## Cài đặt

```powershell
# 1) Cài uv (nếu chưa có)
powershell -c "irm https://astral.sh/uv/install.ps1 | iex"

# 2) Tải model ONNX int8 vào project (đã khai báo trong require.txt)
hf download pnnbao-ump/VieNeu-TTS-v3-Turbo --include "onnx_int8/*" --local-dir services/tts/model
hf download OpenMOSS-Team/MOSS-Audio-Tokenizer-Nano-ONNX --include "moss_audio_tokenizer_decode_step.onnx" "moss_audio_tokenizer_decode_shared.data" "codec_browser_onnx_meta.json" --local-dir services/tts/model/codec

# 3) Cài deps Python của service
cd services/tts/vieneu
uv sync
cd ../../..
```

## Chạy

```powershell
.\scripts\run-tts-server.ps1
# hoặc: make -f Makefile run-tts
```

Mở http://localhost:8001/docs để thử.

## Gọi thử

```powershell
# Đọc 1 đoạn
curl "http://127.0.0.1:8001/stream?text=Xin%20ch%C3%A0o%20c%E1%BA%A3%20nh%C3%A0" --output out.wav

# Chọn giọng + cue cảm xúc
curl -X POST http://127.0.0.1:8001/stream -H "Content-Type: application/json" `
  -d '{\"text\":\"Hôm nay trời đẹp. [cười] Mình đọc thử một đoạn dài.\",\"voice_id\":\"Mai Anh\"}' `
  --output out.wav
```

## Tích hợp app (xem BACKLOG Vòng 9)

- Backend route `POST /api/tts/synthesize` proxy sang service này.
- Reader: bôi đen → nút "Đọc đoạn này"; nút "Đọc toàn chương" (chia khổ, highlight).

## Ghi chú

- Không public port 8001 (single-user, bind localhost).
- `model/` không commit — dựng lại bằng `make install`.
