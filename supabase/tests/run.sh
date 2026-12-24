#!/usr/bin/env bash
# Executa o esquema TikTok CashPay num Postgres local (Docker) e corre o teste de fumo.
# Uso: bash supabase/tests/run.sh
# Em ambientes onde o Docker exige sudo: DOCKER="sudo docker" bash supabase/tests/run.sh
set -euo pipefail

DOCKER=${DOCKER:-docker}
CONTAINER=${CONTAINER:-tiktok-cashpay-sql-test}
ROOT=$(cd "$(dirname "$0")/../.." && pwd)

node "$ROOT/scripts/check_migrations.mjs"

cleanup() {
  $DOCKER rm -f "$CONTAINER" >/dev/null 2>&1 || true
}
trap cleanup EXIT

$DOCKER run -d --name "$CONTAINER" -e POSTGRES_PASSWORD=postgres postgres:16-alpine >/dev/null

for _ in $(seq 1 30); do
  if $DOCKER exec "$CONTAINER" pg_isready -U postgres >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

$DOCKER cp "$ROOT/supabase/tests/000_bootstrap.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/000_app_header.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/migrations/." "$CONTAINER":/tmp/migrations/
$DOCKER cp "$ROOT/supabase/tests/999_smoke.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/027_fluxos_financeiros.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/035_permissoes_papeis.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/037_catalogo_videos.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/043_publicidade_externa.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/054_validacao_video.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/055_tiktok_video.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/063_audit_hardening.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/064_audit_privileges.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/065_contas_moedas.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/066_p0_security.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/067_mfa_servidor.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/068_readiness_mfa.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/069_audit_hardening.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/070_comunidade_cupoes.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/071_participacao_declaracoes.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/073_participacao_config_beneficios.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/074_recompensa_por_view.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/075_confirmacao_email_desativada.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/076_urls_organizacao.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/077_endurecimento_rpc_anon.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/078_limite_taxa_distribuicao.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/080_politicas_negacao_explicita.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/083_modulo_risco_fraude.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/084_auditoria_acesso.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/085_preco_assistente.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/086_indices_distribuicao.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/089_banco_anuncios.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/090_video_tiktok_youtube_e_feed_pago.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/094_auditoria_assinatura.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/095_auditoria_conta_recebimento.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/096_auditoria_compra_pacotes.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/098_auditoria_pagamento_utilizador.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/099_auditoria_levantamentos.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/100_auditoria_relatorios_pagamentos.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/101_auditoria_conformidade_lojas.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/102_auditoria_fecho_ciclos.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/103_auditoria_funcoes_trigger.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/104_auditoria_pagamento_loja.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/105_auditoria_modelo_armazem.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/111_app_oficial.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/112_videos_home.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/113_modelo_empresa_cofres.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/114_validacao_video_youtube.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/121_auditoria_importador_ia.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/124_auditoria_importador_ia_seguranca.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/123_auditoria_preco_minimo_pacotes.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/125_auditoria_margem_pacotes.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/126_auditoria_preco_assistido_custo_bruto.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/127_auditoria_fuso_declaracao.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/128_auditoria_reserva_atomica.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/129_auditoria_limite_reprocessamento.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/130_concorrencia.sh" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/131_auditoria_identidade_audiencia.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/132_auditoria_configuracao_margem.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/133_auditoria_perfis_staff.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/134_ciclo_financeiro_completo.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/135_auditoria_recompensa_uid.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/136_aportes_capital_reserva.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/137_perfil_legal_empresa.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/138_auditoria_pontos_feed_afiliados.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/139_auditoria_feed_pago.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/140_auditoria_dados_bancarios.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/142_auditoria_comprovativos_cofres.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/143_modelo_loja_central.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/144_auditoria_economia_pacotes.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/145_auditoria_liquidacao_multi_moeda.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/146_auditoria_publicidade_externa.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/147_auditoria_contas_termos.sql" "$CONTAINER":/tmp/
$DOCKER cp "$ROOT/supabase/tests/148_auditoria_kyc_storage.sql" "$CONTAINER":/tmp/

$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/000_bootstrap.sql
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/000_app_header.sql

for path in $(find "$ROOT/supabase/migrations" -maxdepth 1 -name '*.sql' | sort); do
  file=$(basename "$path")
  echo "→ $file"
  $DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f "/tmp/migrations/$file"
done

# Os testes legados 027/134/135 validam o modo de dinheiro por visualização.
# O modo novo é testado em 138, que ativa points_model_enabled dentro da transação.
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -c "update public.finance_settings set points_model_enabled = false where id = 1"

echo "→ teste de fumo"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/999_smoke.sql

echo "→ teste financeiro 027"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/027_fluxos_financeiros.sql

echo "→ teste de papéis 035"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/035_permissoes_papeis.sql

echo "→ teste de vídeos 037"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/037_catalogo_videos.sql

echo "→ teste de publicidade externa 043"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/043_publicidade_externa.sql

echo "→ teste de validação de vídeo 054"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/054_validacao_video.sql

echo "→ teste de vídeo TikTok 055"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/055_tiktok_video.sql

echo "→ teste de endurecimento 063"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/063_audit_hardening.sql

echo "→ teste de privilégios 064"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/064_audit_privileges.sql

echo "→ teste de contas por moeda 065"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/065_contas_moedas.sql

echo "→ teste P0 de segurança 066"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/066_p0_security.sql

echo "→ teste MFA servidor 067"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/067_mfa_servidor.sql

echo "→ teste prontidão MFA 068"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/068_readiness_mfa.sql

