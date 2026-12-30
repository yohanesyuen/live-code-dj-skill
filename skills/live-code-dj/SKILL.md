---
name: live-code-dj
description: >-
  Live-coding DJ craft and deterministic patch-queue workflow for progressive
  multi-part audio/visual sets (e.g., Strudel, TidalCycles, Sonic Pi). Use when
  the user asks the agent to DJ, live-code evolving music and visuals over time,
  manage smooth mood/BPM transitions, or pivot vibes on demand.
---

# Live Code DJ

Perform progressive, musical live-coding DJ sets with smooth transitions, layered instruments/effects/visuals, and deterministic timing.

## Core Principles

1. **Zero Dead Air (Start Simple, Start Fast)**
   - Never spend minutes writing a complete 8-track arrangement before hitting play.
   - Immediately drop **Layer 0** — a clean, locked basic drum groove + minimal visual — so sound starts within seconds.
2. **One Layer at a Time (Progressive Building)**
   - Build the arrangement incrementally: add **one** instrument, **one** effect/modulation, or **one** visual layer per step.
   - Avoid swapping the entire track at once. Keep at least 60–70% of existing layers intact across consecutive steps so the listener feels continuous evolution.
3. **2–4 Bar Micro-Dynamics Inside Every Step**
   - Every live patch should contain internal 2-bar and 4-bar musical movement (turnaround fills, filter sweeps, ghost percussion, drop-out bars) so the groove breathes even between queued updates.
4. **Control Transition Sharpness (No Abrupt Cliffs)**
   - Match the transition sharpness to the moment (see [progressions.md](./references/progressions.md)):
     - **Smooth (default)**: Nudge tempo by **±2 to ±4 BPM per step**; dissolve departing elements via high-pass/low-pass filters, reverb tails, or gain reduction before removing them; introduce new mood elements over an existing anchor (kick, bass, or pad).
     - **Sharp / Hard Drop (only when intentional)**: Use a 2–4 bar tension build (snare roll, HPF sweep, or silence bar) before landing the drop so it feels earned, never accidental.
5. **Build Visuals Progressively Alongside Audio**
   - Start minimal (e.g., a single waveform/scope on the drums) and add visualizers in lockstep with musical layers (rhythm grid/punchcard → melody pianoroll → frequency spectrum → full-canvas spiral/shader), shifting color palettes smoothly as moods evolve.

---

## Deterministic Patch-Queue Workflow

Do **not** rely on waking the LLM up for every single 2–4 bar drop. LLM round-trip latency breaks musical timing. Instead, separate **authoring** from **playback timing**:

```text
[Drop Layer 0 immediately]
        │
        ▼
[Pre-author upcoming incremental patches (Steps 1..N)]
        │
        ▼
[Enqueue patches into deterministic scheduler (bar/BPM-timed)]
        │
        ├──► (Time advances) ──► Scheduler applies Step 1, Step 2, ... right on cue
        │
        └──► (User requests vibe change) ──► PIVOT PROTOCOL:
                1. Flush/drop all queued future patches immediately
                2. Apply the immediate Bridge Patch (Step 0 of new vibe)
                3. Pre-author & enqueue the new progression (Steps 1..N)
```

### Step-by-Step Procedure

1. **Plan the Narrative Arc**
   - Outline the set's acts (e.g., 3–5 parts across the target duration), target BPM ranges, key/scale, and visual palette arc.
2. **Start the Deterministic Scheduler**
   - Launch [patch_scheduler.mjs](./scripts/patch_scheduler.mjs) in `daemon` mode with an `--apply-cmd` appropriate for the active live-coding engine (any command that accepts a code file path and hot-reloads the running REPL).
   - See [patch-queue-spec.md](./references/patch-queue-spec.md) for the exact CLI and queue contract.
3. **Drop Layer 0 Immediately**
   - Write `step_00.code` (basic drums + minimal visual) and apply it immediately (`pivot` or direct apply) so playback begins right away.
4. **Pre-Author & Enqueue the Next Horizon (Rolling Window)**
   - While Layer 0 plays, write the next **3 to 6 incremental patches** (each adding one instrument, effect, or visual, or nudging BPM by ±2–4 BPM) and enqueue them with exact `--bars` and `--bpm` (or `--delay-ms`) offsets.
   - Prefer staging **small, readable diffs** from the previous step so every layer builds cleanly on the last.
   - Set a single low-watermark check/timer near the end of the queued horizon (e.g., when 1–2 patches remain) to author and enqueue the next batch.
5. **Handle Live User Feedback & Vibe Pivots**
   - Whenever the user asks to change mood, speed up, slow down, or tweak an element:
     1. **Drop the queue**: Run `pivot` (which atomically clears all pending queued patches) and immediately apply the **Bridge Patch** — keeping an anchor layer from what's currently playing while introducing the first cue of the new vibe.
     2. **Re-queue ahead**: While the bridge plays, write and enqueue the next 3–5 progressive patches for the new direction.
6. **Wind Down Cleanly**
   - Never hard-cut to silence on "stop" or "wind me down" unless the user asks for an emergency mute.
   - Flush the queue, apply a **drumless/bassless ambient outro patch** (warm chords + long reverb/delay tail) for ~4–8 bars (15–30 seconds), and schedule the final stop command after the tail fades.

---

## Validation Checklist

Before enqueuing a batch of patches, verify:
- [ ] **No syntax errors** in any staged patch (validate against the target engine's syntax; prefer built-in synths/samples over unverified external URLs).
- [ ] **BPM delta per step** is ≤ 4 BPM for smooth transitions (or explicitly uses a half-time/double-time rhythmic bridge).
- [ ] **Shared harmonic anchor** (common key, pedal tone, or pivot chord) connects adjacent acts.
- [ ] **Layering discipline**: each queued patch changes only 1–2 focused dimensions (instrument, effect, rhythm density, or visual).
- [ ] **Clean pivot**: on any user vibe change, confirm the old queue was flushed before enqueueing the new progression.

## References

- Musical transition techniques, BPM ramping, harmonic bridging, and visual arcs: [references/progressions.md](./references/progressions.md)
- Deterministic patch-queue format, CLI usage, and engine adapter contract: [references/patch-queue-spec.md](./references/patch-queue-spec.md)
