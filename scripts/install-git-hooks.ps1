# install-git-hooks.ps1 — trỏ git hooks của repo sang .githooks/
# Chạy: make hooks   (hoặc powershell -File scripts/install-git-hooks.ps1)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (!(Test-Path '.git')) { throw "Không phải git repo: $root" }

git config core.hooksPath .githooks
if ($LASTEXITCODE -ne 0) { throw 'Không set được core.hooksPath' }

# Trên Windows, git chạy hook qua sh; đảm bảo file tồn tại.
foreach ($hook in @('.githooks/commit-msg', '.githooks/pre-commit')) {
    if (!(Test-Path $hook)) { throw "Thiếu hook: $hook" }
}

Write-Host "✔ Đã cài git hooks (core.hooksPath = .githooks)" -ForegroundColor Green
Write-Host "  commit-msg : kiểm tra Conventional Commits"
Write-Host "  pre-commit : typecheck + unit test (mock LLM)"