echo "→ teste hardening auditoria 069"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/069_audit_hardening.sql

echo "→ teste comunidade e cupões 070"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/070_comunidade_cupoes.sql

echo "→ teste participação e declarações 071"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/071_participacao_declaracoes.sql

echo "→ teste configuração e bónus 073"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/073_participacao_config_beneficios.sql

echo "→ teste recompensa por view 074"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/074_recompensa_por_view.sql

echo "→ teste confirmação de email 075"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/075_confirmacao_email_desativada.sql

echo "→ teste URLs da organização 076"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/076_urls_organizacao.sql

echo "→ teste RPC anon 077"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/077_endurecimento_rpc_anon.sql

echo "→ teste limite de taxa 078"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/078_limite_taxa_distribuicao.sql

echo "→ teste políticas de negação 080"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/080_politicas_negacao_explicita.sql

echo "→ teste risco e fraude 083"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/083_modulo_risco_fraude.sql

echo "→ teste acesso à auditoria 084"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/084_auditoria_acesso.sql

echo "→ teste preço assistido 085"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/085_preco_assistente.sql

echo "→ teste índices de distribuição 086"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/086_indices_distribuicao.sql

echo "→ teste banco de anúncios 089"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/089_banco_anuncios.sql
echo "→ teste 090 vídeo/feed pago"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/090_video_tiktok_youtube_e_feed_pago.sql

echo "→ teste auditoria da assinatura 094"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/094_auditoria_assinatura.sql

echo "→ teste auditoria da conta de recebimento 095"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/095_auditoria_conta_recebimento.sql

echo "→ teste auditoria da compra de pacotes 096"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/096_auditoria_compra_pacotes.sql

echo "→ teste auditoria do pagamento a utilizador 098"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/098_auditoria_pagamento_utilizador.sql

echo "→ teste auditoria dos levantamentos 099"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/099_auditoria_levantamentos.sql

echo "→ teste auditoria dos relatórios de pagamentos 100"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/100_auditoria_relatorios_pagamentos.sql

echo "→ teste auditoria da conformidade das lojas 101"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/101_auditoria_conformidade_lojas.sql

echo "→ teste auditoria do fecho dos ciclos 102"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/102_auditoria_fecho_ciclos.sql

echo "→ teste privilégios das funções de trigger 103"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/103_auditoria_funcoes_trigger.sql

echo "→ teste privilégios do pagamento a utilizadores 104"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/104_auditoria_pagamento_loja.sql

echo "→ teste modelo do armazém 105"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/105_auditoria_modelo_armazem.sql

echo "→ teste app oficial 111"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/111_app_oficial.sql

echo "→ teste vídeos da home 112"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/112_videos_home.sql

echo "→ teste modelo empresa/cofres 113"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/113_modelo_empresa_cofres.sql

echo "→ teste validação YouTube ampliada 114"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/114_validacao_video_youtube.sql

echo "→ teste acesso ao importador IA 121"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/121_auditoria_importador_ia.sql

echo "→ teste segurança do importador IA 124"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/124_auditoria_importador_ia_seguranca.sql

echo "→ teste preço mínimo dos pacotes 123"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/123_auditoria_preco_minimo_pacotes.sql

echo "→ teste proteção de margem 125"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/125_auditoria_margem_pacotes.sql

echo "→ teste preço assistido 126"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/126_auditoria_preco_assistido_custo_bruto.sql

echo "→ teste fuso da declaração 127"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/127_auditoria_fuso_declaracao.sql

echo "→ teste reserva atómica 128"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/128_auditoria_reserva_atomica.sql

echo "→ teste limite de reprocessamento 129"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/129_auditoria_limite_reprocessamento.sql

echo "→ teste de concorrência 130"
$DOCKER exec "$CONTAINER" sh /tmp/130_concorrencia.sh

echo "→ teste identidade de audiência 131"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/131_auditoria_identidade_audiencia.sql

echo "→ teste política de margem 132"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/132_auditoria_configuracao_margem.sql

echo "→ teste perfis staff 133"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/133_auditoria_perfis_staff.sql

echo "→ teste ciclo financeiro 134"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/134_ciclo_financeiro_completo.sql

echo "→ teste recompensa UID 135"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/135_auditoria_recompensa_uid.sql

echo "→ teste aportes de capital 136"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/136_aportes_capital_reserva.sql

echo "→ teste perfil legal 137"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/137_perfil_legal_empresa.sql

echo "→ teste pontos/feed/afiliados 138"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/138_auditoria_pontos_feed_afiliados.sql

echo "→ teste feed pago 139"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/139_auditoria_feed_pago.sql

echo "→ teste dados bancários opcionais 140"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/140_auditoria_dados_bancarios.sql

echo "→ teste comprovativos/cofres 142"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/142_auditoria_comprovativos_cofres.sql

echo "→ teste modelo loja central 143"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/143_modelo_loja_central.sql

echo "→ teste economia dos pacotes 144"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/144_auditoria_economia_pacotes.sql

echo "→ teste liquidação multi-moeda 145"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/145_auditoria_liquidacao_multi_moeda.sql

echo "→ teste publicidade externa 146"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/146_auditoria_publicidade_externa.sql

echo "→ teste contas e termos 147"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/147_auditoria_contas_termos.sql

echo "→ teste KYC storage 148"
$DOCKER exec "$CONTAINER" psql -U postgres -q -v ON_ERROR_STOP=1 -f /tmp/148_auditoria_kyc_storage.sql
