#Requires -Version 5.1
# install.ps1 — hiện thực "make install" theo đặc tả trong README.md (Luật 4).
# - Đọc require.txt
# - Kiểm tra từng mục đã có chưa (file: so sha256; archive: marker; git: thư mục)
# - CHỈ tải/cài mục còn thiếu -> KHÔNG tải trùng
# - Xác minh sha256 (bỏ qua nếu 'TBD')
# - In báo cáo tổng kết

$ErrorActionPreference = 'Stop'
# UTF-8 để tránh lỗi charmap với đường dẫn Unicode (D:\dự án\...) và output tiếng Việt
$env:PYTHONUTF8 = '1'
$env:PYTHONIOENCODING = 'utf-8'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

function Get-Sha256([string]$path) {
    if (!(Test-Path -LiteralPath $path)) { return $null }
    return (Get-FileHash -Algorithm SHA256 -LiteralPath $path).Hash.ToLower()
}

function Invoke-Download([string]$url, [string]$out) {
    New-Item -ItemType Directory -Force -Path (Split-Path -LiteralPath $out -Parent) | Out-Null
    Write-Host "  -> GET $url"
    curl.exe -L -C - --retry 8 --retry-delay 5 --retry-all-errors -o "$out" "$url"
    if ($LASTEXITCODE -ne 0) { throw "Tai that bai (curl=$LASTEXITCODE): $url" }
}

$requirePath = Join-Path $root 'require.txt'
if (!(Test-Path -LiteralPath $requirePath)) { throw "Khong tim thay require.txt" }

$tmp          = Join-Path $root '.tmp'
$installedDir = Join-Path $tmp '.installed'
New-Item -ItemType Directory -Force -Path $tmp, $installedDir | Out-Null

$summary = New-Object System.Collections.Generic.List[string]

foreach ($raw in Get-Content -LiteralPath $requirePath) {
    $line = $raw.Trim()
    if ($line -eq '' -or $line.StartsWith('#')) { continue }
    $p = $line.Split('|') | ForEach-Object { $_.Trim() }
    if ($p.Count -lt 6) { Write-Warning "Bo qua dong sai dinh dang: $line"; continue }

    $name,$type,$ver,$url,$sha,$destRel = $p[0..5]
    if ($sha) { $sha = $sha.ToLower() } else { $sha = '-' }
    $dest = Join-Path $root $destRel

    switch ($type) {

        'file' {
            if (Test-Path -LiteralPath $dest -PathType Leaf) {
                $actual = Get-Sha256 $dest
                if ($sha -eq 'TBD' -or $sha -eq '-') { $summary.Add("[skip] $name (da co, khong verify)"); continue }
                if ($actual -eq $sha) { $summary.Add("[ok]   $name"); continue }
                Write-Host "[fix]  $name sai checksum -> tai lai"
            }
            $part = "$dest.part"
            Invoke-Download $url $part
            if ($sha -ne 'TBD' -and $sha -ne '-') {
                if ((Get-Sha256 $part) -ne $sha) { Remove-Item -Force -LiteralPath $part; throw "Checksum sai: $name" }
            }
            New-Item -ItemType Directory -Force -Path (Split-Path -LiteralPath $dest -Parent) | Out-Null
            Move-Item -Force -LiteralPath $part -Destination $dest
            $summary.Add("[new]  $name")
        }

        'archive' {
            $marker = Join-Path $installedDir "$name.sha256"
            $markerOk = (Test-Path -LiteralPath $marker) -and (Test-Path -LiteralPath $dest)
            if ($markerOk) {
                $prev = (Get-Content -LiteralPath $marker -Raw).Trim()
                if ($sha -eq 'TBD' -or $prev -eq $sha) { $summary.Add("[ok]   $name"); continue }
            }
            $zip = Join-Path $tmp "$name.zip"
            if (!(Test-Path -LiteralPath $zip)) { Invoke-Download $url $zip }
            $zsha = Get-Sha256 $zip
            if ($sha -ne 'TBD' -and $zsha -ne $sha) { Remove-Item -Force -LiteralPath $zip; throw "Checksum sai: $name" }
            $ex = Join-Path $tmp "_ex\$name"
            Remove-Item -Recurse -Force -LiteralPath $ex -ErrorAction SilentlyContinue
            Expand-Archive -Force -LiteralPath $zip -DestinationPath $ex
            New-Item -ItemType Directory -Force -Path $dest | Out-Null
            $kids = @(Get-ChildItem -LiteralPath $ex -Force)
            if ($kids.Count -eq 1 -and $kids[0].PSIsContainer) {
                Copy-Item -Path (Join-Path $kids[0].FullName '*') -Destination $dest -Recurse -Force
            } else {
                Copy-Item -Path (Join-Path $ex '*') -Destination $dest -Recurse -Force
            }
            Remove-Item -Recurse -Force -LiteralPath $ex -ErrorAction SilentlyContinue
            Set-Content -LiteralPath $marker -Value $zsha
            $summary.Add("[new]  $name")
        }

        'git' {
            if ((Test-Path -LiteralPath $dest) -and (Get-ChildItem -LiteralPath $dest -Force | Select-Object -First 1)) {
                $summary.Add("[ok]   $name"); continue
            }
            git clone --depth 1 $url $dest
            if ($LASTEXITCODE -ne 0) { throw "git clone that bai: $name" }
            $summary.Add("[new]  $name")
        }

        default { Write-Warning "type khong ho tro '$type' ($name)" }
    }
}

Write-Host ""
Write-Host "=== KET QUA make install ===" -ForegroundColor Cyan
$summary | ForEach-Object { Write-Host $_ }
$newCount = ($summary | Where-Object { $_ -like '[[]new*' }).Count
$okCount  = ($summary | Where-Object { $_ -like '[[]ok*' -or $_ -like '[[]skip*' }).Count
Write-Host ""
Write-Host "Tong: $($summary.Count) muc | moi tai/cai: $newCount | da co: $okCount" -ForegroundColor Green
