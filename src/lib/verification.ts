import type { Profile } from '../types';

export const ACCOUNT_VERIFICATION_MINUTES = 10;
export const ADVERTISER_VERIFICATION_MINUTES = 5;

const ACCOUNT_MS = ACCOUNT_VERIFICATION_MINUTES * 60 * 1000;
const ADVERTISER_MS = ADVERTISER_VERIFICATION_MINUTES * 60 * 1000;

export function accountVerificationUntil(user: Pick<Profile, 'created_at'>): Date {
  return new Date(new Date(user.created_at).getTime() + ACCOUNT_MS);
}

export function advertiserVerificationUntil(
  user: Pick<Profile, 'advertiser_verification_until'>,
): Date | null {
  return user.advertiser_verification_until ? new Date(user.advertiser_verification_until) : null;
}

export function secondsUntil(date: Date | null, now = Date.now()): number {
  if (!date) return 0;
  return Math.max(0, Math.ceil((date.getTime() - now) / 1000));
}

export function formatRemaining(seconds: number): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

export interface VerificationState {
  accountSeconds: number;
  advertiserSeconds: number;
  accountVerified: boolean;
  advertiserVerified: boolean;
}

export function verificationState(
  user: Pick<Profile, 'created_at' | 'advertiser_verification_until'> | null,
  now = Date.now(),
): VerificationState {
  if (!user) {
    return { accountSeconds: 0, advertiserSeconds: 0, accountVerified: true, advertiserVerified: true };
  }
  const accountSeconds = secondsUntil(accountVerificationUntil(user), now);
  const advertiserSeconds = secondsUntil(advertiserVerificationUntil(user), now);
  return {
    accountSeconds,
    advertiserSeconds,
    accountVerified: accountSeconds === 0,
    advertiserVerified: advertiserSeconds === 0,
  };
}

export function isAccountVerified(user: Profile | null): boolean {
  return verificationState(user).accountVerified;
}

export function isAdvertiserVerified(user: Profile | null): boolean {
  return verificationState(user).advertiserVerified;
}

export function advertiserVerificationStart(): string {
  return new Date(Date.now() + ADVERTISER_MS).toISOString();
}
