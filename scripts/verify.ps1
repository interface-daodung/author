# verify.ps1 — cổng kiểm tra trước khi commit/push (không gọi LLM thật).
# Chạy: make verify   (hoặc powershell -File scripts/verify.ps1)
param(
    [switch]$Fast   # bỏ bước build (nhanh hơn khi chỉ sửa docs/test)
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$npm = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $npm) { $npm = Get-Command npm -ErrorAction SilentlyContinue }
if (-not $npm) {
    Write-Host "Không tìm thấy npm. Cài Node.js >= 20 rồi chạy lại." -ForegroundColor Red
    exit 127
}

function Invoke-Npm([string]$label, [string[]]$arguments) {
    Write-Host ""
    Write-Host "=== $label ===" -ForegroundColor Cyan
    & $npm.Source @arguments
    if ($LASTEXITCODE -ne 0) {
        Write-Host "FAIL: $label (exit $LASTEXITCODE)" -ForegroundColor Red
        exit $LASTEXITCODE
    }
}

Invoke-Npm "typecheck" @('run', 'typecheck')
Invoke-Npm "unit tests (mock LLM, không cần model)" @('test')
if (-not $Fast) {
    Invoke-Npm "build" @('run', 'build')
}

Write-Host ""
Write-Host "VERIFY OK — typecheck + tests$(if (-not $Fast) { ' + build' }) đều pass." -ForegroundColor Green
