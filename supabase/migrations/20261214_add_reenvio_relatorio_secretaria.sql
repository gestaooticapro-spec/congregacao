-- Liberação de reenvio de relatório pela secretaria.
-- Depois da primeira entrega, o relatório fica travado para o membro.
-- O secretário (ou admin/coordenador) pode liberar o reenvio para que o irmão
-- corrija os dados do mês (pioneiros corrigem horas, abono e estudos).

ALTER TABLE public.relatorios_servico
  ADD COLUMN IF NOT EXISTS reenvio_permitido BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN public.relatorios_servico.reenvio_permitido IS
  'Quando true, o membro pode reenviar o relatório deste mês corrigindo os dados. A liberação é consumida no reenvio.';

-- Libera o reenvio de um relatório entregue (Admin/Coordenador/Secretário).
CREATE OR REPLACE FUNCTION public.permitir_reenvio_relatorio(p_relatorio_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  IF NOT (public.has_role('ADMIN') OR public.has_role('COORDENADOR') OR public.has_role('SECRETARIO')) THEN
    RAISE EXCEPTION 'Apenas a secretaria pode liberar o reenvio do relatório';
  END IF;

  UPDATE public.relatorios_servico
  SET reenvio_permitido = true,
      atualizado_em = now()
  WHERE id = p_relatorio_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Relatório não encontrado';
  END IF;

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.permitir_reenvio_relatorio(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.permitir_reenvio_relatorio(UUID) TO authenticated;

-- Status do relatório do mês para a tela "Meu Relatório".
-- Retorna uma linha somente quando já existe relatório para o membro/mês,
-- incluindo os dados enviados (para pré-carregar a correção) e a flag de reenvio.
CREATE OR REPLACE FUNCTION public.status_relatorio_viamembro(
  p_membro_id UUID,
  p_mes DATE
)
RETURNS TABLE (
  enviado BOOLEAN,
  reenvio_permitido BOOLEAN,
  horas INTEGER,
  horas_abono INTEGER,
  estudos INTEGER,
  is_pioneiro_auxiliar BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
BEGIN
  RETURN QUERY
  SELECT
    TRUE,
    COALESCE(r.reenvio_permitido, false),
    r.horas,
    r.horas_abono,
    r.estudos,
    COALESCE(r.is_pioneiro_auxiliar, false)
  FROM public.relatorios_servico r
  WHERE r.membro_id = p_membro_id
    AND r.mes = p_mes;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.status_relatorio_viamembro(UUID, DATE) TO anon, authenticated;

-- Envio do relatório pelo membro: após a primeira entrega, só reenvia com
-- liberação da secretaria. O reenvio consome a liberação (volta para false).
CREATE OR REPLACE FUNCTION public.enviar_relatorio_viamembro(
  p_membro_id UUID,
  p_mes TEXT,
  p_horas INTEGER,
  p_estudos INTEGER,
  p_trabalhou BOOLEAN,
  p_is_pioneiro_auxiliar BOOLEAN,
  p_horas_abono INTEGER DEFAULT 0
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_membro_encontrado UUID;
  v_is_pioneiro_regular BOOLEAN;
  v_qualificacao TEXT;
  v_reenvio_permitido BOOLEAN;
BEGIN
  SELECT id, COALESCE(is_pioneiro, false) INTO v_membro_encontrado, v_is_pioneiro_regular
  FROM public.membros
  WHERE id = p_membro_id AND ativo = true;

  IF v_membro_encontrado IS NULL THEN
    RAISE EXCEPTION 'Membro inválido ou inativo';
  END IF;

  SELECT COALESCE(r.reenvio_permitido, false) INTO v_reenvio_permitido
  FROM public.relatorios_servico r
  WHERE r.membro_id = p_membro_id AND r.mes = p_mes::date;

  IF FOUND AND NOT v_reenvio_permitido THEN
    RAISE EXCEPTION 'Relatório já enviado. Peça ao secretário para liberar o reenvio.';
  END IF;

  v_qualificacao := CASE
    WHEN v_is_pioneiro_regular THEN 'PIONEIRO_REGULAR'
    WHEN p_is_pioneiro_auxiliar THEN 'PIONEIRO_AUXILIAR'
    ELSE 'PUBLICADOR'
  END;

  INSERT INTO public.relatorios_servico (
    membro_id, mes, horas, estudos, trabalhou, is_pioneiro_auxiliar, horas_abono, qualificacao_no_relatorio, membro_ativo_no_relatorio
  )
  VALUES (
    p_membro_id, p_mes::date, p_horas, p_estudos, p_trabalhou,
    p_is_pioneiro_auxiliar, p_horas_abono, v_qualificacao, true
  )
  ON CONFLICT (membro_id, mes)
  DO UPDATE SET
    horas = EXCLUDED.horas,
    estudos = EXCLUDED.estudos,
    trabalhou = EXCLUDED.trabalhou,
    is_pioneiro_auxiliar = EXCLUDED.is_pioneiro_auxiliar,
    horas_abono = EXCLUDED.horas_abono,
    reenvio_permitido = false,
    atualizado_em = now();

  RETURN true;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.enviar_relatorio_viamembro(UUID, TEXT, INTEGER, INTEGER, BOOLEAN, BOOLEAN, INTEGER) TO anon, authenticated;

-- Mesmo travamento para o envio via PIN.
CREATE OR REPLACE FUNCTION public.enviar_relatorio_viapin(
  p_pin TEXT,
  p_mes TEXT,
  p_horas INTEGER,
  p_estudos INTEGER,
  p_trabalhou BOOLEAN,
  p_is_pioneiro_auxiliar BOOLEAN,
  p_horas_abono INTEGER DEFAULT 0
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  v_membro_id UUID;
  v_is_pioneiro_regular BOOLEAN;
  v_qualificacao TEXT;
  v_reenvio_permitido BOOLEAN;
BEGIN
  SELECT id, COALESCE(is_pioneiro, false) INTO v_membro_id, v_is_pioneiro_regular
  FROM public.membros
  WHERE pin = p_pin AND ativo = true;

  IF v_membro_id IS NULL THEN
    RAISE EXCEPTION 'PIN inválido ou membro inativo';
  END IF;

  SELECT COALESCE(r.reenvio_permitido, false) INTO v_reenvio_permitido
  FROM public.relatorios_servico r
  WHERE r.membro_id = v_membro_id AND r.mes = p_mes::date;

  IF FOUND AND NOT v_reenvio_permitido THEN
    RAISE EXCEPTION 'Relatório já enviado. Peça ao secretário para liberar o reenvio.';
  END IF;

  v_qualificacao := CASE
    WHEN v_is_pioneiro_regular THEN 'PIONEIRO_REGULAR'
    WHEN p_is_pioneiro_auxiliar THEN 'PIONEIRO_AUXILIAR'
    ELSE 'PUBLICADOR'
  END;

  INSERT INTO public.relatorios_servico (
    membro_id, mes, horas, estudos, trabalhou, is_pioneiro_auxiliar, horas_abono, qualificacao_no_relatorio, membro_ativo_no_relatorio
  )
  VALUES (
    v_membro_id, p_mes::date, p_horas, p_estudos, p_trabalhou,
    p_is_pioneiro_auxiliar, p_horas_abono, v_qualificacao, true
  )
  ON CONFLICT (membro_id, mes)
  DO UPDATE SET
    horas = EXCLUDED.horas,
    estudos = EXCLUDED.estudos,
    trabalhou = EXCLUDED.trabalhou,
    is_pioneiro_auxiliar = EXCLUDED.is_pioneiro_auxiliar,
    horas_abono = EXCLUDED.horas_abono,
    reenvio_permitido = false,
    atualizado_em = now();

  RETURN true;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.enviar_relatorio_viapin(TEXT, TEXT, INTEGER, INTEGER, BOOLEAN, BOOLEAN, INTEGER) TO anon, authenticated;
