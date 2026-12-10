# run-tts-server.ps1
# Khởi động VieNeu-TTS (ONNX int8, CPU-only) — service riêng, port 8001.
# VRAM để dành cho LLM; TTS chạy CPU.
#
# Yêu cầu: uv (https://docs.astral.sh/uv/) — xem services/tts/README.md.
# Model local: services/tts/model/onnx_int8 + services/tts/model/codec
#   (tải bằng `make -f Makefile install` hoặc lệnh hf trong README).

param(
    [string]$HostAddr = "127.0.0.1",
    [int]$Port = 8001,
    [string]$Precision = "int8"
)

$ErrorActionPreference = 'Stop'
$root   = Split-Path -Parent $PSScriptRoot
$appDir = Join-Path $root 'services\tts\vieneu'
$model  = Join-Path $root 'services\tts\model\onnx_int8'
$codec  = Join-Path $root 'services\tts\model\codec'

if (!(Test-Path $appDir)) { throw "Khong tim thay source TTS: $appDir" }
if (!(Test-Path $model))  { throw "Khong tim thay model ONNX int8: $model (chay 'make install')" }

# Trỏ engine về model local trong dự án + UTF-8 cho tiếng Việt trên Windows
$env:VIENEU_PRECISION = $Precision
$env:VIENEU_ONNX_DIR  = $model
$env:VIENEU_CODEC_DIR = $codec
$env:PYTHONUTF8 = "1"
if ($env:HOST -eq $null) { $env:HOST = $HostAddr }
if ($env:PORT -eq $null) { $env:PORT = $Port }

Write-Host "=== VieNeu-TTS (int8 CPU) ===" -ForegroundColor Cyan
Write-Host "model  : $model"
Write-Host "codec  : $codec"
Write-Host "api    : http://${HostAddr}:${Port}  (docs: /docs, stream: /stream)"
Write-Host ""

Push-Location $appDir
try {
    uv run python -m apps.web_stream
} finally {
    Pop-Location
}
