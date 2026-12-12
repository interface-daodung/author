# Makefile - author project (monorepo)
.PHONY: install check hooks test verify run-server run-bonsai run-model switch-model eval-models run-tts dev dev-server dev-web build smoke clean-tmp help

help:
	@echo make install      - check + download missing deps (no duplicates)
	@echo make check        - run make install to verify
	@echo make hooks        - install git hooks (commit-msg + pre-commit)
	@echo make test         - unit tests (mock LLM, no GPU needed)
	@echo make verify       - typecheck + test + build (pre-commit gate)
	@echo make run-server   - run llama-server (Aion-RP) with 8GB VRAM profile
	@echo make run-bonsai   - run llama-server (Bonsai 2.5 27B) with 8GB profile
	@echo make run-model    - run llama-server with any model (MODEL=... CTX=...)
	@echo make switch-model - switch running llama-server to another model (MODEL=...)
	@echo make eval-models  - evaluate 3 models on Vietnamese story prompts (GPU)
	@echo make run-tts      - run VieNeu-TTS service (int8 CPU, :8001)
	@echo make dev          - run backend + frontend (concurrently)
	@echo make dev-server   - run backend API only (:3000)
	@echo make dev-web      - run frontend only (:5173)
	@echo make build        - build all workspaces
	@echo make smoke        - end-to-end smoke test (GPU + model running)
	@echo make clean-tmp    - remove .tmp (disposable)

install:
	@powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install.ps1

check: install
	@echo OK: dependencies complete.

hooks:
	@powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install-git-hooks.ps1

test:
	@npm test

verify:
	@powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify.ps1

run-server:
	@powershell -NoProfile -ExecutionPolicy Bypass -File scripts/run-llama-server-8gb.ps1

run-bonsai:
	@powershell -NoProfile -ExecutionPolicy Bypass -File scripts/run-bonsai-8gb.ps1

# make run-model MODEL=neuraldaredevil CTX=4096
MODEL ?= Ternary-Bonsai-2.5-27B-Q2_0.gguf
CTX ?= 4096
run-model:
	@powershell -NoProfile -ExecutionPolicy Bypass -File scripts/run-model-8gb.ps1 -ModelFile "$(MODEL)" -Ctx $(CTX)

switch-model:
	@powershell -NoProfile -ExecutionPolicy Bypass -File scripts/switch-model.ps1 -ModelFile "$(MODEL)" -Ctx $(CTX)

eval-models:
	@powershell -NoProfile -ExecutionPolicy Bypass -File scripts/eval-models.ps1

smoke:
	@powershell -NoProfile -ExecutionPolicy Bypass -File scripts/smoke.ps1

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
