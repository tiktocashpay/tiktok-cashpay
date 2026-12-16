import type { Role } from '../types';

export function isStaff(roles: readonly Role[]): boolean {
  return roles.length > 0;
}

export function isAdmin(roles: readonly Role[]): boolean {
  return roles.includes('admin');
}

export function canFinance(roles: readonly Role[]): boolean {
  return roles.includes('admin') || roles.includes('finance');
}

export function canModerate(roles: readonly Role[]): boolean {
  return roles.includes('admin') || roles.includes('moderator');
}

export function canViewModeration(roles: readonly Role[]): boolean {
  return canModerate(roles) || roles.includes('support');
}

export function canManageUsers(roles: readonly Role[]): boolean {
  return isAdmin(roles);
}

export function canManageSite(roles: readonly Role[]): boolean {
  return isAdmin(roles);
}

export function canConfigureDistribution(roles: readonly Role[]): boolean {
  return isAdmin(roles);
}

export function canManageStoreStatus(roles: readonly Role[]): boolean {
  return isAdmin(roles);
}

export function canViewDebts(roles: readonly Role[]): boolean {
  return canFinance(roles);
}

export function canViewSuspicions(roles: readonly Role[]): boolean {
  return canFinance(roles);
}
