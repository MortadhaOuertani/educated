export const MAX_PROOF_BYTES = 5 * 1024 * 1024;

export const PROOF_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

/** Returns why the proof file is refused, or null when it is fine (same rules as the backend). */
export function proofProblem(file: File | null): string | null {
  if (!file) {
    return null;
  }
  if (!PROOF_TYPES.includes(file.type)) {
    return 'Le justificatif doit être un PDF, un JPG ou un PNG.';
  }
  if (file.size > MAX_PROOF_BYTES) {
    return 'Le justificatif ne doit pas dépasser 5 Mo.';
  }
  return null;
}
