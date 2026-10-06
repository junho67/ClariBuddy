const MATCH_TOLERANCE_CENTS = 50; // half a semitone either way

export function centsOff(frequencyHz: number, targetHz: number): number {
  return 1200 * Math.log2(frequencyHz / targetHz);
}

export function isPitchMatch(frequencyHz: number, targetHz: number): boolean {
  return Math.abs(centsOff(frequencyHz, targetHz)) <= MATCH_TOLERANCE_CENTS;
}
