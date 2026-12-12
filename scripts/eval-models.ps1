# eval-models.ps1 — chấm cả 3 model trên cùng bộ prompt tiếng Việt.
#
# Yêu cầu: máy GPU, đã `make install` (có llama.cpp + 3 model).
# Script lần lượt: switch model -> chờ /v1/models -> chạy eval-story.mjs -> lưu report.
#
#   make eval-models
#   .\scripts\eval-models.ps1 -Models bonsai,neuraldaredevil
param(
    [string[]]$Models = @('bonsai', 'neuraldaredevil', 'etherealrainbow'),
    [string]$BaseUrl = 'http://127.0.0.1:8080',
    [int]$Port = 8080,
    [int]$Ctx = 4096
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$summaries = @()

foreach ($m in $Models) {
    Write-Host ""
    Write-Host "########## $m ##########" -ForegroundColor Cyan
    try {
        & (Join-Path $PSScriptRoot 'switch-model.ps1') -ModelFile $m -Ctx $Ctx -Port $Port
        if ($LASTEXITCODE -ne 0) { throw "switch-model exit $LASTEXITCODE" }

        $env:LLM_BASE_URL = $BaseUrl
        node scripts/eval-story.mjs --base-url $BaseUrl --model $m
        if ($LASTEXITCODE -ne 0) { throw "eval-story exit $LASTEXITCODE" }

        $latest = Get-ChildItem (Join-Path $root 'evals/reports') -Filter "*-$m.json" |
            Sort-Object LastWriteTime -Descending | Select-Object -First 1
        if ($latest) {
            $data = Get-Content $latest.FullName -Raw | ConvertFrom-Json
            $summaries += [pscustomobject]@{
                Model   = $m
                Score   = $data.averageScore
                Words   = $data.summary.avgWords
                Leak    = $data.summary.totalEnglishLeakSentences
                Repeat  = $data.summary.avgRepetitionRatio
                Report  = $latest.Name
            }
        }
    }
    catch {
        Write-Host "[FAIL] $m : $($_.Exception.Message)" -ForegroundColor Red
        $summaries += [pscustomobject]@{ Model = $m; Score = 'FAIL'; Words = ''; Leak = ''; Repeat = ''; Report = $_.Exception.Message }
    }
}

Write-Host ""
Write-Host "=== TỔNG HỢP 3 MODEL ===" -ForegroundColor Cyan
$summaries | Format-Table -AutoSize
