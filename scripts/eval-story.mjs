#!/usr/bin/env node
/**
 * eval-story.mjs — chấm khả năng viết truyện tiếng Việt của model ĐANG chạy.
 *
 * KHÔNG chạy trên máy dev (không có model). Chạy trên máy GPU:
 *   1) make run-model MODEL=neuraldaredevil
 *   2) node scripts/eval-story.mjs --model neuraldaredevil
 *   hoặc: make eval-models   (tự switch cả 3 model rồi chấm)
 *
 * Script gọi thẳng llama-server (OpenAI-compatible), không qua backend, để đo
 * thuần chất lượng model. Kết quả ghi JSON vào evals/reports/ + in bảng tóm tắt.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const args = {
    baseUrl: process.env.LLM_BASE_URL ?? 'http://127.0.0.1:8080',
    prompts: join(ROOT, 'evals', 'prompts', 'story-vi.json'),
    model: process.env.LLM_MODEL ?? 'unknown',
    out: '',
    timeoutMs: 300_000,
    temperature: 0.7,
    maxTokens: 2048,
  };
  for (let i = 2; i < argv.length; i++) {
    const key = argv[i];
    const value = argv[i + 1];
    if (key === '--base-url' && value) args.baseUrl = value, i++;
    else if (key === '--prompts' && value) args.prompts = value, i++;
    else if (key === '--model' && value) args.model = value, i++;
    else if (key === '--out' && value) args.out = value, i++;
    else if (key === '--timeout-ms' && value) args.timeoutMs = Number(value), i++;
    else if (key === '--temperature' && value) args.temperature = Number(value), i++;
    else if (key === '--max-tokens' && value) args.maxTokens = Number(value), i++;
    else if (key === '--help' || key === '-h') {
      console.log('Usage: node scripts/eval-story.mjs [--base-url URL] [--model NAME] [--prompts FILE] [--out FILE]');
      process.exit(0);
    }
  }
  return args;
}

function countWords(text) {
  const t = text.trim();
  return t ? t.split(/\s+/).length : 0;
}

function countVietnameseChars(text) {
  return (text.match(/[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/gi) ?? []).length;
}

/**
 * Ước lượng "lẫn tiếng Anh": câu dài, nhiều chữ cái ASCII, gần như không có dấu
 * tiếng Việt. Tên riêng/JSON hợp lệ không bị tính nếu câu ngắn.
 */
