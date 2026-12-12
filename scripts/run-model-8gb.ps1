# run-model-8gb.ps1 — chạy llama-server với 1 model bất kỳ (profile 8GB VRAM).
# Dùng cho Model Lab (test 3 model). Khác run-bonsai-8gb.ps1 ở chỗ nhận mọi model.
#
# Ví dụ:
#   .\scripts\run-model-8gb.ps1 -ModelFile Ternary-Bonsai-2.5-27B-Q2_0.gguf
#   .\scripts\run-model-8gb.ps1 -ModelFile neuraldaredevil -Ctx 4096
#   .\scripts\run-model-8gb.ps1 -ModelFile etherealrainbow -Reasoning medium
param(
    [string]$ModelFile = "Ternary-Bonsai-2.5-27B-Q2_0.gguf",
    [int]$Ngl = 99,
    [int]$Ctx = 4096,
    [string]$Kv = "q8_0",
    [int]$Threads = 8,
    [int]$Parallel = 1,
    [double]$Temp = 0.7,
    [double]$TopP = 0.8,
    [int]$TopK = 20,
    [double]$PresencePenalty = 1.5,
    [string]$Reasoning = "medium",
    [string]$ReasoningFormat = "deepseek",
    [string]$HostAddr = "127.0.0.1",
    [int]$Port = 8080
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$binDir = Join-Path $root 'vendor\llama.cpp\bin'
$exe = Join-Path $binDir 'llama-server.exe'

# Alias ngắn → tên file trong assets/models
$aliases = @{
    'bonsai'          = 'Ternary-Bonsai-2.5-27B-Q2_0.gguf'
    'neuraldaredevil' = 'NeuralDaredevil-8B-abliterated-Q4_K_M.gguf'
    'etherealrainbow' = 'EtherealRainbow-v0.3-rc11-8B-Q4_K.gguf'
}
$key = $ModelFile.ToLower()
if ($aliases.ContainsKey($key)) { $ModelFile = $aliases[$key] }

if ([System.IO.Path]::IsPathRooted($ModelFile)) {
    $ModelPath = $ModelFile
} else {
    $ModelPath = Join-Path $root "assets\models\$ModelFile"
}

if (!(Test-Path $exe)) { throw "Không tìm thấy llama-server.exe: $exe (chạy 'make install')" }
if (!(Test-Path $ModelPath)) { throw "Không tìm thấy model: $ModelPath (chạy 'make install')" }

$env:PATH = $binDir + ';' + $env:PATH

$serverArgs = @(
    '-m', $ModelPath,
    '-ngl', $Ngl,
    '-c', $Ctx,
    '-fa', 'on',
    '--cache-type-k', $Kv,
    '--cache-type-v', $Kv,
    '-np', $Parallel,
    '-t', $Threads,
    '--temp', $Temp,
    '--top-p', $TopP,
    '--top-k', $TopK,
    '--min-p', 0,
    '--presence-penalty', $PresencePenalty,
    '--host', $HostAddr,
    '--port', $Port
)
if ($Reasoning) { $serverArgs += @('--reasoning-effort', $Reasoning) }
if ($ReasoningFormat) { $serverArgs += @('--reasoning-format', $ReasoningFormat) }

Write-Host "=== llama-server: $([System.IO.Path]::GetFileName($ModelPath)) ===" -ForegroundColor Cyan
Write-Host "ngl=$Ngl ctx=$Ctx kv=$Kv np=$Parallel threads=$Threads"
Write-Host "api=http://${HostAddr}:${Port}"
Write-Host ""

& $exe @serverArgs
