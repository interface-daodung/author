/**
 * modelRegistry — đọc `require.txt` để biết những model LLM local nào đã khai báo
 * và file nào thực sự có trên đĩa.
 *
 * Mục đích: cho phép test cả 3 model ứng viên (Bonsai / NeuralDaredevil /
 * EtherealRainbow) mà không hard-code đường dẫn trong nhiều nơi.
 */
import { existsSync, readFileSync } from 'fs';
import { basename, dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Repo root — đúng cho cả `src/services` (tsx) và `dist/services` (build):
 * services → src|dist → apps/server → apps → root.
 */
export const PROJECT_ROOT = resolve(__dirname, '../../../..');

export interface ModelEntry {
  /** Tên file, cũng là model id gửi cho llama-server. */
  id: string;
  /** Tên logic trong require.txt. */
  name: string;
  /** Đường dẫn tuyệt đối trên máy. */
  path: string;
  /** Đường dẫn tương đối trong repo (dùng cho log/UI). */
  relPath: string;
  exists: boolean;
}

/** Liệt kê các model GGUF khai báo trong require.txt. */
export function listModels(requirePath = join(PROJECT_ROOT, 'require.txt')): ModelEntry[] {
  if (!existsSync(requirePath)) return [];

  const models: ModelEntry[] = [];
  const lines = readFileSync(requirePath, 'utf8').split(/\r?\n/);

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;

    const parts = line.split('|').map((part) => part.trim());
    if (parts.length < 6 || parts[1] !== 'file') continue;

    const name = parts[0]!;
    const dest = parts[5]!;
    if (!dest.toLowerCase().endsWith('.gguf')) continue;

    const abs = resolve(PROJECT_ROOT, dest);
    models.push({
      id: basename(dest),
      name,
      path: abs,
      relPath: dest,
      exists: existsSync(abs),
    });
  }

  return models;
}

/** Tìm model theo tên file hoặc tên logic trong require.txt. */
export function findModel(idOrName: string): ModelEntry | undefined {
  const wanted = idOrName.trim();
  const wantedBase = basename(wanted);
  return listModels().find(
    (m) => m.id === wantedBase || m.name === wanted || m.relPath === wanted
  );
}
