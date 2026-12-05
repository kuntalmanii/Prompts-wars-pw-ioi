import { useEffect, type RefObject } from 'react';

interface DismissOptions {
  open: boolean;
  onDismiss: () => void;
  primaryRef: RefObject<HTMLElement | null>;
  secondaryRef?: RefObject<HTMLElement | null>;
  restoreFocusRef?: RefObject<HTMLElement | null>;
}

/**
 * Dismisses floating popovers/drawers cleanly on Escape (with optional focus return)
 * or pointer clicks outside primaryRef and secondaryRef.
 */
export function useDismissOnEscapeAndOutsideClick({
  open,
  onDismiss,
  primaryRef,
  secondaryRef,
  restoreFocusRef,
}: DismissOptions): void {
  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onDismiss();
        restoreFocusRef?.current?.focus();
      }
    }

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (
        primaryRef.current?.contains(target) ||
        secondaryRef?.current?.contains(target)
      ) {
        return;
      }
      onDismiss();
    }

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [open, onDismiss, primaryRef, secondaryRef, restoreFocusRef]);
}
