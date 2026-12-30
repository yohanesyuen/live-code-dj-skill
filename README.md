# Live Code DJ Skill

An open, portable Agent Skill for **progressive live-coding DJ sets** (Strudel, TidalCycles, Sonic Pi, or any hot-reloading live-code audio/visual engine).

Instead of making abrupt, full-track swaps on slow LLM timers, this skill teaches an agent to DJ like a human performer:

1. **Start immediately with a simple beat (Layer 0)** — zero dead air.
2. **Pre-author incremental diffs/patches** — build one instrument, effect, or visual layer at a time.
3. **Apply patches deterministically on a queue** — bar/beat-aligned transitions with zero LLM latency jitter.
4. **Pivot smoothly on live user cues** — flush the pending queue, immediately apply a bridge patch, and pre-queue the next progression as it plays.

## Repository Layout

```text
skills/live-code-dj/
├── SKILL.md                       # Core DJ craft, transition sharpness rules & queue workflow
├── references/
│   ├── progressions.md            # BPM ramping, harmonic bridging, 2–4 bar fills & visual layering
│   └── patch-queue-spec.md        # Queue format, deterministic scheduling & vibe-pivot protocol
└── scripts/
    └── patch_scheduler.mjs        # Zero-dependency Node.js deterministic patch-queue runner
```

## Installation

Copy `skills/live-code-dj/` into your agent's skills directory:

- **Workspace-scoped**: `<your-project>/.agents/skills/live-code-dj/`
- **Global**: `~/.gemini/config/skills/live-code-dj/` (or your agent's global skills folder)

## Quick Test of the Deterministic Patch Scheduler

The bundled `patch_scheduler.mjs` requires Node.js 18+ with zero external dependencies and works with any live-coding engine via `--apply-cmd`:

```bash
# 1. Start the daemon with any command that takes a patch file path as its last argument
node skills/live-code-dj/scripts/patch_scheduler.mjs daemon \
  --queue /tmp/dj-queue.json \
  --apply-cmd "echo APPLYING"

# 2. Enqueue progressive patches (delay in ms or --bars + --bpm)
node skills/live-code-dj/scripts/patch_scheduler.mjs enqueue \
  --queue /tmp/dj-queue.json \
  --file step1.strudel --bars 4 --bpm 90 --label "Add warm chords"

# 3. On a user vibe change, flush pending patches and apply the bridge immediately
node skills/live-code-dj/scripts/patch_scheduler.mjs pivot \
  --queue /tmp/dj-queue.json \
  --file bridge.strudel --label "Bridge toward techno"
```

## License

MIT
