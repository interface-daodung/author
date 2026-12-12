import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findModel, listModels, PROJECT_ROOT } from './modelRegistry.js';

// Test này đọc require.txt thật (không cần model/GPU/DB) để chắc registry
// nhận đúng 3 model ứng viên và resolve repo root đúng từ src/services.

test('modelRegistry: liệt kê đủ 3 model ứng viên từ require.txt', () => {
  const ids = listModels().map((m) => m.id);
  assert.ok(ids.includes('Ternary-Bonsai-2.5-27B-Q2_0.gguf'), `thiếu Bonsai: ${ids}`);
  assert.ok(ids.includes('NeuralDaredevil-8B-abliterated-Q4_K_M.gguf'), `thiếu NeuralDaredevil: ${ids}`);
  assert.ok(ids.includes('EtherealRainbow-v0.3-rc11-8B-Q4_K.gguf'), `thiếu EtherealRainbow: ${ids}`);
});

test('modelRegistry: mọi đường dẫn model nằm trong dự án (Luật 1)', () => {
  for (const m of listModels()) {
    assert.ok(
      m.path.toLowerCase().startsWith(PROJECT_ROOT.toLowerCase()),
      `${m.relPath} → ${m.path} nằm ngoài ${PROJECT_ROOT}`
    );
  }
});

test('modelRegistry: findModel theo tên file và tên logic', () => {
  const byFile = findModel('Ternary-Bonsai-2.5-27B-Q2_0.gguf');
  assert.equal(byFile?.name, 'bonsai-2.5-27b-q2_0');

  const byName = findModel('neuraldaredevil-8b-q4_k_m');
  assert.equal(byName?.id, 'NeuralDaredevil-8B-abliterated-Q4_K_M.gguf');

  assert.equal(findModel('không-tồn-tại.gguf'), undefined);
});
