import Link from 'next/link';
import {
  ArrowRight,
  BookOpenCheck,
  FileJson2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { InteractiveBinaryGrid } from '@/components/InteractiveBinaryGrid';
import { LandingFloatingNavbar } from '@/components/LandingFloatingNavbar';
import { LandingPreviewCard } from '@/components/LandingPreviewCard';
import { BINARY_SEARCH_CONCEPT_CARD } from '@/shared/conceptCard';

const PROTOCOL_STEPS = [
  {
    turn: 'Turn 1',
    title: 'Initial Attempt & Calibration',
    description:
      'Explain your initial bounds, iterations, and final count. If ambiguous with zero errors, the tutor asks 1 leak-free Clarifying Question (0 hints spent); otherwise it delivers Hint 1 targeting your exact gap.',
  },
  {
    turn: 'Turn 2',
    title: 'Targeted Progressive Hint',
    description:
      'Clarification is strictly blocked on Turn 2. The engine narrows your focus to the next missing boundary update or midpoint calculation without spoiling the target index.',
  },
  {
    turn: 'Turn 3',
    title: 'Mastery or Worked Answer & Logic',
    description:
      'Complete the trace accurately to earn Demonstrated Understanding (0 hints) or Developing (1–2 hints). If still unresolved after 3 turns and hints, the tutor reveals the complete worked answer, logic, and interactive Visual Trace Player.',
  },
] as const;

const GUARDRAIL_CARDS = [
  {
    icon: Lock,
    title: 'Server-Side HMAC State Machine',
    description:
      'RunState payloads are Base64URL-encoded and signed with HMAC-SHA256 on every turn. Turn counts, hint budgets, and clarification flags are enforced in deterministic TypeScript—never delegated to the LLM.',
  },
  {
    icon: FileJson2,
    title: 'Strict Structured JSON + Zod Validation',
    description:
      'Gemini responses use responseMimeType: application/json and an OpenAPI responseSchema, then pass Zod runtime validation plus a primary-to-fallback model cascade with a 12s AbortController.',
  },
  {
    icon: ShieldCheck,
    title: 'Multi-Layer Prompt-Injection Shield',
    description:
      'Untrusted learner input is sandboxed inside <learner_input> delimiters, pre-screened against jailbreak overrides before reaching the model, and post-checked by leak guards that reclassify spoiler hints.',
  },
  {
    icon: BookOpenCheck,
    title: 'Concept Card Grounding (Zero External Drift)',
    description:
      'Every evaluation and hint is anchored strictly to the sole Binary Search Concept Card and server-only Reference Solution—never hallucinating external topics or arbitrary percentage scores.',
  },
] as const;

export default function LandingPage() {
  return (
    <div className="relative isolate min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <InteractiveBinaryGrid />

      {/* Sticky 3-Column Floating Pill Navbar */}
      <LandingFloatingNavbar />

      <main className="relative z-10">
        {/* Above-the-Fold Hero */}
        <section id="overview" className="scroll-mt-24">
          <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 pb-12 pt-8 sm:px-6 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:pb-16 lg:pt-12">
            <div className="lg:col-span-6">
              <h1 className="text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl lg:text-[2.75rem] lg:leading-[1.12]">
                An AI Tutor That Guides Discovery — Never Spoils the Answer
              </h1>

              <p className="mt-4 max-w-xl text-base leading-relaxed text-[#475569]">
                Master how Binary Search narrows{' '}
                <code className="rounded border border-[#E2E8F0] bg-[#FFFFFF] px-1.5 py-0.5 font-mono text-sm font-medium text-[#0F172A]">
                  [{BINARY_SEARCH_CONCEPT_CARD.practiceProblem.array.join(', ')}]
                </code>{' '}
                to target{' '}
                <code className="rounded border border-[#BEF264] bg-[#ECFCCB] px-1.5 py-0.5 font-mono text-sm font-semibold text-[#14532D]">
                  {BINARY_SEARCH_CONCEPT_CARD.practiceProblem.target}
                </code>{' '}
                through your own step-by-step reasoning. Every hint, clarification, and guardrail is enforced server-side.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-4">
                <Link
                  href="/tutor"
                  className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#15803D] px-6 py-3 text-sm font-semibold text-[#FFFFFF] shadow-sm transition-colors hover:bg-[#166534]"
                >
                  <span>Start Guided Session</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>

                <span className="text-xs font-medium text-[#475569]">
                  No login required · 3-turn Socratic run
                </span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <LandingPreviewCard />
            </div>
          </div>
        </section>

        {/* 3-Turn Socratic Protocol */}
        <section id="how-it-works" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#15803D]">
              How It Works
            </p>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
              The 3-Turn Socratic Protocol
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[#475569]">
              Every tutoring run follows strict turn, hint, and clarification boundaries so learners earn understanding rather than copying generated solutions.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-3">
            {PROTOCOL_STEPS.map((step) => (
              <div
                key={step.turn}
                className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
              >
                <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#15803D]">
                  {step.turn}
                </span>
                <h3 className="mt-2 text-base font-semibold text-[#0F172A]">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Engineering & Guardrails Grid */}
        <section id="architecture" className="scroll-mt-24 py-14 lg:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#15803D]">
                Architecture
              </p>
              <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
                Deterministic Guardrails Behind Every Turn
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-[#475569]">
                Built for serverless reliability, zero client-side key exposure, and auditable pedagogical behavior even under adversarial prompts or API outages.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2">
              {GUARDRAIL_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <article
                    key={card.title}
                    className="rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]"
                  >
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#BEF264] bg-[#ECFCCB] text-[#15803D]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h3 className="mt-4 text-base font-semibold text-[#0F172A]">
                      {card.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                      {card.description}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Bottom CTA Banner */}
        <section className="px-4 pb-14 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:flex-row sm:items-center sm:p-8">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl">
                Ready to trace Binary Search in 3 guided turns?
              </h2>
              <p className="mt-1.5 text-sm text-[#475569]">
                Jump straight into the interactive workspace—no signup, no clutter, instant feedback.
              </p>
            </div>

            <Link
              href="/tutor"
              className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-full bg-[#15803D] px-6 py-3 text-sm font-semibold text-[#FFFFFF] shadow-sm transition-colors hover:bg-[#166534]"
            >
              <span>Launch Live Tutor</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
