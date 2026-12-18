import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { evaluateFraudRisk } from '../../src/lib/risk.ts';
import type { AdminRiskOverview, FraudRiskDay } from '../../src/types.ts';

function day(overrides: Partial<FraudRiskDay> = {}): FraudRiskDay {
  return {
    day: '2026-12-15',
    entries_usd: 1000,
    exits_usd: 100,
    new_users: 10,
    unique_recipients: 1,
    ...overrides,
  };
}

function overview(overrides: Partial<AdminRiskOverview> = {}): AdminRiskOverview {
  return {
    days: [day()],
    entries_24h_usd: 1000,
    exits_24h_usd: 100,
    pending_withdrawals_usd: 0,
    reserve_balance_usd: 5000,
    watchlist_hits: 0,
    suspicious_withdrawals: 0,
    active_watch_accounts: 0,
    generated_at: '2026-12-15T10:00:00Z',
    ...overrides,
  };
}

describe('motor de risco de fraude', () => {
  it('mantém um fluxo saudável em risco baixo', () => {
    const result = evaluateFraudRisk(overview());
    assert.equal(result.level, 'low');
    assert.equal(result.score, 0);
    assert.equal(result.entries_exits_ratio, 10);
    assert.equal(result.runway_days, null);
    assert.deepEqual(result.alerts, []);
  });

  it('não inventa insolvência quando ainda não há movimentos', () => {
    const result = evaluateFraudRisk(
      overview({
        days: [day({ entries_usd: 0, exits_usd: 0, new_users: 0, unique_recipients: 0 })],
        entries_24h_usd: 0,
        exits_24h_usd: 0,
        reserve_balance_usd: 0,
      }),
    );
    assert.equal(result.score, 0);
    assert.equal(result.level, 'low');
    assert.ok(result.alerts.some((alert) => alert.code === 'SEM_DADOS'));
  });

  it('marca défice e caixa negativo como crítico', () => {
    const result = evaluateFraudRisk(
      overview({
        days: [day({ entries_usd: 100, exits_usd: 200 })],
        entries_24h_usd: 100,
        exits_24h_usd: 200,
        reserve_balance_usd: 10,
      }),
    );
    assert.equal(result.score, 100);
    assert.equal(result.level, 'critical');
    assert.ok(result.alerts.some((alert) => alert.code === 'DEFICE_FLUXO'));
    assert.ok(result.alerts.some((alert) => alert.code === 'INSOLVENCIA'));
  });

  it('deteta queda de recrutamento acima de 50%', () => {
    const result = evaluateFraudRisk(
      overview({
        days: [day({ new_users: 100 }), day({ new_users: 20 })],
      }),
    );
    assert.equal(result.score, 25);
    assert.equal(result.level, 'medium');
    assert.ok(result.alerts.some((alert) => alert.code === 'QUEDA_RECRUTAMENTO'));
  });

  it('penaliza contas sob vigilância e levantamentos suspeitos', () => {
    const result = evaluateFraudRisk(
      overview({ watchlist_hits: 2, suspicious_withdrawals: 1 }),
    );
    assert.equal(result.score, 45);
    assert.equal(result.level, 'high');
    assert.ok(result.alerts.some((alert) => alert.code === 'CONTA_VIGIADA'));
    assert.ok(result.alerts.some((alert) => alert.code === 'LEVANTAMENTO_SUSPEITO'));
  });

  it('sinaliza pedidos pendentes acima da reserva', () => {
    const result = evaluateFraudRisk(
      overview({ pending_withdrawals_usd: 6000, reserve_balance_usd: 5000 }),
    );
    assert.equal(result.score, 30);
    assert.ok(result.alerts.some((alert) => alert.code === 'PEDIDOS_ACIMA_DA_RESERVA'));
  });

  it('calcula o runway quando a reserva está a cair', () => {
    const result = evaluateFraudRisk(
      overview({
        days: [day({ entries_usd: 100, exits_usd: 150 })],
        entries_24h_usd: 100,
        exits_24h_usd: 150,
        reserve_balance_usd: 200,
      }),
    );
    assert.equal(result.runway_days, 2.1);
    assert.ok(result.alerts.some((alert) => alert.code === 'RUNWAY_CURTO'));
  });
});
