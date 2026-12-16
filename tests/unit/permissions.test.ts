import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  canConfigureDistribution,
  canFinance,
  canManageSite,
  canManageStoreStatus,
  canManageUsers,
  canModerate,
  canViewModeration,
  isAdmin,
  isStaff,
} from '../../src/lib/permissions.ts';
import type { Role } from '../../src/types.ts';

const roles = (list: Role[]) => list;

describe('permissões por papel', () => {
  it('distingue equipa de administração', () => {
    assert.equal(isStaff(roles(['finance'])), true);
    assert.equal(isAdmin(roles(['finance'])), false);
    assert.equal(isAdmin(roles(['admin'])), true);
    assert.equal(isStaff(roles([])), false);
  });

  it('financeiro não entra em moderação nem em configuração da plataforma', () => {
    const finance = roles(['finance']);
    assert.equal(canFinance(finance), true);
    assert.equal(canModerate(finance), false);
    assert.equal(canViewModeration(finance), false);
    assert.equal(canManageSite(finance), false);
    assert.equal(canManageUsers(finance), false);
    assert.equal(canConfigureDistribution(finance), false);
    assert.equal(canManageStoreStatus(finance), false);
  });

  it('suporte consulta moderação mas não decide', () => {
    const support = roles(['support']);
    assert.equal(canViewModeration(support), true);
    assert.equal(canModerate(support), false);
    assert.equal(canFinance(support), false);
  });

  it('moderador decide moderação mas não acede a finanças', () => {
    const moderator = roles(['moderator']);
    assert.equal(canViewModeration(moderator), true);
    assert.equal(canModerate(moderator), true);
    assert.equal(canFinance(moderator), false);
    assert.equal(canManageUsers(moderator), false);
  });

  it('administração acumula todas as permissões', () => {
    const admin = roles(['admin']);
    assert.equal(isAdmin(admin), true);
    assert.equal(canFinance(admin), true);
    assert.equal(canModerate(admin), true);
    assert.equal(canViewModeration(admin), true);
    assert.equal(canManageUsers(admin), true);
    assert.equal(canManageSite(admin), true);
    assert.equal(canConfigureDistribution(admin), true);
    assert.equal(canManageStoreStatus(admin), true);
  });
});
