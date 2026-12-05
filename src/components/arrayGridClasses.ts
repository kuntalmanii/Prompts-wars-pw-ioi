/**
 * Responsive CSS grid columns for sorted Binary Search array tiles (1-15 elements).
 */
export function getArrayGridClasses(length: number): string {
  if (length <= 5) return 'grid-cols-5';
  if (length <= 9) return 'grid-cols-5 sm:grid-cols-9';
  return 'grid-cols-5 sm:grid-cols-8';
}
