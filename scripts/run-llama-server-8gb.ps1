# run-llama-server-8gb.ps1
# Khởi động llama-server với cấu hình vừa 8GB VRAM (RTX 3060 Ti).
# Dùng để test model + làm "sidecar" ở giai đoạn 0.
#
# Ví dụ:
#   .\scripts\run-llama-server-8gb.ps1
#   .\scripts\run-llama-server-8gb.ps1 -Ngl 28 -Ctx 4096      # nếu máy lag/OOM
#   .\scripts\run-llama-server-8gb.ps1 -Ngl 99 -Ctx 8192 -Kv q8_0  # nén KV cache

param(
    [int]$Ngl = 99,          # số layer đẩy lên GPU (99 = hết)
    [int]$Ctx = 8192,        # context window
    [string]$Kv = "f16",     # kiểu KV cache: f16 | q8_0 | q4_0
    [int]$Threads = 8,       # số thread CPU
    [string]$HostAddr = "127.0.0.1",
    [int]$Port = 8080
)

$ErrorActionPreference = 'Stop'
$root  = Split-Path -Parent $PSScriptRoot
$binDir = Join-Path $root 'vendor\llama.cpp\bin'
$exe   = Join-Path $binDir 'llama-server.exe'
$model = Join-Path $root 'assets\models\Aion-RP-3.1-8B-Q4_K_M.gguf'

if (!(Test-Path $exe))   { throw "Khong tim thay llama-server.exe tai: $exe (chay 'make install')" }
if (!(Test-Path $model)) { throw "Khong tim thay model tai: $model (chay 'make install')" }

# Để llama-server tìm thấy các DLL CUDA runtime đi kèm
$env:PATH = $binDir + ';' + $env:PATH

Write-Host "=== llama-server (8GB VRAM profile) ===" -ForegroundColor Cyan
Write-Host "model : $model"
Write-Host "ngl   : $Ngl | ctx: $Ctx | kv: $Kv | threads: $Threads"
Write-Host "api   : http://${HostAddr}:${Port}  (OpenAI-compatible: /v1/chat/completions)"
Write-Host ""

& $exe `
    -m $model `
    -ngl $Ngl `
    -c $Ctx `
    -fa on `
    --cache-type-k $Kv `
    --cache-type-v $Kv `
    -t $Threads `
    --host $HostAddr `
    --port $Port