function englishLeakSentences(text) {
  const sentences = text
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const leaks = [];
  for (const s of sentences) {
    const words = s.split(/\s+/).filter(Boolean);
    if (words.length < 6) continue;
    const letters = (s.match(/[A-Za-zÀ-ỹ]/g) ?? []).length;
    const vi = countVietnameseChars(s);
    const asciiWords = words.filter((w) => /^[A-Za-z][A-Za-z'-]*$/.test(w)).length;
    if (letters > 0 && vi === 0 && asciiWords / words.length > 0.7) leaks.push(s);
  }
  return leaks;
}

/** Tỉ lệ 8-gram trùng lặp — phát hiện lặp câu/đoạn. */
function repetitionRatio(text) {
  const tokens = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  if (tokens.length < 16) return 0;
  const seen = new Set();
  let dup = 0;
  const total = tokens.length - 7;
  for (let i = 0; i < total; i++) {
    const gram = tokens.slice(i, i + 8).join(' ');
    if (seen.has(gram)) dup++;
    else seen.add(gram);
  }
  return total > 0 ? dup / total : 0;
}

function validJson(text) {
  try {
    const cleaned = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
    JSON.parse(cleaned);
    return true;
  } catch {
    return false;
  }
}

async function callModel(args, item) {
  const started = Date.now();
  const res = await fetch(`${args.baseUrl.replace(/\/$/, '')}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: args.model,
      messages: [
        { role: 'system', content: item.system },
        { role: 'user', content: item.prompt },
      ],
      temperature: args.temperature,
      max_tokens: args.maxTokens,
      stream: false,
    }),
    signal: AbortSignal.timeout(args.timeoutMs),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status}: ${body.slice(0, 300)}`);
  }
  const data = await res.json();
  const msg = data?.choices?.[0]?.message ?? {};
  const content = (msg.content || msg.reasoning_content || '').trim();
  const elapsedMs = Date.now() - started;
  const usage = data?.usage ?? {};
  return { content, elapsedMs, usage };
}

function scorePrompt(item, result) {
  const text = result.content;
  const words = countWords(text);
  const leaks = englishLeakSentences(text);
  const rep = repetitionRatio(text);
  const viChars = countVietnameseChars(text);
  const wantJson = item.id === 'S10';
  const jsonOk = wantJson ? validJson(text) : true;

  const checks = {
    nonEmpty: words >= 80,
    vietnamese: viChars > 20 || wantJson,
    noEnglishLeak: leaks.length === 0,
    notRepetitive: rep < 0.08,
    validJson: jsonOk,
  };
  const passed = Object.values(checks).filter(Boolean).length;
  return {
    words,
    viChars,
    englishLeakSentences: leaks.length,
    repetitionRatio: Number(rep.toFixed(4)),
    validJson: jsonOk,
    checks,
    passed,
    total: Object.keys(checks).length,
    score: Math.round((passed / Object.keys(checks).length) * 100),
  };
}

async function main() {
  const args = parseArgs(process.argv);
  const suite = JSON.parse(await readFile(args.prompts, 'utf8'));
  const prompts = suite.prompts ?? [];
  if (prompts.length === 0) throw new Error(`Không có prompt trong ${args.prompts}`);

  // Kiểm tra server sống trước khi chấm.
  try {
    const health = await fetch(`${args.baseUrl.replace(/\/$/, '')}/health`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!health.ok) throw new Error(`HTTP ${health.status}`);
  } catch (err) {
    throw new Error(
      `Không kết nối được llama-server tại ${args.baseUrl}. Chạy "make run-model" trước. (${err.message})`
    );
  }

  const results = [];
  for (const item of prompts) {
    process.stdout.write(`▶ ${item.id} ${item.title} ... `);
    try {
      const raw = await callModel(args, item);
      const scored = scorePrompt(item, raw);
      results.push({
        id: item.id,
        title: item.title,
        model: args.model,
        content: raw.content,
        elapsedMs: raw.elapsedMs,
        usage: raw.usage,
        ...scored,
      });
      console.log(`${scored.score}/100 (${scored.words} từ, leak=${scored.englishLeakSentences})`);
    } catch (err) {
      results.push({ id: item.id, title: item.title, model: args.model, error: err.message });
      console.log(`LỖI: ${err.message}`);
    }
  }

  const ok = results.filter((r) => !r.error);
  const avg = ok.length ? Math.round(ok.reduce((s, r) => s + r.score, 0) / ok.length) : 0;
  const report = {
    model: args.model,
    baseUrl: args.baseUrl,
    createdAt: new Date().toISOString(),
    averageScore: avg,
    prompts: results,
    summary: {
      prompts: results.length,
      failed: results.length - ok.length,
      avgWords: ok.length ? Math.round(ok.reduce((s, r) => s + r.words, 0) / ok.length) : 0,
      totalEnglishLeakSentences: ok.reduce((s, r) => s + r.englishLeakSentences, 0),
      avgRepetitionRatio: ok.length
        ? Number((ok.reduce((s, r) => s + r.repetitionRatio, 0) / ok.length).toFixed(4))
        : 0,
    },
  };

  const safeModel = args.model.replace(/[^\w.-]+/g, '_');
  const out =
    args.out ||
    join(ROOT, 'evals', 'reports', `${new Date().toISOString().slice(0, 10)}-${safeModel}.json`);
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, JSON.stringify(report, null, 2), 'utf8');

  console.log('');
  console.log('=== KẾT QUẢ ===');
  console.log(`model          : ${args.model}`);
  console.log(`điểm trung bình: ${avg}/100`);
  console.log(`số prompt      : ${results.length} (lỗi: ${report.summary.failed})`);
  console.log(`từ trung bình  : ${report.summary.avgWords}`);
  console.log(`câu lẫn tiếng Anh: ${report.summary.totalEnglishLeakSentences}`);
  console.log(`tỉ lệ lặp      : ${report.summary.avgRepetitionRatio}`);
  console.log(`báo cáo        : ${out}`);
}

main().catch((err) => {
  console.error(`[eval-story] ${err.message}`);
  process.exit(1);
});
