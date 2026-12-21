// Decides if a person should double check what was read from a CV
// (poor scan, hidden text found, or no skills or job roles found).
// FEATURE: Decides when HR should check a CV by eye
export function needsReview(input: { ocrConfidence: number | string | null | undefined; flagged: boolean; skills?: unknown[] | null; roles?: unknown[] | null }) {
  const poorScan = input.ocrConfidence !== null && input.ocrConfidence !== undefined && Number(input.ocrConfidence) < 70;
  const nothingFound = !input.skills?.length && !input.roles?.length;

  return input.flagged || poorScan || nothingFound;
}
