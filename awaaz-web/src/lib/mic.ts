import type { LangPack } from './languages';

export function getBestAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
}

export function getAudioExtension(mimeType: string): string {
  const lower = String(mimeType || '').toLowerCase();
  if (lower.includes('mp4') || lower.includes('m4a')) return 'm4a';
  if (lower.includes('ogg')) return 'ogg';
  return 'webm';
}

export function describeMicError(err: unknown, pack: LangPack): string {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return pack.micInsecure;
  }
  const e = err as { name?: string; message?: string } | null;
  const name = e?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return pack.micBlocked;
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return pack.micNotFound;
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return pack.micInUse;
  }
  if (name === 'SecurityError') {
    return pack.micInsecure;
  }
  return e?.message ? `${pack.micBlocked} (${name || e.message})` : pack.micBlocked;
}
