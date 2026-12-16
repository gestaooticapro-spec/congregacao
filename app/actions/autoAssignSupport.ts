'use server'

import { createClient } from '@supabase/supabase-js'
import { Database } from '@/types/database.types'
import { createClient as createServerSupabase } from '@/lib/supabase/server'
import { isCivilWeekend } from '@/lib/civilDate'
import { SUPPORT_ROLES } from '@/lib/supportRoles'

const supabase = createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function generateSupportAssignments(date: string, currentAssignments: Record<string, string>) {
    try {
        const sessionSupabase = await createServerSupabase()
        const { data: { user } } = await sessionSupabase.auth.getUser()
        if (!user) return { success: false, error: 'Sessão inválida.' }

        const { data: member } = await sessionSupabase
            .from('membros')
            .select('id, membro_perfis(perfil)')
            .eq('user_id', user.id)
            .maybeSingle()
        const userRoles = member?.membro_perfis?.map((item: any) => item.perfil) || []
        if (!userRoles.some(role => ['ADMIN', 'COORDENADOR', 'RQA'].includes(role))) {
            return { success: false, error: 'Sem permissão para gerar sugestões de apoio.' }
        }

        const [{ data: membros, error: membrosError }, { data: programacao, error: programacaoError }, { data: support, error: supportError }, { data: talks, error: talksError }, { data: awayTalks, error: campoError }, { data: history, error: historyError }, { data: ausencias, error: ausenciasError }] = await Promise.all([
            supabase.from('membros').select('*').eq('ativo', true),
            supabase.from('programacao_semanal').select('presidente_id, oracao_inicial_id, oracao_final_id, partes').eq('data_reuniao', date).maybeSingle(),
            supabase.from('designacoes_suporte').select('membro_id, data').lt('data', date),
            supabase.from('agenda_discursos_locais').select('orador_local_id').eq('data', date),
            supabase.from('agenda_discursos_fora').select('orador_id').eq('data', date),
            supabase.from('historico_designacoes').select('membro_id, data_reuniao').lt('data_reuniao', date),
            supabase.from('membro_ausencias').select('membro_id').lte('data_inicio', date).gte('data_fim', date),
        ])

        if (membrosError || programacaoError || supportError || talksError || campoError || historyError || ausenciasError || !membros) {
            throw new Error('Não foi possível carregar os dados para as sugestões.')
        }

        const blocked = new Set<string>()
        if (programacao) {
            ;[programacao.oracao_inicial_id, programacao.oracao_final_id].forEach(id => id && blocked.add(id))
            ;((programacao.partes as any[]) || []).forEach(part => {
                if (part.membro_id) blocked.add(part.membro_id)
                if (part.ajudante_id) blocked.add(part.ajudante_id)
            })
        }
        talks?.forEach(talk => talk.orador_local_id && blocked.add(talk.orador_local_id))
        awayTalks?.forEach(talk => talk.orador_id && blocked.add(talk.orador_id))
        Object.values(currentAssignments).forEach(id => id && blocked.add(id))
        ausencias?.forEach(ausencia => blocked.add(ausencia.membro_id))

        const lastAssignment: Record<string, string> = {}
        ;[...(support || []).map(item => ({ membro_id: item.membro_id, data: item.data })), ...(history || []).map(item => ({ membro_id: item.membro_id, data: item.data_reuniao }))]
            .filter(item => item.membro_id)
            .forEach(item => {
                if (!lastAssignment[item.membro_id!] || item.data > lastAssignment[item.membro_id!]) {
                    lastAssignment[item.membro_id!] = item.data
                }
            })

        const weekend = isCivilWeekend(date)
        const suggestions = { ...currentAssignments }
        if (programacao?.presidente_id) {
            if (weekend && !suggestions.PRESIDENTE && !blocked.has(programacao.presidente_id)) {
                suggestions.PRESIDENTE = programacao.presidente_id
            }
            blocked.add(programacao.presidente_id)
        }
        const validRoles = SUPPORT_ROLES.filter(role => weekend || (role.id !== 'PRESIDENTE' && role.id !== 'LEITOR_SENTINELA'))

        validRoles.forEach(role => {
            if (suggestions[role.id]) return
            const candidate = membros
                .filter(member => (member as any)[role.required] && !blocked.has(member.id))
                .sort((a, b) => (lastAssignment[a.id] || '1970-01-01').localeCompare(lastAssignment[b.id] || '1970-01-01'))[0]

            if (candidate) {
                suggestions[role.id] = candidate.id
                blocked.add(candidate.id)
            }
        })

        const unfilledRoles = validRoles
            .filter(role => !suggestions[role.id])
            .map(role => role.label)

        return { success: true, data: suggestions, unfilledRoles }
    } catch (error: any) {
        console.error('Erro ao gerar sugestões de apoio:', error)
        return { success: false, error: error.message || 'Erro ao gerar sugestões de apoio.' }
    }
}
