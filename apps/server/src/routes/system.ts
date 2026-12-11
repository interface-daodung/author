import { Router, type Request, type Response } from 'express';
import type { SettingsRepository } from '../repositories/settingsRepository.js';
import { getLlmClient } from '../services/llmClient.js';

/**
 * System routes — cấu hình runtime (BNS-05).
 *
 * GET  /api/system/model — model active (ưu tiên settings.llm_model)
 * POST /api/system/model — đổi model ghi vào settings
 *
 * Lưu ý: endpoint này chỉ đổi **tên model** gửi kèm request. Việc reload
 * llama-server với model file khác (kill + restart + chờ health) là task V6.9.
 */
export function createSystemRouter(settings: SettingsRepository): Router {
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

  router.post('/model', async (req: Request, res: Response) => {
    const { model } = req.body ?? {};
    if (!model || typeof model !== 'string') {
      return res.status(400).json({ error: 'model required (string)' });
    }
    await settings.set('llm_model', model.trim());
    getLlmClient().setModel(model.trim());
    res.json({ ok: true, active: model.trim() });
  });

  return router;
}