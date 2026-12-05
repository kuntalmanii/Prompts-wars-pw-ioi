'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { CheckCircle2 } from 'lucide-react';
import dynamic from 'next/dynamic';
import { ConceptPanel } from '@/components/ConceptPanel';
import { TopBar } from '@/components/TopBar';
import { TutorWorkspace } from '@/components/TutorWorkspace';
import {
  saveCustomProblemsToStorage,
  useCustomProblems,
} from '@/components/useCustomProblems';

const AddProblemModal = dynamic(
  () =>
    import('@/components/AddProblemModal').then((mod) => mod.AddProblemModal),
  { ssr: false },
);

const TelemetryDrawer = dynamic(
  () =>
    import('@/components/TelemetryDrawer').then((mod) => mod.TelemetryDrawer),
  { ssr: false },
);
import {
  BINARY_SEARCH_CONCEPT_CARD,
  BUILT_IN_PROBLEMS,
  OFFICIAL_PROBLEM,
} from '@/shared/conceptCard';
import type {
  ApiErrorResponse,
  EngineTelemetry,
  HealthResponse,
  PracticeProblem,
  RunState,
  StartSessionResponse,
  TutorLanguage,
  TutorRespondResponse,
} from '@/shared/types';

export default function TutorPage() {
  const customProblems = useCustomProblems();

  const [selectedProblem, setSelectedProblem] =
    useState<PracticeProblem>(OFFICIAL_PROBLEM);
  const [addModalOpen, setAddModalOpen] = useState<boolean>(false);
  const [runState, setRunState] = useState<RunState | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [language, setLanguage] = useState<TutorLanguage>('en');
  const [latestTelemetry, setLatestTelemetry] = useState<EngineTelemetry | null>(
    null,
  );
  const [inspectorOpen, setInspectorOpen] = useState<boolean>(false);
  const [isStarting, setIsStarting] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [focusInputTrigger, setFocusInputTrigger] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sessionInvalidated, setSessionInvalidated] = useState<boolean>(false);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const activeStartRequestRef = useRef<number>(0);
  const startAbortRef = useRef<AbortController | null>(null);
  const respondAbortRef = useRef<AbortController | null>(null);
  const pendingIdempotencyRef = useRef<{ signature: string; key: string } | null>(
    null,
  );
  const inspectorButtonRef = useRef<HTMLButtonElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  function createIdempotencyKey(): string {
    if (
      typeof crypto !== 'undefined' &&
      typeof crypto.randomUUID === 'function'
    ) {
      return crypto.randomUUID();
    }
    return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  }

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      startAbortRef.current?.abort();
      respondAbortRef.current?.abort();
    };
  }, []);

  const availableProblems = useMemo(
    () => [...BUILT_IN_PROBLEMS, ...customProblems],
    [customProblems],
  );

  const startNewRun = useCallback(
    async (
      problemOverride?: PracticeProblem,
      toastText: string = 'New run started',
    ) => {
      const problemToUse = problemOverride ?? selectedProblem;
      respondAbortRef.current?.abort();
      respondAbortRef.current = null;
      pendingIdempotencyRef.current = null;
      startAbortRef.current?.abort();
      const controller = new AbortController();
      startAbortRef.current = controller;

      const requestId = ++activeStartRequestRef.current;
      setIsSubmitting(false);
      setIsStarting(true);
      setSessionInvalidated(false);
      setErrorMessage(null);

      try {
        const payload = problemToUse.isOfficial
          ? { conceptId: BINARY_SEARCH_CONCEPT_CARD.id }
          : {
              conceptId: BINARY_SEARCH_CONCEPT_CARD.id,
              problem: {
                id: problemToUse.id,
                title: problemToUse.title,
                array: problemToUse.array,
                target: problemToUse.target,
              },
            };

        const response = await fetch('/api/session/start', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        if (!response.ok) {
          const errBody = (await response.json().catch(() => null)) as
            | ApiErrorResponse
            | null;
          throw new Error(
            errBody?.error || 'Could not initialize a new tutoring session.',
          );
        }

        const data = (await response.json()) as StartSessionResponse;
        if (requestId !== activeStartRequestRef.current) return;

        setSelectedProblem(data.state.activeProblem);
        setRunState(data.state);
        setSessionToken(data.token);
        setSessionInvalidated(false);
        setLatestTelemetry(null);
        setFocusInputTrigger((count) => count + 1);
        showToast(toastText);
      } catch (err) {
        if (
          (err instanceof DOMException && err.name === 'AbortError') ||
          requestId !== activeStartRequestRef.current
        ) {
          return;
        }
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Network error while starting session. Please try again.',
        );
      } finally {
        if (requestId === activeStartRequestRef.current) {
          setIsStarting(false);
        }
      }
    },
    [selectedProblem, showToast],
  );

  useEffect(() => {
    const requestId = ++activeStartRequestRef.current;
    const controller = new AbortController();
    let cancelled = false;

    async function initSession() {
      try {
        const response = await fetch('/api/session/start', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ conceptId: BINARY_SEARCH_CONCEPT_CARD.id }),
          signal: controller.signal,
        });

        if (!response.ok) {
          const errBody = (await response.json().catch(() => null)) as
            | ApiErrorResponse
            | null;
          throw new Error(
            errBody?.error || 'Could not initialize a new tutoring session.',
          );
        }

        const data = (await response.json()) as StartSessionResponse;
        if (cancelled || requestId !== activeStartRequestRef.current) return;

        setSelectedProblem(data.state.activeProblem);
        setRunState(data.state);
        setSessionToken(data.token);
      } catch (err) {
        if (
          cancelled ||
          (err instanceof DOMException && err.name === 'AbortError') ||
          requestId !== activeStartRequestRef.current
        ) {
          return;
        }
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Network error while starting session. Please try again.',
        );
      } finally {
        if (!cancelled && requestId === activeStartRequestRef.current) {
          setIsStarting(false);
        }
      }
    }

    async function checkHealth() {
      try {
        const healthRes = await fetch('/api/health', { signal: controller.signal });
        if (!healthRes.ok) return;
        const health = (await healthRes.json()) as HealthResponse;
        if (!cancelled) {
          setAiConfigured(health.aiConfigured);
        }
      } catch {
        // Non-blocking diagnostic check
      }
    }

    void checkHealth();
    void initSession();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  const handleSelectProblem = useCallback(
    async (problem: PracticeProblem) => {
      setSelectedProblem(problem);
      await startNewRun(problem, 'Problem switched');
    },
    [startNewRun],
  );

  const handleCreateCustomProblem = useCallback(
    async (problem: PracticeProblem) => {
      const updated = [...customProblems, problem];
      saveCustomProblemsToStorage(updated);
      setSelectedProblem(problem);
      await startNewRun(problem, 'Problem switched');
    },
    [customProblems, startNewRun],
  );

  const handleDeleteCustomProblem = useCallback(
    async (problemId: string) => {
      const updated = customProblems.filter((p) => p.id !== problemId);
      saveCustomProblemsToStorage(updated);
      if (selectedProblem.id === problemId) {
        setSelectedProblem(OFFICIAL_PROBLEM);
        await startNewRun(OFFICIAL_PROBLEM, 'Problem switched');
      }
    },
    [customProblems, selectedProblem.id, startNewRun],
  );

  const handleResetToOfficial = useCallback(async () => {
    setSelectedProblem(OFFICIAL_PROBLEM);
    await startNewRun(OFFICIAL_PROBLEM, 'Problem switched');
  }, [startNewRun]);

  const sendTutorAction = useCallback(
    async (
      message: string,
      action: 'submit' | 'show_solution',
    ): Promise<boolean> => {
      if (!sessionToken || !runState || runState.status === 'completed') {
        return false;
      }

      respondAbortRef.current?.abort();
      const controller = new AbortController();
      respondAbortRef.current = controller;

      setIsSubmitting(true);
      setErrorMessage(null);

      const requestSignature = `${sessionToken}|${action}|${language}|${message}`;
      const idempotencyKey =
        pendingIdempotencyRef.current?.signature === requestSignature
          ? pendingIdempotencyRef.current.key
          : createIdempotencyKey();
      pendingIdempotencyRef.current = {
        signature: requestSignature,
        key: idempotencyKey,
      };

      try {
        const response = await fetch('/api/tutor/respond', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'Idempotency-Key': idempotencyKey,
          },
          body: JSON.stringify({
            token: sessionToken,
            message,
            action,
            language,
          }),
          signal: controller.signal,
        });

        if (!response.ok) {
          const errBody = (await response.json().catch(() => null)) as
            | ApiErrorResponse
            | null;
          if (response.status === 401 || errBody?.code === 'INVALID_SESSION') {
            pendingIdempotencyRef.current = null;
            setSessionInvalidated(true);
            throw new Error(
              'Your session expired (such as after a server update or missing SESSION_SECRET). Start a new run to continue.',
            );
          }
          if (
            errBody?.code === 'TOKEN_REPLAY' ||
            errBody?.code === 'IDEMPOTENCY_CONFLICT'
          ) {
            pendingIdempotencyRef.current = null;
          }
          throw new Error(
            errBody?.error || 'Unable to process your response. Please retry.',
          );
        }

        const data = (await response.json()) as TutorRespondResponse;
        if (controller.signal.aborted) return false;
        pendingIdempotencyRef.current = null;
        setRunState(data.state);
        setSessionToken(data.token);
        setLatestTelemetry(data.telemetry);
        return true;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return false;
        }
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Network error communicating with the tutor. Please retry.',
        );
        return false;
      } finally {
        if (respondAbortRef.current === controller) {
          setIsSubmitting(false);
        }
      }
    },
    [language, runState, sessionToken],
  );

  const handleSubmitAttempt = useCallback(
    (message: string) => sendTutorAction(message, 'submit'),
    [sendTutorAction],
  );

  const handleShowSolution = useCallback(async () => {
    await sendTutorAction('', 'show_solution');
  }, [sendTutorAction]);

  const activeProblem = runState?.activeProblem ?? selectedProblem;

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#F7F8F5] text-[#0F172A] lg:flex lg:h-screen lg:flex-col lg:overflow-hidden">
        <TopBar
          state={runState}
          language={language}
          inspectorOpen={inspectorOpen}
          inspectorButtonRef={inspectorButtonRef}
          isStarting={isStarting}
          isSubmitting={isSubmitting}
          onChangeLanguage={setLanguage}
          onToggleInspector={() => setInspectorOpen((prev) => !prev)}
          onStartNewRun={() => void startNewRun()}
        />

        <main className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 lg:h-[calc(100vh-4rem)] lg:overflow-hidden lg:px-8 lg:py-5">
          <h1 className="sr-only">
            Teach, Don&apos;t Tell — Interactive Binary Search Socratic Tutor
          </h1>
          <div className="grid grid-cols-1 gap-6 lg:h-full lg:min-h-0 lg:grid-cols-12">
            <div className="lg:col-span-5 lg:h-full lg:min-h-0">
              <ConceptPanel
                key={runState?.runId ?? activeProblem.id}
                conceptCard={BINARY_SEARCH_CONCEPT_CARD}
                activeProblem={activeProblem}
                availableProblems={availableProblems}
                summary={runState?.summary ?? null}
                isActive={runState?.status !== 'completed'}
                isBusy={isStarting || isSubmitting}
                onSelectProblem={(p) => void handleSelectProblem(p)}
                onDeleteCustomProblem={(id) => void handleDeleteCustomProblem(id)}
                onOpenAddModal={() => setAddModalOpen(true)}
                onResetToOfficial={() => void handleResetToOfficial()}
              />
            </div>

            <div className="lg:col-span-7 lg:h-full lg:min-h-0">
              <TutorWorkspace
                key={runState?.runId ?? 'initial'}
                activeProblem={activeProblem}
                state={runState}
                language={language}
                isStarting={isStarting}
                isSubmitting={isSubmitting}
                focusInputTrigger={focusInputTrigger}
                errorMessage={errorMessage}
                sessionInvalidated={sessionInvalidated}
                aiConfigured={aiConfigured}
                onDismissError={() => setErrorMessage(null)}
                onSubmitAttempt={handleSubmitAttempt}
                onShowSolution={handleShowSolution}
                onStartNewRun={() => startNewRun()}
                onSummaryCopied={() => showToast('Summary copied')}
              />
            </div>
          </div>
        </main>

        <AddProblemModal
          open={addModalOpen}
          onClose={() => setAddModalOpen(false)}
          onCreateProblem={handleCreateCustomProblem}
        />

        <TelemetryDrawer
          open={inspectorOpen}
          telemetry={latestTelemetry}
          state={runState}
          returnFocusRef={inspectorButtonRef}
          onClose={() => setInspectorOpen(false)}
        />

        {/* Lightweight Toast Notification */}
        <div
          aria-live="polite"
          aria-atomic="true"
          className="pointer-events-none fixed bottom-5 left-1/2 z-50 -translate-x-1/2"
        >
          <AnimatePresence>
            {toastMessage && (
              <motion.div
                role="status"
                initial={{ opacity: 0, y: 10, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.96 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className="inline-flex items-center gap-2 rounded-full border border-[#86EFAC] bg-[#FFFFFF] px-4 py-2 text-xs font-semibold text-[#0F172A] shadow-lg"
              >
                <CheckCircle2
                  className="h-3.5 w-3.5 text-[#15803D]"
                  aria-hidden="true"
                />
                <span>{toastMessage}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </MotionConfig>
  );
}
