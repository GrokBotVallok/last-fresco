let used = false;

export function peekShot(): string | null {
  if (used || typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('shot');
}

export function takeShot(): string | null {
  const shot = peekShot();
  if (shot) used = true;
  return shot;
}

export function querySeed(): number {
  if (typeof window === 'undefined') return 1;
  const raw = new URLSearchParams(window.location.search).get('seed');
  if (raw == null || raw === '') return (Date.now() % 100000) >>> 0;
  const value = Number(raw);
  if (!Number.isFinite(value)) return 1;
  return value >>> 0;
}

export function debugFlag(name: string): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('debug') === '1' && params.get(name) === '1';
}
