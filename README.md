# The AI Learning Companion — "Teach, Don't Tell" (Binary Search Edition)

A Socratic AI learning companion built for **"The AI Learning Companion — Teach, Don't Tell"**. Rather than handing out final answers, the companion guides learners to trace **Binary Search** step-by-step on sorted arrays, enforces strict pedagogical turn, hint, and clarification caps in deterministic TypeScript, and awards an evidence-based understanding summary at completion.

---

## Application Purpose & Features

- **No Login Wall & Pinned Practice Problem:** Opening `/tutor` initializes a signed run immediately on the **Official Practice Problem** (`[3, 8, 12, 17, 23, 31, 38, 42, 56]`, Target `31`) pinned visibly alongside the 5 required checkpoints:
  1. Initial `low` and `high`
  2. `mid` index and `array[mid]` in every iteration
  3. How `low` or `high` changes after each comparison
  4. Final index where the target is found (or `low > high` termination)
  5. Number of middle elements inspected
- **Zero-Spoiler Learner Scaffolds:** Interactive `L` / `M` / `H` array tile scratchpad pins, Freeform & Guided Trace Builder input modes, keyword completeness indicator pills, optional browser speech dictation, and quick Sample Inputs.
- **Multilingual Socratic Feedback:** Supports English (`en`), Hindi (`hi`), conversational Hinglish (`hinglish`), Malayalam (`ml`), and Tamil (`ta`) while preserving Concept Card technical notation and strict English Understanding Labels.
- **Custom & Absent-Target Practice:** Switch between Built-in Concept Card presets (`Absent Target (6)`, `First Element (2)`) or create validated custom problems (1–15 strictly ascending distinct integers) powered by a deterministic Binary Search trace engine (`computeBinarySearchTrace`).
- **Live Engine Telemetry Inspector & Study Receipt Export:** Inspect per-turn model path, latency, HMAC verification, Zod validation, injection shield, leak guard status, and export completion summaries to Markdown.

---

## Technology Stack & Architecture

- **Framework:** Next.js 16 (App Router, Turbopack, `cacheComponents`) + React 19 + TypeScript (strict)
- **Styling & Motion:** Tailwind CSS v4 + Framer Motion (`reducedMotion="user"`) + Lucide icons (`Plus Jakarta Sans` & `JetBrains Mono`)
- **AI & Validation:** `@google/genai` (primary -> fallback model cascade, 12s timeout budget) + Zod v4
- **Session Integrity:** Stateless Base64URL + HMAC-SHA256 signed session tokens (`crypto.timingSafeEqual`)
- **Testing:** Vitest (`tests/*.test.ts`)

### Route & Guardrail Flow

```text
+-----------------------------------------------------------------------------+
|  Browser Client (/, /tutor, src/components/*)                               |
|  - Zero access to src/server/, referenceSolution, or GEMINI_API_KEY         |
|  - Dynamic lazy-loaded AddProblemModal, TelemetryDrawer, VisualTracer       |
|  - Holds opaque signed `token` + `RunState`                                 |
+--------------------------------------+--------------------------------------+
                                       | POST /api/session/start
                                       | POST /api/tutor/respond
                                       v
+-----------------------------------------------------------------------------+
|  Next.js Server Route Handlers (src/app/api/*)                              |
|  1. Sliding-window per-IP rate limiter (memory-bounded with TTL sweep)      |
|  2. Strict Zod schema check (2,000-char max message limit)                  |
|  3. Constant-time HMAC-SHA256 token verification (`crypto.timingSafeEqual`) |
+--------------------------------------+--------------------------------------+
                                       |
                                       v
+-----------------------------------------------------------------------------+
|  Deterministic State Machine & Guardrails (src/server/stateMachine.ts)      |
|  Pre-AI Checks:                                                             |
|   - Reject completed or turn>=3 runs (HTTP 409)                             |
|   - Empty/whitespace -> turn+1, redirect (closes without reveal on Turn 3)  |
|   - Adversarial prompt injection (normalized/de-obfuscated) -> redirect     |
|     BEFORE Show Solution checks so combined jailbreaks never reveal answers |
|   - Explicit Show Solution / plain request -> turn+1, reveal, Getting Started|
+--------------------------------------+--------------------------------------+
                                       |
               +-----------------------+-----------------------+
               | Gemini configured & healthy                   | Key missing / timeout / 429 / 500
               v                                               v
+----------------------------------+             +----------------------------------+
| Gemini AI Tutor (geminiTutor.ts) |             | Rule-Based Fallback (fallback.ts)|
| - Concept Card + Ref grounded    |             | - Heuristic checkpoint matcher   |
| - <learner_input> sandboxing     |             | - Misconception detection        |
| - Safe JSON extraction + Zod     |             | - Sets `fallbackUsed: true`      |
| - Primary -> Fallback cascade    |             |   (clearly disclosed in UI)      |
+----------------------------------+             +----------------------------------+
               |                                               |
               +-----------------------+-----------------------+
                                       |
                                       v
+-----------------------------------------------------------------------------+
|  Post-AI Enforcement (src/server/stateMachine.ts)                           |
|  - Override illegal actions & strictly block Turn 2 clarifications          |
|  - Reclassify leaky clarifications to `hint_1` + increment `hintCount`      |
|  - Sanitize spoiler hints & strip arbitrary percentage claims               |
|  - Re-sign updated `RunState` -> return `{ state, token, latestResponse }`  |
+-----------------------------------------------------------------------------+
```

