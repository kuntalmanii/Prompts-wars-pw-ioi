import type { ReactNode } from 'react';

/**
 * Renders backtick-wrapped code tokens (e.g. `low`, `mid = floor((low + high) / 2)`)
 * as styled inline <code> pills rather than raw backtick characters.
 */
export function renderInlineCode(
  text: string,
  variant: 'default' | 'emerald' = 'default',
): ReactNode {
  const pillClassName =
    variant === 'emerald'
      ? 'rounded border border-[#BEF264] bg-[#FFFFFF]/90 px-1.5 py-0.5 font-mono text-[12px] font-medium text-[#14532D]'
      : 'rounded border border-[#E2E8F0] bg-[#F7F8F5] px-1.5 py-0.5 font-mono text-[12px] font-medium text-[#0F172A]';

  const segments = text.split(/(`[^`\n]+`)/g);
  return segments.map((segment, index) => {
    if (segment.startsWith('`') && segment.endsWith('`') && segment.length > 2) {
      return (
        <code key={index} className={pillClassName}>
          {segment.slice(1, -1)}
        </code>
      );
    }
    return segment;
  });
}

/**
 * Splits multi-line tutor/learner content into blocks while formatting
 * every backtick-wrapped expression as an inline <code> pill.
 */
export function renderFormattedBlocks(content: string): ReactNode {
  const lines = content.split('\n');
  return lines.map((line, lineIdx) => (
    <span key={lineIdx} className="block min-h-[1.25em]">
      {renderInlineCode(line)}
    </span>
  ));
}
