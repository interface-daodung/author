/**
 * modelReloader — kill llama-server hiện tại và nạp model khác (V6.9).
 *
 * Cách làm: gọi `scripts/switch-model.ps1` (sidecar) để stop process đang giữ
 * port 8080 + start llama-server với model mới, rồi poll `/health` + `/v1/models`
 * tới khi model mới thực sự phục vụ.
 *
 * Chỉ hỗ trợ Windows vì runtime hiện tại là prebuilt Windows/CUDA. Khi chuyển
 * sang embedded (Phase 5) thì thay module này, không đổi route.
 */
import { spawn } from 'child_process';
import { join } from 'path';
import { config } from '../config.js';
import { PROJECT_ROOT } from './modelRegistry.js';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runtimeModel(): Promise<string | null> {
  try {
    const res = await fetch(`${config.llm.baseUrl}/v1/models`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const data: any = await res.json();
    const id = data?.data?.[0]?.id;
    return typeof id === 'string' ? id : null;
  } catch {
    return null;
  }
}

async function healthy(): Promise<boolean> {
  try {
    const res = await fetch(`${config.llm.baseUrl}/health`, {
      signal: AbortSignal.timeout(3000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Reload llama-server sang `modelFile` và chờ tới khi sẵn sàng.
 * `queue.pause()` phải được gọi trước hàm này (route đảm nhận).
 */
export async function reloadModel(modelFile: string): Promise<{ activeModel: string }> {
  if (process.platform !== 'win32') {
    throw new Error('reload-model hiện chỉ hỗ trợ Windows (llama.cpp prebuilt Windows).');
  }

  const script = join(PROJECT_ROOT, 'scripts', 'switch-model.ps1');
  await new Promise<void>((resolve, reject) => {
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, '-ModelFile', modelFile],
      {
        cwd: PROJECT_ROOT,
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      }
    );
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });

  const deadline = Date.now() + config.llm.reloadTimeoutMs;
  while (Date.now() < deadline) {
    await sleep(2000);
    if (!(await healthy())) continue;
    const running = await runtimeModel();
    if (running && running.includes(modelFile)) {
      return { activeModel: running };
    }
  }

  throw new Error(
    `Reload model timeout sau ${Math.round(config.llm.reloadTimeoutMs / 1000)}s: ${modelFile}`
  );
}
