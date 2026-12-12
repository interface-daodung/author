# switch-model.ps1 — dừng llama-server đang chạy và nạp model khác (V6.9).
#
# Backend gọi script này qua POST /api/system/reload-model, nhưng cũng chạy tay được:
#   .\scripts\switch-model.ps1 -ModelFile bonsai
#   .\scripts\switch-model.ps1 -ModelFile neuraldaredevil -Ctx 4096
#
# Script trả về exit 0 khi /v1/models đã báo đúng model mới.
param(
    [string]$ModelFile = "Ternary-Bonsai-2.5-27B-Q2_0.gguf",
    [int]$Ctx = 4096,
    [string]$Kv = "q8_0",
    [int]$Port = 8080,
    [int]$TimeoutSec = 150
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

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
if (!(Test-Path $ModelPath)) { throw "Không tìm thấy model: $ModelPath (chạy 'make install')" }

$modelName = [System.IO.Path]::GetFileName($ModelPath)

# --- Dừng process đang giữ port (llama-server cũ) ---
$conns = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if ($conns) {
    foreach ($c in $conns) {
        Write-Host "[stop] PID $($c.OwningProcess) đang giữ port $Port"
        Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
    }
} else {
    Get-Process llama-server -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
}
Start-Sleep -Seconds 2

# --- Start server mới (detached, log vào .tmp) ---
$logDir = Join-Path $root '.tmp'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$log = Join-Path $logDir ("llama-" + [System.IO.Path]::GetFileNameWithoutExtension($ModelPath) + ".log")
$runner = Join-Path $PSScriptRoot 'run-model-8gb.ps1'

function Quote-Arg([string]$value) {
    if ($value -match '\s') { return '"' + $value + '"' }
    return $value
}

$argLine = (@(
    '-NoProfile', '-ExecutionPolicy', 'Bypass',
    '-File', (Quote-Arg $runner),
    '-ModelFile', (Quote-Arg $ModelPath),
    '-Ctx', $Ctx,
    '-Kv', $Kv,
    '-Port', $Port
) -join ' ')

Write-Host "[start] $modelName (ctx=$Ctx kv=$Kv) — log: $log"
Start-Process -FilePath 'powershell.exe' -ArgumentList $argLine `
    -WindowStyle Hidden `
    -RedirectStandardOutput $log `
    -RedirectStandardError "$log.err" | Out-Null

# --- Chờ health + /v1/models báo đúng model ---
$deadline = (Get-Date).AddSeconds($TimeoutSec)
while ((Get-Date) -lt $deadline) {
    try {
        $health = Invoke-RestMethod "http://127.0.0.1:$Port/health" -TimeoutSec 3
        if ($health) {
            $models = Invoke-RestMethod "http://127.0.0.1:$Port/v1/models" -TimeoutSec 3
            $id = $models.data[0].id
            if ($id -and ($id -like "*$modelName*")) {
                Write-Host "[ok] đang phục vụ: $id" -ForegroundColor Green
                exit 0
            }
        }
    } catch {
        # Server chưa lên; tiếp tục chờ.
    }
    Start-Sleep -Seconds 2
}

throw "Timeout sau ${TimeoutSec}s: $modelName chưa sẵn sàng. Xem log: $log"
