'use client';

import { useEffect, useId, useRef, type RefObject } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  CheckCircle2,
  Cpu,
  Lock,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { EngineTelemetry, RunState } from '@/shared/types';

interface TelemetryDrawerProps {
  open: boolean;
  telemetry: EngineTelemetry | null;
  state: RunState | null;
  returnFocusRef?: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
}

function StatusBadge({
  label,
  tone,
}: {
  label: string;
  tone: 'emerald' | 'amber' | 'red' | 'slate';
}) {
  const classes =
    tone === 'emerald'
      ? 'border-[#86EFAC] bg-[#DCFCE7] text-[#14532D]'
      : tone === 'amber'
        ? 'border-[#FCD34D] bg-[#FEF3C7] text-[#78350F]'
        : tone === 'red'
          ? 'border-[#FCA5A5] bg-[#FEE2E2] text-[#991B1B]'
          : 'border-[#CBD5E1] bg-[#F1F5F9] text-[#334155]';

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${classes}`}
    >
      {label}
    </span>
  );
}

export function TelemetryDrawer({
  open,
  telemetry,
  state,
  returnFocusRef,
  onClose,
}: TelemetryDrawerProps) {
  const titleId = useId();
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    closeBtnRef.current?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose();
        returnFocusRef?.current?.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose, returnFocusRef]);

  function handleCloseClick() {
    onClose();
    returnFocusRef?.current?.focus();
  }

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          {/* Backdrop */}
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            onClick={handleCloseClick}
            className="fixed inset-0 bg-[#0F172A]/20 backdrop-blur-[1px]"
          />

          {/* Drawer Panel */}
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[#E2E8F0] bg-[#FFFFFF] shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div
                  aria-hidden="true"
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#BEF264] bg-[#ECFCCB] text-[#15803D]"
                >
                  <Activity className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#15803D]">
                    Server Verification
                  </p>
                  <h2
                    id={titleId}
                    className="text-sm font-semibold text-[#0F172A]"
                  >
                    Engine Telemetry Inspector
                  </h2>
                </div>
              </div>

              <button
                ref={closeBtnRef}
                type="button"
                aria-label="Close Engine Telemetry Inspector"
                onClick={handleCloseClick}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0F172A]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
              {!telemetry ? (
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F7F8F5] p-4 text-[#475569]">
                  <p className="font-semibold text-[#0F172A]">
                    Session Initialized (Turn {state?.turnCount ?? 0} / 3)
                  </p>
                  <p className="mt-1.5 leading-relaxed">
                    Submit a turn or trigger Show Solution to inspect live server-verified telemetry: active model cascade, latency, Zod schema status, HMAC verification, injection shield, and leak guard.
                  </p>
                </div>
              ) : (
                <>
                  {/* Model & Latency */}
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F7F8F5] p-4">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
                      <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Execution &amp; Model Cascade</span>
                    </div>

                    <dl className="mt-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-[#475569]">Model / Path Used</dt>
                        <dd className="font-mono font-semibold text-[#0F172A]">
                          {telemetry.modelUsed}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-[#475569]">Turn Latency</dt>
                        <dd className="font-mono font-semibold text-[#0F172A]">
                          {telemetry.latencyMs} ms
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-[#475569]">Provider Fallback</dt>
                        <dd>
                          <StatusBadge
                            label={telemetry.fallbackUsed ? 'Active' : 'Inactive'}
                            tone={telemetry.fallbackUsed ? 'amber' : 'emerald'}
                          />
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Security & Schema Verification */}
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] p-4">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Guardrails &amp; Integrity</span>
                    </div>

                    <dl className="mt-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <dt className="flex items-center gap-1.5 text-[#475569]">
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                          <span>HMAC Session Token</span>
                        </dt>
                        <dd>
                          <StatusBadge
                            label={telemetry.hmacVerified ? 'Verified' : 'Failed'}
                            tone={telemetry.hmacVerified ? 'emerald' : 'red'}
                          />
                        </dd>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <dt className="flex items-center gap-1.5 text-[#475569]">
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                          <span>Structured Schema (Zod)</span>
                        </dt>
                        <dd>
                          <StatusBadge
                            label={telemetry.schemaValidated ? 'Validated' : 'Bypassed'}
                            tone={telemetry.schemaValidated ? 'emerald' : 'slate'}
                          />
                        </dd>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <dt className="flex items-center gap-1.5 text-[#475569]">
                          <ShieldCheck className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                          <span>Prompt-Injection Shield</span>
                        </dt>
                        <dd>
                          <StatusBadge
                            label={telemetry.injectionShield}
                            tone={
                              telemetry.injectionShield === 'blocked'
                                ? 'red'
                                : 'emerald'
                            }
                          />
                        </dd>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <dt className="flex items-center gap-1.5 text-[#475569]">
                          <ShieldAlert className="h-3.5 w-3.5 text-[#475569]" aria-hidden="true" />
                          <span>Anti-Spoiler Leak Guard</span>
                        </dt>
                        <dd>
                          <StatusBadge
                            label={telemetry.leakGuard}
                            tone={
                              telemetry.leakGuard === 'reclassified'
                                ? 'amber'
                                : 'emerald'
                            }
                          />
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Deterministic State Machine Counters */}
                  <div className="rounded-xl border border-[#E2E8F0] bg-[#F7F8F5] p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
                      Authoritative State Counters
                    </p>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      <div className="rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 py-2">
                        <span className="block text-[10px] text-[#475569]">
                          Turn
                        </span>
                        <span className="font-mono text-sm font-semibold text-[#0F172A]">
                          {telemetry.turnCount}/3
                        </span>
                      </div>
                      <div className="rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 py-2">
                        <span className="block text-[10px] text-[#475569]">
                          Hints
                        </span>
                        <span className="font-mono text-sm font-semibold text-[#0F172A]">
                          {telemetry.hintCount}/2
                        </span>
                      </div>
                      <div className="rounded-lg border border-[#E2E8F0] bg-[#FFFFFF] px-2.5 py-2">
                        <span className="block text-[10px] text-[#475569]">
                          Clarified
                        </span>
                        <span className="font-mono text-sm font-semibold text-[#0F172A]">
                          {telemetry.clarificationUsed ? 'Yes' : 'No'}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 border-t border-[#E2E8F0] pt-3">
                      <p className="text-[11px] font-medium text-[#475569]">
                        Allowed Actions Next Turn
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {telemetry.allowedActionsNext.length > 0 ? (
                          telemetry.allowedActionsNext.map((act) => (
                            <span
                              key={act}
                              className="rounded-md border border-[#CBD5E1] bg-[#FFFFFF] px-2 py-0.5 font-mono text-[11px] font-medium text-[#0F172A]"
                            >
                              {act}
                            </span>
                          ))
                        ) : (
                          <span className="font-mono text-[11px] text-[#475569]">
                            [] (run completed)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </>
              )}

              <p className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[11px] leading-relaxed text-[#475569]">
                Security guarantee: API keys, HMAC secrets, and confidential prompts stay strictly on the server and are never emitted in telemetry.
              </p>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
