import type { AdminRiskOverview, FraudRiskLevel } from '../types';

export interface RiskAlert {
  code: string;
  label: string;
  severity: FraudRiskLevel;
}

export interface FraudRiskAssessment {
  score: number;
  level: FraudRiskLevel;
  alerts: RiskAlert[];
  entries_exits_ratio: number;
  pressure_ratio: number;
  estimated_cash_usd: number;
  runway_days: number | null;
}

const LEVELS: Record<FraudRiskLevel, number> = {
  low: 0,
  medium: 20,
  high: 45,
  critical: 75,
};

function levelFor(score: number): FraudRiskLevel {
  if (score >= LEVELS.critical) return 'critical';
  if (score >= LEVELS.high) return 'high';
  if (score >= LEVELS.medium) return 'medium';
  return 'low';
}

export function evaluateFraudRisk(input: AdminRiskOverview, taxaDesvio = 0.15): FraudRiskAssessment {
  const days = input.days ?? [];
  if (days.length === 0) {
    return {
      score: 0,
      level: 'low',
      alerts: [],
      entries_exits_ratio: 99,
      pressure_ratio: 99,
      estimated_cash_usd: input.reserve_balance_usd,
      runway_days: null,
    };
  }

  const hasActivity =
    days.some((day) => day.entries_usd > 0 || day.exits_usd > 0) ||
    input.entries_24h_usd > 0 ||
    input.exits_24h_usd > 0 ||
    input.pending_withdrawals_usd > 0;
  if (!hasActivity && input.reserve_balance_usd <= 0) {
    return {
      score: 0,
      level: 'low',
      alerts: [
        {
          code: 'SEM_DADOS',
          label: 'Ainda não há movimentos financeiros suficientes para calcular o risco.',
          severity: 'low',
        },
      ],
      entries_exits_ratio: 99,
      pressure_ratio: 99,
      estimated_cash_usd: 0,
      runway_days: null,
    };
  }

  const flows = days.map((day) => day.entries_usd * (1 - taxaDesvio) - day.exits_usd);
  const last = days[days.length - 1];
  const lastFlow = flows[flows.length - 1] ?? 0;
  const entriesExitsRatio = last.exits_usd > 0 ? last.entries_usd / last.exits_usd : 99;
  const pendingPressure = input.exits_24h_usd + input.pending_withdrawals_usd;
  const pressureRatio = pendingPressure > 0 ? input.entries_24h_usd / pendingPressure : 99;
  const peakNewUsers = Math.max(...days.map((day) => day.new_users));
  const alerts: RiskAlert[] = [];
  let score = 0;

  if (entriesExitsRatio < 1) {
    score += 45;
    alerts.push({ code: 'DEFICE_FLUXO', label: 'As saídas superam as entradas do último dia.', severity: 'critical' });
  } else if (entriesExitsRatio < 1.2) {
    score += 20;
    alerts.push({ code: 'ESTAGNACAO', label: 'Margem de liquidez muito apertada.', severity: 'high' });
  }

  if (peakNewUsers > 0 && last.new_users < peakNewUsers * 0.5) {
    score += 25;
    alerts.push({
      code: 'QUEDA_RECRUTAMENTO',
      label: 'Os novos utilizadores caíram mais de 50% face ao pico do período.',
      severity: 'high',
    });
  }

  if (last.unique_recipients >= 3) {
    score += 20;
    alerts.push({
      code: 'ROTATIVIDADE_CONTAS',
      label: 'Foram usadas várias contas de destino num único dia.',
      severity: 'high',
    });
  }

  const estimatedCash = input.reserve_balance_usd + lastFlow;
  let runwayDays: number | null = null;
  if (estimatedCash <= 0) {
    score = 100;
    alerts.push({ code: 'INSOLVENCIA', label: 'A reserva disponível está esgotada.', severity: 'critical' });
  } else {
    const recent = flows.slice(-3);
    const averageBurn = recent.reduce((sum, flow) => sum + flow, 0) / Math.max(recent.length, 1);
    if (averageBurn < 0) {
      runwayDays = Math.round((estimatedCash / Math.abs(averageBurn)) * 10) / 10;
      if (runwayDays <= 3) {
        score += 15;
        alerts.push({
          code: 'RUNWAY_CURTO',
          label: `A reserva cobre apenas ${runwayDays} dia(s) ao ritmo atual.`,
          severity: 'critical',
        });
      }
    }
  }

  if (input.pending_withdrawals_usd > input.reserve_balance_usd) {
    score += 30;
    alerts.push({
      code: 'PEDIDOS_ACIMA_DA_RESERVA',
      label: 'Os levantamentos pendentes já superam a reserva disponível.',
      severity: 'critical',
    });
  } else if (pressureRatio < 1.2) {
    score += 15;
    alerts.push({
      code: 'PRESSAO_SAIDAS',
      label: 'A pressão de saídas das últimas 24 horas está próxima das entradas.',
      severity: 'high',
    });
  }

  if (input.watchlist_hits > 0) {
    score += Math.min(40, 20 + input.watchlist_hits * 5);
    alerts.push({
      code: 'CONTA_VIGIADA',
      label: `${input.watchlist_hits} levantamento(s) usaram uma conta sob vigilância.`,
      severity: 'critical',
    });
  }

  if (input.suspicious_withdrawals > 0) {
    score += 15;
    alerts.push({
      code: 'LEVANTAMENTO_SUSPEITO',
      label: `${input.suspicious_withdrawals} levantamento(s) marcados como suspeitos.`,
      severity: 'high',
    });
  }

  const finalScore = Math.min(100, score);
  return {
    score: finalScore,
    level: levelFor(finalScore),
    alerts,
    entries_exits_ratio: Math.round(entriesExitsRatio * 100) / 100,
    pressure_ratio: Math.round(pressureRatio * 100) / 100,
    estimated_cash_usd: Math.round(estimatedCash * 100) / 100,
    runway_days: runwayDays,
  };
}

export const RISK_LEVEL_LABEL: Record<FraudRiskLevel, string> = {
  low: 'Baixo',
  medium: 'Moderado',
  high: 'Alto',
  critical: 'Crítico',
};

export const RISK_LEVEL_TONE: Record<FraudRiskLevel, 'success' | 'info' | 'warning' | 'danger'> = {
  low: 'success',
  medium: 'info',
  high: 'warning',
  critical: 'danger',
};
