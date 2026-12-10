# Makefile - author project
.PHONY: install check run-server clean-tmp help

help:
	@echo make install    - check + download missing deps (no duplicates)
	@echo make check      - run make install to verify
	@echo make run-server - run llama-server with 8GB VRAM profile
	@echo make clean-tmp  - remove .tmp (disposable)

install:
	@powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install.ps1

check: install
	@echo OK: dependencies complete.

run-server:
	@powershell -NoProfile -ExecutionPolicy Bypass -File scripts/run-llama-server-8gb.ps1

clean-tmp:
	@powershell -NoProfile -ExecutionPolicy Bypass -Command "Remove-Item -Recurse -Force '.tmp' -ErrorAction SilentlyContinue; Write-Host 'Da xoa .tmp'"
