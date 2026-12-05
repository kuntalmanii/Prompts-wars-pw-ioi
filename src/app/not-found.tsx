import Link from 'next/link';
import { ArrowLeft, ArrowRight, Compass, Sparkles } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#F7F8F5] text-[#0F172A]">
      <header className="h-16 border-b border-[#E2E8F0] bg-[#FFFFFF]/95">
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-lg py-1 transition-opacity hover:opacity-80"
          >
            <span
              aria-hidden="true"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#BEF264] bg-[#ECFCCB] text-[#15803D]"
            >
              <Sparkles className="h-4 w-4" />
            </span>
            <span className="text-base font-semibold tracking-tight text-[#0F172A]">
              Teach, Don&apos;t Tell
            </span>
          </Link>

          <Link
            href="/tutor"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#15803D] px-4 py-1.5 text-xs font-semibold text-[#FFFFFF] shadow-xs transition-colors hover:bg-[#166534]"
          >
            <span>Launch Tutor</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 items-center justify-center px-4 py-12">
        <section className="w-full rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-[0_2px_10px_rgba(15,23,42,0.05)] sm:p-8">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#BEF264] bg-[#ECFCCB] text-[#15803D]"
            >
              <Compass className="h-5 w-5" />
            </span>
            <div>
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#15803D]">
                404 · Route Not Found
              </p>
              <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
                That page isn&apos;t inside this search window
              </h1>
            </div>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-[#475569]">
            Like a Binary Search target outside the bounds, the URL you requested does not match an active route. Return to the overview or jump straight into the live Binary Search tutor.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              href="/tutor"
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-[#FFFFFF] shadow-xs transition-colors hover:bg-[#166534]"
            >
              <span>Start Guided Session</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>

            <Link
              href="/"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F8FAFC]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Return Overview</span>
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
