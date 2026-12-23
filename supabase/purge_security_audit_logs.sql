-- ==============================================================================
-- Lúmen 3D — Retenção e Expurgo de Logs de Auditoria (Marco Civil Art. 15 + LGPD)
-- ==============================================================================
-- FINALIDADE:
-- - Marco Civil da Internet (Lei nº 12.965/2014, Art. 15): exige guarda mínima
--   de 6 meses dos registros de acesso a aplicações de internet.
-- - LGPD (Lei nº 13.709/2018): orienta minimização e eliminação/anonimização
--   após o término da finalidade ou prazo legal de retenção.
--
-- OPERAÇÃO:
-- - Execute MANUALMENTE (ou por agendamento explícito futuro, fora deste bloco)
--   conectado como role `postgres` via SQL Editor do Supabase ou DIRECT_URL.
-- - Este script possui trava explícita de guarda de 6 meses: qualquer tentativa
--   de alterar `v_retention_interval` para menos de 6 meses aborta com erro.
-- - Modo padrão abaixo: ANONIMIZA `ipAddress` e `userAgent` em registros com
--   mais de 6 meses, preservando a trilha estatística de eventos sem dados de rede.
--   Caso prefira EXCLUSÃO DEFINITIVA dos registros vencidos, troque o `UPDATE`
--   pelo `DELETE` comentado no bloco abaixo (mantendo a mesma trava de 6 meses).
-- ==============================================================================

BEGIN;

DO $$
DECLARE
  -- Prazo mínimo legal inegociável: 6 meses (Marco Civil Art. 15)
  v_min_legal_interval CONSTANT INTERVAL := INTERVAL '6 months';
  -- Ajuste somente para >= 6 months caso deseje retenção superior ao mínimo legal
  v_retention_interval CONSTANT INTERVAL := INTERVAL '6 months';
  v_now_utc            CONSTANT TIMESTAMP := (NOW() AT TIME ZONE 'UTC');
  v_min_legal_cutoff   CONSTANT TIMESTAMP := v_now_utc - v_min_legal_interval;
  v_effective_cutoff   CONSTANT TIMESTAMP := v_now_utc - v_retention_interval;
  v_affected_rows      INTEGER := 0;
BEGIN
  -- Trava explícita: impede executar expurgo/anonimização antes de completar 6 meses
  IF v_effective_cutoff > v_min_legal_cutoff THEN
    RAISE EXCEPTION
      'OPERACAO_BLOQUEADA: data de corte (%) viola a retencao minima legal de 6 meses (limite: %).',
      v_effective_cutoff,
      v_min_legal_cutoff;
  END IF;

  -- --------------------------------------------------------------------------
  -- MODO PADRÃO (SEGURO): Anonimiza IP e User-Agent de registros > 6 meses
  -- --------------------------------------------------------------------------
  UPDATE public."security_audit_logs"
  SET
    "ipAddress" = NULL,
    "userAgent" = NULL
  WHERE "createdAt" < v_effective_cutoff
    AND ("ipAddress" IS NOT NULL OR "userAgent" IS NOT NULL);

  GET DIAGNOSTICS v_affected_rows = ROW_COUNT;
  RAISE NOTICE 'Anonimizados % registros de security_audit_logs anteriores a % UTC.', v_affected_rows, v_effective_cutoff;

  -- --------------------------------------------------------------------------
  -- MODO ALTERNATIVO (OPCIONAL): Exclusão definitiva de registros > 6 meses
  -- Descomente abaixo e comente o UPDATE acima somente se desejar deletar linhas.
  -- --------------------------------------------------------------------------
  -- DELETE FROM public."security_audit_logs"
  -- WHERE "createdAt" < v_effective_cutoff;
  --
  -- GET DIAGNOSTICS v_affected_rows = ROW_COUNT;
  -- RAISE NOTICE 'Removidos % registros de security_audit_logs anteriores a % UTC.', v_affected_rows, v_effective_cutoff;
END $$;

COMMIT;
