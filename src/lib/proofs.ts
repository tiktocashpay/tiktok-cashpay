export const PURGED_PROOF_PREFIX = 'purged:';

export function isProofPurged(path: string | null | undefined): boolean {
  return Boolean(path?.startsWith(PURGED_PROOF_PREFIX));
}

export function proofFileName(path: string | null | undefined): string {
  if (!path) return '';
  return path.replace(PURGED_PROOF_PREFIX, '').split('/').pop() ?? '';
}

export function proofStatusLabel(
  path: string | null | undefined,
  labels = { missing: 'Não enviado', received: 'Recebido', purged: 'Eliminado após 3 dias' },
): string {
  if (isProofPurged(path)) return labels.purged;
  if (!path) return labels.missing;
  return labels.received;
}
