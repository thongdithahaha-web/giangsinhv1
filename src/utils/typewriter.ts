export interface TypewriterState {
  visibleLines: string[];
  visibleSignature: string;
  activeLineIndex: number | null;
  typingSignature: boolean;
  isComplete: boolean;
  totalChars: number;
}

/**
 * Slices multi-line Vietnamese letter content and signature by code-point count
 * so accented characters render cleanly without splitting.
 */
export function computeTypewriterState(
  lines: string[],
  signature: string,
  visibleChars: number,
): TypewriterState {
  const lineChars = lines.map((line) => Array.from(line));
  const sigChars = Array.from(signature);
  const totalChars =
    lineChars.reduce((sum, arr) => sum + arr.length, 0) + sigChars.length;

  const clamped = Math.max(0, Math.min(Math.floor(visibleChars), totalChars));
  let remaining = clamped;

  const visibleLines: string[] = [];
  let activeLineIndex: number | null = null;

  for (let i = 0; i < lineChars.length; i++) {
    const chars = lineChars[i];
    if (remaining <= 0) {
      visibleLines.push('');
      continue;
    }

    if (remaining >= chars.length) {
      visibleLines.push(lines[i]);
      remaining -= chars.length;
    } else {
      visibleLines.push(chars.slice(0, remaining).join(''));
      activeLineIndex = i;
      remaining = 0;
    }
  }

  let visibleSignature = '';
  let typingSignature = false;

  if (clamped >= totalChars) {
    visibleSignature = signature;
  } else if (remaining > 0) {
    visibleSignature = sigChars.slice(0, remaining).join('');
    typingSignature = true;
  } else if (activeLineIndex === null && clamped < totalChars) {
    // Cursor sits at start of next unwritten line or signature
    const firstEmptyIdx = visibleLines.findIndex((l, idx) => l.length < lineChars[idx].length);
    if (firstEmptyIdx !== -1) {
      activeLineIndex = firstEmptyIdx;
    } else {
      typingSignature = true;
    }
  }

  return {
    visibleLines,
    visibleSignature,
    activeLineIndex,
    typingSignature,
    isComplete: clamped >= totalChars,
    totalChars,
  };
}

/**
 * Returns natural delay (ms) after typing the given character for lifelike handwriting cadence.
 */
export function getCharDelayMs(char: string): number {
  if (char === '.' || char === '!' || char === '?') return 140;
  if (char === ',' || char === ';' || char === ':') return 85;
  if (char === ' ') return 22;
  return 32;
}
