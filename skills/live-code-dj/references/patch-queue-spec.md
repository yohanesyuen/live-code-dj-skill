# Deterministic Patch-Queue Specification

This document specifies how to decouple **patch authoring (LLM)** from **patch execution (deterministic timer)** so drops land cleanly on bar boundaries and live user vibe pivots happen immediately.

## Architecture

1. **Patch Files**: Each queued step is a self-contained code snapshot (or diff applied to produce a snapshot) stored on disk (e.g., `patches/01_add_chords.strudel`).
2. **Queue State File (`queue.json`)**: A simple JSON file tracking:
   - `current`: The last applied patch (label, file, appliedAt).
   - `pending`: Ordered array of scheduled future patches (`id`, `label`, `file`, `applyAt` epoch ms).
   - `history`: Log of applied or cancelled patches.
3. **Engine Adapter (`--apply-cmd`)**: The scheduler is engine-agnostic. You supply any shell command that accepts a patch file path as its final argument and hot-reloads your live-coding engine (e.g., a Strudel browser bridge, TidalCycles OSC script, or Sonic Pi runner).

---

## Converting Bars & BPM to Deterministic Delays

For 4/4 time (4 beats per bar):

$$\text{ms} = \text{bars} \times 4 \times \frac{60{,}000}{\text{BPM}}$$

Examples:
- **4 bars at 90 BPM** ≈ `10,667 ms` (~10.7s)
- **8 bars at 120 BPM** = `16,000 ms` (16.0s)
- **8 bars at 130 BPM** ≈ `14,769 ms` (~14.8s)
- **16 bars at 138 BPM** ≈ `27,826 ms` (~27.8s)

The bundled [patch_scheduler.mjs](../scripts/patch_scheduler.mjs) computes this automatically when given `--bars` and `--bpm` (chained sequentially onto the tail of the existing queue).

---

## CLI Reference (`patch_scheduler.mjs`)

### 1. Start the Deterministic Runner (Daemon)

```bash
node scripts/patch_scheduler.mjs daemon \
  --queue /path/to/dj-queue.json \
  --apply-cmd "node /path/to/your_engine_apply.mjs" \
  --poll-ms 250
```

- Polls the queue file every 250 ms.
- Whenever `pending[0].applyAt <= Date.now()`, pops it, runs `<apply-cmd> "<patch-file>"`, and records the result in `history`.

### 2. Enqueue Upcoming Progressive Patches

```bash
# Schedule relative to the previous queued item (or now if queue is empty)
node scripts/patch_scheduler.mjs enqueue \
  --queue /path/to/dj-queue.json \
  --file /path/to/patches/01_chords.strudel \
  --bars 8 --bpm 90 \
  --label "Part 1.2: Add warm Rhodes chords"
```

Alternatively, pass `--delay-ms 15000` instead of `--bars`/`--bpm`.

### 3. Pivot Immediately on User Vibe Change

```bash
# Atomically drops ALL pending patches and schedules the new bridge for immediate execution
node scripts/patch_scheduler.mjs pivot \
  --queue /path/to/dj-queue.json \
  --file /path/to/patches/bridge_techno.strudel \
  --label "Pivot: Bridge into Techno (124 BPM)"
```

After running `pivot`, immediately author and `enqueue` the next 3–5 progressive patches for the new vibe while the bridge is playing.

### 4. Flush / Inspect Queue

```bash
# Cancel all future queued patches without changing what is currently playing
node scripts/patch_scheduler.mjs flush --queue /path/to/dj-queue.json

# Check current patch, pending queue, and time remaining until next drop
node scripts/patch_scheduler.mjs status --queue /path/to/dj-queue.json
```

---

## Rolling-Horizon Top-Up Pattern

To keep a long set (e.g., 20–60 minutes) running smoothly without writing 50 files upfront:
1. Keep a **horizon of 3–6 queued patches** ahead of playback (~1–3 minutes).
2. Schedule one agent wakeup when the horizon has ~1 patch remaining.
3. On wakeup, check `status`; if the user hasn't pivoted, author and `enqueue` the next batch of 3–6 patches.
4. If the user *does* request a vibe change at any time, run `pivot`, cancel the old wakeup timer, and enqueue the new horizon.
