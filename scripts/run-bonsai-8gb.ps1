# run-bonsai-8gb.ps1
# Khởi động llama-server cho Ternary-Bonsai-2.5-27B Q2_0 (profile 8GB VRAM, 1 user).
# Theo khuyến nghị model card: -np 1 (bắt buộc với GPU < 10GB), --min-p 0,
# instruct: temp 0.7 / top-p 0.8 / top-k 20 / presence_penalty 1.5.
#
# Ví dụ:
#   .\scripts\run-bonsai-8gb.ps1
#   .\scripts\run-bonsai-8gb.ps1 -Ctx 16384 -Kv q8_0
#   .\scripts\run-bonsai-8gb.ps1 -Reasoning medium        # nhanh hơn (mặc định xhigh)

param(
    [string]$ModelPath = "",
    [int]$Ngl = 99,
    [int]$Ctx = 8192,
    [string]$Kv = "q8_0",
    [int]$Threads = 8,
    [int]$Parallel = 1,          # BẮT BUỘC 1 với GPU 8GB
    [double]$Temp = 0.7,
    [double]$TopP = 0.8,
    [int]$TopK = 20,
    [double]$PresencePenalty = 1.5,
    [string]$Reasoning = "",     # "" = mặc định (xhigh) | medium
    [string]$ReasoningFormat = "deepseek",  # tách thinking vào reasoning_content, content sạch
    [string]$HostAddr = "127.0.0.1",
    [int]$Port = 8080
)

$ErrorActionPreference = 'Stop'
$root   = Split-Path -Parent $PSScriptRoot
$binDir = Join-Path $root 'vendor\llama.cpp\bin'
$exe    = Join-Path $binDir 'llama-server.exe'
if (-not $ModelPath) { $ModelPath = Join-Path $root 'assets\models\Ternary-Bonsai-2.5-27B-Q2_0.gguf' }

if (!(Test-Path $exe))       { throw "Khong tim thay llama-server.exe: $exe (chay 'make install')" }
if (!(Test-Path $ModelPath)) { throw "Khong tim thay model: $ModelPath (xem BNS-03)" }

# Kiểm tra build >= b11556 (build cu load Q2_0 ra rac, khong bao loi)
# llama-server ghi version ra stderr; voi $ErrorActionPreference='Stop' PowerShell coi do la
# loi terminating -> tam ha xuong 'Continue' trong luc lay version.
$prevEap = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
$ver = & $exe --version 2>&1 | Out-String
$ErrorActionPreference = $prevEap
if ($ver -notmatch 'build\s+(\d+)') {
    Write-Warning "Khong doc duoc build number; hay chac chan llama.cpp >= b11556."
} else {
    $build = [int]$Matches[1]
    if ($build -lt 11556) { throw "llama.cpp build $build < 11556 -> Q2_0 se ra output rac. Cap nhat vendor/." }
    Write-Host "llama.cpp build $build (>= 11556 OK)" -ForegroundColor DarkGray
}

$env:PATH = $binDir + ';' + $env:PATH

Write-Host "=== Bonsai 2.5 27B Q2_0 (8GB profile) ===" -ForegroundColor Cyan
Write-Host "model : $ModelPath"
Write-Host "ngl   : $Ngl | ctx: $Ctx | kv: $Kv | np: $Parallel | threads: $Threads"
Write-Host "sample: temp=$Temp top_p=$TopP top_k=$TopK presence=$PresencePenalty min_p=0"
Write-Host "api   : http://${HostAddr}:${Port}  (/v1/chat/completions)"
Write-Host ""

$args = @(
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
if ($Reasoning) { $args += @('--reasoning-effort', $Reasoning) }
if ($ReasoningFormat) { $args += @('--reasoning-format', $ReasoningFormat) }

& $exe @args
