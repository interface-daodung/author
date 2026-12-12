import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Job } from '../repositories/jobRepository.js';
import { JobQueue, type JobContext, type JobStore } from './jobQueue.js';

/** Store in-memory thay cho SQLite — test không cần DB/LLM thật. */
class MemoryJobStore implements JobStore {
  private rows = new Map<string, Job>();
  private seq = 0;

  async create(
    kind: string,
    storyId?: string,
    chapterId?: string,
    payload?: unknown
  ): Promise<Job> {
    const id = `job-${++this.seq}`;
    const now = new Date().toISOString();
    const job: Job = {
      id,
      kind,
      story_id: storyId ?? null,
      chapter_id: chapterId ?? null,
      status: 'queued',
      progress: 0,
      message: '',
      payload: JSON.stringify(payload ?? {}),
      error: null,
      created_at: now,
      updated_at: now,
    };
    this.rows.set(id, job);
    return job;
  }

  async get(id: string): Promise<Job | undefined> {
    return this.rows.get(id);
  }

  async update(
    id: string,
    patch: Partial<Omit<Job, 'created_at' | 'updated_at'>>
  ): Promise<void> {
    const current = this.rows.get(id);
    if (!current) return;
    this.rows.set(id, { ...current, ...patch, updated_at: new Date().toISOString() });
  }

  async listByStatus(status: Job['status'], limit = 100): Promise<Job[]> {
    return [...this.rows.values()].filter((j) => j.status === status).slice(0, limit);
  }
}

async function drain(rounds = 4): Promise<void> {
  for (let i = 0; i < rounds; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

test('JobQueue: chỉ chạy 1 job tại một thời điểm', async () => {
  const store = new MemoryJobStore();
  const queue = new JobQueue(store);

  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const started: string[] = [];

  const makeRun = (name: string) => async (ctx: JobContext) => {
    started.push(name);
    await gate;
    ctx.progress({ stage: 'done', message: name, progress: 1 });
  };

  const a = await queue.enqueue({ kind: 'test', run: makeRun('a') });
  const b = await queue.enqueue({ kind: 'test', run: makeRun('b') });

  await drain();
  assert.deepEqual(started, ['a']);

  release();
  await drain(8);

  assert.deepEqual(started, ['a', 'b']);
  assert.equal((await store.get(a.id))?.status, 'done');
  assert.equal((await store.get(b.id))?.status, 'done');
});

test('JobQueue: hủy job đang chờ, giữ history replay', async () => {
  const store = new MemoryJobStore();
  const queue = new JobQueue(store);

  const first = await queue.enqueue({
    kind: 'test',
    run: (ctx) =>
      new Promise<void>((_resolve, reject) => {
        ctx.signal.addEventListener(
          'abort',
          () => {
            const err = new Error('aborted');
            err.name = 'AbortError';
            reject(err);
          },
          { once: true }
        );
      }),
  });
  const second = await queue.enqueue({
    kind: 'test',
    run: async (ctx) => {
      ctx.progress({ stage: 'done', message: 'xong', progress: 1 });
    },
  });

  await drain();
  assert.equal(queue.cancel(second.id), true);
  await drain();

  assert.equal((await store.get(second.id))?.status, 'cancelled');
  const history = queue.subscribe(second.id, () => {})?.history ?? [];
  assert.equal(history.at(-1)?.stage, 'cancelled');

  // Dọn job đầu để không treo handle.
  assert.equal(queue.cancel(first.id), true);
  await drain();
});

test('JobQueue: hủy job đang chạy qua AbortSignal', async () => {
  const store = new MemoryJobStore();
  const queue = new JobQueue(store);

  let startedResolve!: () => void;
  const started = new Promise<void>((resolve) => {
    startedResolve = resolve;
  });

  const job = await queue.enqueue({
    kind: 'test',
    run: (ctx) =>
      new Promise<void>((_resolve, reject) => {
        startedResolve();
        ctx.signal.addEventListener(
          'abort',
          () => {
            const err = new Error('aborted');
            err.name = 'AbortError';
            reject(err);
          },
          { once: true }
        );
      }),
  });

  await started;
  assert.equal(queue.cancel(job.id), true);
  await drain();

  assert.equal((await store.get(job.id))?.status, 'cancelled');
  const history = queue.subscribe(job.id, () => {})?.history ?? [];
  assert.equal(history.at(-1)?.stage, 'cancelled');
});

test('JobQueue: lỗi runner → job error + event error', async () => {
  const store = new MemoryJobStore();
  const queue = new JobQueue(store);

  const job = await queue.enqueue({
    kind: 'test',
    run: async () => {
      throw new Error('boom');
    },
  });

  await drain();

  const row = await store.get(job.id);
  assert.equal(row?.status, 'error');
  assert.match(row?.error ?? '', /boom/);

  const history = queue.subscribe(job.id, () => {})?.history ?? [];
  assert.equal(history.at(-1)?.stage, 'error');
});

test('JobQueue: recoverInterrupted đánh dấu job dở dang', async () => {
  const store = new MemoryJobStore();
  const queue = new JobQueue(store);

  const running = await store.create('test');
  const queued = await store.create('test');
  await store.update(running.id, { status: 'running' });
  await store.update(queued.id, { status: 'queued' });

  const count = await queue.recoverInterrupted();
  assert.equal(count, 2);
  assert.equal((await store.get(running.id))?.status, 'error');
  assert.equal((await store.get(queued.id))?.status, 'error');
});
