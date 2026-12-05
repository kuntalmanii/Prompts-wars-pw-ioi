'use client';

import Link from 'next/link';
import { AlertCircle, ArrowLeft, RotateCcw, Sparkles } from 'lucide-react';

interface GlobalErrorBoundaryProps {
  error: Error & { digest?: string };
  retry?: () => void;
}

export default function AppErrorBoundary({
  error,
  retry,
}: GlobalErrorBoundaryProps) {
  return (
    <div className="flex min-h-screen flex-col bg-[#F7F8F5] text-[#0F172A]">
      <header className="h-16 border-b border-[#E2E8F0] bg-[#FFFFFF]/95">
        <div className="mx-auto flex h-full max-w-7xl items-center px-4 sm:px-6 lg:px-8">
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
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 items-center justify-center px-4 py-12">
        <section
          role="alert"
          className="w-full rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] p-6 shadow-[0_2px_10px_rgba(15,23,42,0.05)] sm:p-8"
        >
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]"
            >
              <AlertCircle className="h-5 w-5" />
            </span>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#991B1B]">
                Unexpected Runtime Error
              </p>
              <h1 className="text-lg font-bold tracking-tight text-[#0F172A] sm:text-xl">
                Something interrupted this tutoring view
              </h1>
            </div>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-[#475569]">
            No personal data or session history is persisted on our servers. You can reset the view below or launch a fresh Binary Search session.
          </p>

          {error.digest && (
            <p className="mt-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 font-mono text-xs text-[#475569]">
              Reference digest: {error.digest}
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (retry) {
                  retry();
                } else {
                  window.location.reload();
                }
              }}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-semibold text-[#FFFFFF] shadow-xs transition-colors hover:bg-[#166534]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset View</span>
            </button>

            <Link
              href="/tutor"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[#CBD5E1] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#0F172A] transition-colors hover:bg-[#F8FAFC]"
            >
              <span>Open Live Tutor</span>
            </Link>

            <Link
              href="/"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-[#475569] transition-colors hover:text-[#0F172A]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Overview</span>
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
