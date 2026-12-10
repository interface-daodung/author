@echo off
setlocal EnableExtensions

:: ============================================================================
:: Cau hinh 252K Context (258048 tokens) cho 1 nguoi dung
:: Chay truc tiep tu vi tri hien tai tren o C:\
:: ============================================================================

set "MODEL_PATH=C:\Users\DAO DUNG\Documents\Qwen4-35B-A3B\Qwen4-35B-A3B-GGUF\UD-IQ3_XXS\Qwen4-35B-A3B-UD-IQ3_XXS-00001-of-00002.gguf"

set "HOST=0.0.0.0"
set "PORT=8080"
set "PARALLEL=1"
set "THREADS=6"
set "CTX_SIZE=258048"

:: Day 100% lop MoE (blk.0 den blk.40) sang CPU/mmap de danh VRAM cho 252K KV Cache
set "CPU_MOE_EXPR=blk\.([0-9]|[1-3][0-9]|40)\.ffn_.*_exps\.=CPU"

echo Dang khoi dong Qwen4-35B-A3B voi %CTX_SIZE% tokens context...
echo Che do: 1 User - 100%% MoE tren mmap - KV Cache Q8_0 tren GPU
echo.

llama-server.exe ^
  -m "%MODEL_PATH%" ^
  -ngl 99 ^
  --fit off ^
  -fa on ^
  --jinja ^
  -ot "%CPU_MOE_EXPR%" ^
  --lazy-mode auto ^
  -c %CTX_SIZE% ^
  -ctk q8_0 ^
  -ctv q8_0 ^
  -np %PARALLEL% ^
  -t %THREADS% ^
  --host %HOST% ^
  --port %PORT%

echo.
echo Server da dung (ma thoat: %ERRORLEVEL%).
pause