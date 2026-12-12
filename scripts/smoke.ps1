# smoke.ps1 — smoke test END-TO-END thật (cần backend + llama-server đang chạy).
# KHÔNG chạy trên máy dev không có model; dùng trên máy GPU.
#
#   make run-bonsai        # terminal 1
#   make dev-server        # terminal 2
#   make smoke             # terminal 3
param(
    [string]$BaseUrl = "http://127.0.0.1:3000",
    [int]$Scenes = 2,
    [switch]$KeepStory
)

$ErrorActionPreference = 'Stop'

Write-Host "=== SMOKE: $BaseUrl ===" -ForegroundColor Cyan

$health = Invoke-RestMethod "$BaseUrl/api/health" -TimeoutSec 10
if (-not $health.llm.ok) {
    throw "LLM offline: $($health.llm.message). Chạy 'make run-bonsai' trước."
}
# PowerShell 5.1 không có toán tử ?? — fallback thủ công.
$modelLabel = $health.llm.model
if (-not $modelLabel) { $modelLabel = $health.llm.activeModel }
Write-Host "[ok] health: db=$($health.db) llm=$modelLabel" -ForegroundColor Green

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$story = Invoke-RestMethod -Method Post -Uri "$BaseUrl/api/stories" `
    -ContentType 'application/json' `
    -Body (@{
        title    = "Smoke test $stamp"
        synopsis = "Một người lạ trở về làng sau nhiều năm biệt tích."
        genre    = "drama"
    } | ConvertTo-Json)
Write-Host "[ok] tạo story $($story.id)" -ForegroundColor Green

try {
    $body = @{ sceneCount = $Scenes } | ConvertTo-Json
    $res = Invoke-WebRequest -Method Post `
        -Uri "$BaseUrl/api/stories/$($story.id)/chapters/generate" `
        -ContentType 'application/json' -Body $body -TimeoutSec 900

    $events = @($res.Content -split "`n" | Where-Object { $_ -like 'data:*' })
    $last = $events | Select-Object -Last 1
    if ($last -notmatch '"stage":"done"') {
        $tail = ($events | Select-Object -Last 3) -join "`n"
        throw "Không thấy event done. Tail:`n$tail"
    }
    Write-Host "[ok] generate SSE kết thúc bằng done" -ForegroundColor Green

    $chapters = @(Invoke-RestMethod "$BaseUrl/api/stories/$($story.id)/chapters")
    if ($chapters.Count -eq 0) { throw "Không có chapter nào được lưu." }

    $chapter = $chapters[-1]
    if ([int]$chapter.word_count -le 0 -or [string]::IsNullOrWhiteSpace($chapter.content)) {
        throw "Chapter không có nội dung (word_count=$($chapter.word_count))."
    }
    Write-Host "[ok] chapter: '$($chapter.title)' — $($chapter.word_count) từ" -ForegroundColor Green

    Write-Host ""
    Write-Host "SMOKE OK" -ForegroundColor Green
}
finally {
    if (-not $KeepStory) {
        Invoke-RestMethod -Method Delete -Uri "$BaseUrl/api/stories/$($story.id)" | Out-Null
        Write-Host "[cleanup] đã xóa story test" -ForegroundColor DarkGray
    }
}
