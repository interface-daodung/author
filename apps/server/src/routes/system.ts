import { Router, type Request, type Response } from 'express';
import type { SettingsRepository } from '../repositories/settingsRepository.js';
import type { JobQueue } from '../services/jobQueue.js';
import { getLlmClient } from '../services/llmClient.js';
import { findModel, listModels } from '../services/modelRegistry.js';
import { reloadModel } from '../services/modelReloader.js';

/**
 * System routes — cấu hình runtime (BNS-05 + V6.9).
 *
 * GET  /api/system/model        — model active/configured/runtime
 * GET  /api/system/models       — danh sách model trong require.txt + file có sẵn
 * POST /api/system/model        — đổi model id gửi kèm request (chưa reload file)
 * POST /api/system/reload-model — kill + start llama-server với model khác (Windows)
 */
export function createSystemRouter(settings: SettingsRepository, queue: JobQueue): Router {
  const router = Router();

  router.get('/model', async (_req: Request, res: Response) => {
    const stored = await settings.get('llm_model');
    const llm = getLlmClient();
    res.json({
      active: stored ?? llm.modelId,
      configured: llm.modelId,
      runtime: await llm.activeModel(),
    });
  });

  router.get('/models', async (_req: Request, res: Response) => {
    const llm = getLlmClient();
    const active = (await settings.get('llm_model')) ?? llm.modelId;
    res.json({
      active,
      configured: llm.modelId,
      runtime: await llm.activeModel(),
      models: listModels().map((m) => ({
        ...m,
        active: m.id === active || m.name === active,
      })),
    });
  });

  router.post('/model', async (req: Request, res: Response) => {
    const { model } = req.body ?? {};
    if (!model || typeof model !== 'string') {
      return res.status(400).json({ error: 'model required (string)' });
    }
    const trimmed = model.trim();
    await settings.set('llm_model', trimmed);
    getLlmClient().setModel(trimmed);
    res.json({ ok: true, active: trimmed });
  });

  /**
   * Reload thật sự: dừng process llama-server hiện tại và nạp file model mới.
   * Queue được pause trong lúc reload để không có request nào chạy vào server
   * đang khởi động.
   */
  router.post('/reload-model', async (req: Request, res: Response) => {
    const { model } = req.body ?? {};
    if (!model || typeof model !== 'string') {
      return res.status(400).json({ error: 'model required (string)' });
    }

    const entry = findModel(model);
    if (!entry) {
      return res.status(400).json({ error: `Model không có trong require.txt: ${model}` });
    }
    if (!entry.exists) {
      return res.status(409).json({
        error: `Chưa tải model: ${entry.relPath}. Chạy "make install" trước.`,
      });
    }
    if (queue.isBusy()) {
      return res.status(409).json({
        error: 'Đang có job generate chạy — hủy hoặc chờ xong rồi mới reload model.',
      });
    }

    queue.pause();
    try {
      const result = await reloadModel(entry.id);
      await settings.set('llm_model', entry.id);
      getLlmClient().setModel(entry.id);
      res.json({
        ok: true,
        active: entry.id,
        runtime: result.activeModel,
        message: `Đã nạp ${entry.id}. Queue tiếp tục chạy.`,
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message ?? String(err) });
    } finally {
      queue.resume();
    }
  });

  return router;
}
