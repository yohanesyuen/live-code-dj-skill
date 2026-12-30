#!/usr/bin/env node
/**
 * Deterministic Patch-Queue Scheduler for Live-Coding DJ Sets
 * Zero external dependencies (Node.js 18+).
 *
 * Commands:
 *   daemon  --queue <file> --apply-cmd "<cmd>" [--poll-ms 250]
 *   enqueue --queue <file> --file <patch> (--bars <n> --bpm <n> | --delay-ms <ms>) [--label "<text>"]
 *   pivot   --queue <file> --file <patch> [--label "<text>"]
 *   flush   --queue <file>
 *   status  --queue <file>
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';

function parseArgs(argv) {
  const [cmd, ...rest] = argv;
  const opts = {};
  for (let i = 0; i < rest.length; i++) {
    const token = rest[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = rest[i + 1];
      if (!next || next.startsWith('--')) {
        opts[key] = true;
      } else {
        opts[key] = next;
        i++;
      }
    }
  }
  return { cmd, opts };
}

function defaultState() {
  return { current: null, pending: [], history: [] };
}

function readQueue(queuePath) {
  if (!fs.existsSync(queuePath)) return defaultState();
  try {
    return JSON.parse(fs.readFileSync(queuePath, 'utf8'));
  } catch {
    return defaultState();
  }
}

function writeQueue(queuePath, state) {
  fs.mkdirSync(path.dirname(path.resolve(queuePath)), { recursive: true });
  const tmp = `${queuePath}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, queuePath);
}

function computeDelayMs(opts) {
  if (opts['delay-ms'] !== undefined) {
    return Math.max(0, Number(opts['delay-ms']));
  }
  if (opts.bars !== undefined && opts.bpm !== undefined) {
    const bars = Number(opts.bars);
    const bpm = Number(opts.bpm);
    if (!Number.isFinite(bars) || !Number.isFinite(bpm) || bpm <= 0) {
      throw new Error('Invalid --bars or --bpm value');
    }
    return Math.round(bars * 4 * (60000 / bpm));
  }
  return 0;
}

function runApplyCommand(applyCmd, patchFile) {
  return new Promise((resolve) => {
    const fullCmd = `${applyCmd} ${JSON.stringify(path.resolve(patchFile))}`;
    execFile(
      process.platform === 'win32' ? 'cmd.exe' : 'sh',
      process.platform === 'win32' ? ['/c', fullCmd] : ['-c', fullCmd],
      { timeout: 30000 },
      (error, stdout, stderr) => {
        resolve({
          ok: !error,
          code: error ? error.code ?? 1 : 0,
          stdout: (stdout || '').trim(),
          stderr: (stderr || '').trim(),
        });
      }
    );
  });
}

async function runDaemon(queuePath, applyCmd, pollMs) {
  if (!applyCmd) throw new Error('daemon requires --apply-cmd');
  if (!fs.existsSync(queuePath)) writeQueue(queuePath, defaultState());

  console.log(`[dj-scheduler] Watching ${queuePath} (poll ${pollMs}ms)`);
  let busy = false;

  const tick = async () => {
    if (busy) return;
    const state = readQueue(queuePath);
    if (!state.pending.length) return;

    const now = Date.now();
    state.pending.sort((a, b) => a.applyAt - b.applyAt);
    const next = state.pending[0];
    if (next.applyAt > now) return;

    busy = true;
    try {
      state.pending.shift();
      writeQueue(queuePath, state);

      console.log(`[dj-scheduler] Applying "${next.label}" (${next.file})`);
      const result = await runApplyCommand(applyCmd, next.file);

      const latest = readQueue(queuePath);
      const record = {
        ...next,
        appliedAt: Date.now(),
        ok: result.ok,
        code: result.code,
        ...(result.stderr ? { stderr: result.stderr.slice(0, 300) } : {}),
      };
      latest.current = record;
      latest.history.push(record);
      if (latest.history.length > 100) latest.history = latest.history.slice(-100);
      writeQueue(queuePath, latest);

      if (!result.ok) {
        console.error(`[dj-scheduler] Apply failed (code ${result.code}): ${result.stderr}`);
      }
    } finally {
      busy = false;
    }
  };

  setInterval(tick, pollMs);
  await tick();
}

function main() {
  const { cmd, opts } = parseArgs(process.argv.slice(2));
  const queuePath = opts.queue;
  if (!cmd || !queuePath) {
    console.error('Usage: patch_scheduler.mjs <daemon|enqueue|pivot|flush|status> --queue <file> [options]');
    process.exit(1);
  }

  if (cmd === 'daemon') {
    const pollMs = Number(opts['poll-ms'] || 250);
    runDaemon(queuePath, opts['apply-cmd'], pollMs);
    return;
  }

  if (cmd === 'enqueue') {
    if (!opts.file) throw new Error('enqueue requires --file <patch>');
    const state = readQueue(queuePath);
    const delayMs = computeDelayMs(opts);
    const anchor = state.pending.length
      ? Math.max(Date.now(), state.pending[state.pending.length - 1].applyAt)
      : Date.now();
    const item = {
      id: `patch_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      label: opts.label || path.basename(opts.file),
      file: path.resolve(opts.file),
      applyAt: anchor + delayMs,
      delayMs,
    };
    state.pending.push(item);
    writeQueue(queuePath, state);
    console.log(JSON.stringify({ enqueued: item, pendingCount: state.pending.length }, null, 2));
    return;
  }

  if (cmd === 'pivot') {
    if (!opts.file) throw new Error('pivot requires --file <patch>');
    const state = readQueue(queuePath);
    const dropped = state.pending.length;
    if (dropped > 0) {
      state.history.push({
        event: 'pivot_flush',
        droppedCount: dropped,
        at: Date.now(),
      });
    }
    const item = {
      id: `pivot_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      label: opts.label || `Pivot: ${path.basename(opts.file)}`,
      file: path.resolve(opts.file),
      applyAt: Date.now(),
      delayMs: 0,
    };
    state.pending = [item];
    writeQueue(queuePath, state);
    console.log(JSON.stringify({ pivoted: item, droppedCount: dropped }, null, 2));
    return;
  }

  if (cmd === 'flush') {
    const state = readQueue(queuePath);
    const dropped = state.pending.length;
    state.pending = [];
    state.history.push({ event: 'flush', droppedCount: dropped, at: Date.now() });
    writeQueue(queuePath, state);
    console.log(JSON.stringify({ flushed: true, droppedCount: dropped }, null, 2));
    return;
  }

  if (cmd === 'status') {
    const state = readQueue(queuePath);
    const now = Date.now();
    const pending = state.pending.map((p) => ({
      label: p.label,
      file: path.basename(p.file),
      inSeconds: Math.max(0, Math.round((p.applyAt - now) / 1000)),
    }));
    console.log(JSON.stringify({
      current: state.current ? { label: state.current.label, ok: state.current.ok } : null,
      pendingCount: pending.length,
      pending,
    }, null, 2));
    return;
  }

  throw new Error(`Unknown command: ${cmd}`);
}

try {
  main();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