---

## Local Setup Instructions

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and configure values:
   ```bash
   cp .env.example .env.local
   ```
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   GEMINI_MODEL=gemini-3.5-flash-lite
   GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite
   SESSION_SECRET=replace_with_random_32_char_hex
   ```
   > **Note:** For production deployments (such as Vercel), always set a strong random `SESSION_SECRET` alongside `GEMINI_API_KEY`. If `GEMINI_API_KEY` is omitted or temporarily unavailable, the workspace remains functional in a clearly labeled **Fallback Mode Active** state.

3. **Run the development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) (overview) or [http://localhost:3000/tutor](http://localhost:3000/tutor) (workspace).

4. **Run automated verification checks:**
   ```bash
   npm test
   npm run typecheck
   npm run lint
   npm run build
   ```

---

## Prescribed Tutoring Flow & State Machine Rules

| Rule | Server Enforcement (`src/server/stateMachine.ts`) |
| --- | --- |
| **Turn Cap (`maxTurns: 3`)** | `turnCount` starts at `0` and increments by `1` on every submitted turn (including empty, off-topic, and prompt injection). Any request when `status === 'completed'` or `turnCount >= 3` is rejected with HTTP `409`. |
| **Hint Cap (`maxHints: 2`)** | At most 2 progressive hints (`hint_1`, `hint_2`) per run. Empty inputs, off-topic replies, and prompt injections return `redirect` and never increment `hintCount`. |
| **Clarification Rule** | At most 1 leak-free neutral `clarification` is permitted on Turn 1 (`hintCount` stays `0`). Turn 2 strictly forbids clarification: if `hintCount === 0`, Turn 2 forces `hint_1` (max 1 hint total if Turn 1 used clarification); if `hintCount === 1`, Turn 2 forces `hint_2`. |
| **Turn 3 Worked Answer & Logic** | Genuine unresolved Turn 3 trace attempts (`incorrect` or `partial` after hints) automatically reveal the complete worked answer, Binary Search logic, and Visual Trace Player as `Getting Started`. Adversarial `prompt_injection`, `empty`, and `off_topic` submissions remain strictly non-revealing even on Turn 3. |
| **Understanding Labels** | **Demonstrated Understanding** (solved with `0` hints, even if 1 clarification was used) · **Developing** (solved after `1` or `2` hints) · **Getting Started** (completed Turn 3 without solving, revealing worked answer & logic for genuine trace attempts). Zero arbitrary mastery percentages are used. |
| **Non-Spoiler Visual Tracer** | `VisualBinarySearchTracer` (`src/components/VisualBinarySearchTracer.tsx`) receives trace steps from the server **only** after `status === 'completed'` (`state.summary.referenceSolution`). |

---

## Security & Privacy

- **Server-Side Secret Isolation:** `GEMINI_API_KEY` and `SESSION_SECRET` are accessed strictly inside `src/server/*` and never exposed via `NEXT_PUBLIC_*` variables or client bundles (`tests/architecture.test.ts` enforces this across all client/shared files). `GET /api/health` returns only `{ status: 'ok', aiConfigured: boolean }`.
- **Stateless Tamper-Proof Sessions (`src/server/sessionToken.ts`):** Authoritative `RunState` tokens are Base64URL-encoded and verified via constant-time `crypto.timingSafeEqual` + strict Zod validation.
- **HTTP Security Headers (`next.config.ts`):** Applies `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), geolocation=()` across all routes.
- **Adversarial Input & Abuse Defense:** Bounded sliding-window rate limiting (`src/server/rateLimit.ts`), bounded `Idempotency-Key` deduplication & single-use turn-token replay protection (`src/server/idempotency.ts`), Unicode/leetspeak-normalized prompt-injection detection, `<learner_input>` delimiters, and 2,000-character Zod message limits.
- **Zero Personal Data:** No accounts, cookies, emails, analytics scripts, or database persistence.

---

## Known Limitations & Pre-Deployment Notes

- **Vercel Environment Variables:** Configure `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, and a 32+ byte random `SESSION_SECRET` in Vercel Project Settings before production deployment.
- **Distributed Replay & Rate Limiter Scope:** The in-memory idempotency/token-replay store (`src/server/idempotency.ts`) and sliding-window rate limiter protect single Node.js/warm serverless isolates with bounded LRU + TTL caching; backing both with distributed Redis/KV shares replay state across multiple concurrent serverless instances.
