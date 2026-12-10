# Makefile - author project (monorepo)
.PHONY: install check run-server run-bonsai run-tts dev dev-server dev-web build clean-tmp help

help:
	@echo make install     - check + download missing deps (no duplicates)
	@echo make check       - run make install to verify
	@echo make run-server  - run llama-server (Aion-RP) with 8GB VRAM profile
	@echo make run-bonsai  - run llama-server (Bonsai 2.5 27B) with 8GB profile
	@echo make run-tts     - run VieNeu-TTS service (int8 CPU, :8001)
	@echo make dev         - run backend + frontend (concurrently)
	@echo make dev-server  - run backend API only (:3000)
	@echo make dev-web     - run frontend only (:5173)
	@echo make build       - build all workspaces
	@echo make clean-tmp   - remove .tmp (disposable)

install:
	@powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install.ps1

check: install
	@echo OK: dependencies complete.

run-server:
	@powershell -NoProfile -ExecutionPolicy Bypass -File scripts/run-llama-server-8gb.ps1

run-bonsai:
	@powershell -NoProfile -ExecutionPolicy Bypass -File scripts/run-bonsai-8gb.ps1

run-tts:
	@powershell -NoProfile -ExecutionPolicy Bypass -File scripts/run-tts-server.ps1

dev:
	@npm run dev

dev-server:
	@npm run dev -w apps/server

dev-web:
	@npm run dev -w apps/web

build:
	@npm run build

clean-tmp:
	@powershell -NoProfile -ExecutionPolicy Bypass -Command "Remove-Item -Recurse -Force '.tmp' -ErrorAction SilentlyContinue; Write-Host 'Da xoa .tmp'"
