import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { TutorLanguage } from '@/shared/types';

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly 0: { readonly transcript: string };
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

interface SpeechWindow extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

function getSpeechConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const w = window as SpeechWindow;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function getSpeechSupportSnapshot(): boolean {
  return getSpeechConstructor() !== null;
}

function getServerSpeechSupportSnapshot(): boolean {
  return false;
}

function subscribeNoop(): () => void {
  return () => {};
}

function teardownInstance(instance: SpeechRecognitionInstance | null): void {
  if (!instance) return;
  instance.onresult = null;
  instance.onerror = null;
  instance.onend = null;
  if (instance.abort) {
    instance.abort();
  } else {
    instance.stop();
  }
}

/**
 * Browser Web Speech dictation hook with safe abort cleanup on unmount or run completion.
 */
export function useSpeechDictation(options: {
  language: TutorLanguage;
  isCompleted: boolean;
  onTranscriptChunk: (cleanedText: string) => void;
}) {
  const { language, isCompleted, onTranscriptChunk } = options;

  const speechSupported = useSyncExternalStore(
    subscribeNoop,
    getSpeechSupportSnapshot,
    getServerSpeechSupportSnapshot,
  );
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const onTranscriptRef = useRef(onTranscriptChunk);

  useEffect(() => {
    onTranscriptRef.current = onTranscriptChunk;
  }, [onTranscriptChunk]);

  const stopDictation = useCallback(() => {
    teardownInstance(recognitionRef.current);
    recognitionRef.current = null;
    setIsListening(false);
  }, []);

  useEffect(() => {
    return () => {
      teardownInstance(recognitionRef.current);
      recognitionRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (isCompleted && recognitionRef.current) {
      teardownInstance(recognitionRef.current);
      recognitionRef.current = null;
    }
  }, [isCompleted]);

  const toggleDictation = useCallback(() => {
    if (isListening) {
      stopDictation();
      return;
    }

    const SpeechCtor = getSpeechConstructor();
    if (!SpeechCtor) return;

    try {
      const recognition = new SpeechCtor();
      recognition.continuous = true;
      recognition.interimResults = false;
      const speechLocaleMap: Record<TutorLanguage, string> = {
        en: 'en-US',
        hi: 'hi-IN',
        hinglish: 'en-IN',
        ml: 'ml-IN',
        ta: 'ta-IN',
      };
      recognition.lang = speechLocaleMap[language];

      recognition.onresult = (event) => {
        let chunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (result?.isFinal) {
            chunk += `${result[0]?.transcript ?? ''} `;
          }
        }
        const cleaned = chunk.trim();
        if (cleaned) {
          onTranscriptRef.current(cleaned);
        }
      };

      recognition.onerror = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognition.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      recognitionRef.current = null;
    }
  }, [isListening, language, stopDictation]);

  return {
    speechSupported,
    isListening,
    stopDictation,
    toggleDictation,
  };
}
