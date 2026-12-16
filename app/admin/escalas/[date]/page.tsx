'use client'

import { useState, useEffect, use, useRef } from 'react'
import { supabase } from '@/lib/supabaseClient'
import { Database } from '@/types/database.types'
import { useRouter } from 'next/navigation'
import { checkConflicts, conflictMessage } from '@/lib/conflictCheck'
import { generateSupportAssignments } from '@/app/actions/autoAssignSupport'
import { isCivilWeekend } from '@/lib/civilDate'
import { SUPPORT_ROLES as ROLES, supportRoleIdsForDate } from '@/lib/supportRoles'
import { toast } from 'react-hot-toast'

type Membro = Database['public']['Tables']['membros']['Row']
type DesignacaoSuporte = Database['public']['Tables']['designacoes_suporte']['Row']

export default function EscalaEditorPage({ params }: { params: Promise<{ date: string }> }) {
    const { date } = use(params)
    const router = useRouter()
    // A new scale must not inherit today's date, because that date may already
    // have a saved scale and could be overwritten accidentally.
    const dateParam = date === 'nova' ? '' : date

    const [selectedDate, setSelectedDate] = useState(dateParam)
    const selectedDateRef = useRef(dateParam)
    const [isNew, setIsNew] = useState(date === 'nova')

    const [loading, setLoading] = useState(date !== 'nova')
    const [saving, setSaving] = useState(false)
    const [generating, setGenerating] = useState(false)
    const [membros, setMembros] = useState<Membro[]>([])
    const [assignments, setAssignments] = useState<Record<string, string>>({})
    const [roleWarnings, setRoleWarnings] = useState<Record<string, string[]>>({})
    const conflictCheckSeqRef = useRef(0)

    const refreshRoleWarnings = async (targetDate: string, targetAssignments: Record<string, string>) => {
        const seq = ++conflictCheckSeqRef.current
        if (!targetDate) {
            setRoleWarnings({})
            return { warnings: {} as Record<string, string[]>, hadError: false }
        }

        const validRoleIds = new Set(supportRoleIdsForDate(targetDate))
        const activeEntries = Object.entries(targetAssignments).filter(
            ([role, membroId]) => validRoleIds.has(role as any) && Boolean(membroId)
        )

        let hadError = false
        const entries = await Promise.all(
            activeEntries.map(async ([role, membroId]) => {
                const allConflicts: string[] = []

                // 1. Local Conflict Check (Same Page)
                Object.entries(targetAssignments)
                    .filter(([existingRole, existingMemberId]) =>
                        validRoleIds.has(existingRole as any) &&
                        existingMemberId === membroId &&
                        existingRole !== role
                    )
                    .forEach(([existingRole]) => {
                        const roleLabel = ROLES.find(item => item.id === existingRole)?.label || existingRole
                        allConflicts.push(roleLabel)
                    })

                // 2. Database Conflict Check (Other Schedules)
                try {
                    const dbConflicts = await checkConflicts(targetDate, membroId, {
                        ignoreSupportRole: role,
                        ignoreProgramacaoTopLevelRole: role === 'PRESIDENTE' ? 'PRESIDENTE' : undefined,
                    })
                    allConflicts.push(...dbConflicts)
                } catch {
                    hadError = true
                }

                return [role, Array.from(new Set(allConflicts))] as const
            })
        )

        const nextWarnings: Record<string, string[]> = {}
        entries.forEach(([role, conflicts]) => {
            if (conflicts.length > 0) {
                nextWarnings[role] = conflicts
            }
        })

        if (seq === conflictCheckSeqRef.current && selectedDateRef.current === targetDate) {
            setRoleWarnings(nextWarnings)
        }

        return { warnings: nextWarnings, hadError }
    }

    useEffect(() => {
        selectedDateRef.current = selectedDate
        if (selectedDate) {
            fetchData(selectedDate)
        }
    }, [selectedDate])

    const fetchMembers = async () => {
        const { data: membData, error: membError } = await supabase
            .from('membros')
            .select('*')
            .order('nome_completo')

        if (membError) throw membError
        setMembros(membData || [])
    }

    const fetchData = async (date: string) => {
        setLoading(true)
        try {
            await fetchMembers()

            const { data: assignData, error: assignError } = await supabase
                .from('designacoes_suporte')
                .select('*')
                .eq('data', date)

            if (assignError) throw assignError

            const newAssignments: Record<string, string> = {}
            assignData?.forEach(a => {
                if (a.membro_id) {
                    newAssignments[a.funcao] = a.membro_id
                }
            })
            if (selectedDateRef.current === date) {
                setAssignments(newAssignments)
                void refreshRoleWarnings(date, newAssignments)
            }

        } catch (error: any) {
            console.error('Erro ao carregar dados:', error)
            if (selectedDateRef.current === date) {
                toast.error('Erro ao carregar dados: ' + (error.message || error))
            }
        } finally {
            if (selectedDateRef.current === date) {
                setLoading(false)
            }
        }
    }

    const handleDateChange = (nextDate: string) => {
        if (nextDate === selectedDate) return
        // Suggestions are valid only for the date used to generate them.
        // Clear them immediately so a previous date can never be saved by accident.
        conflictCheckSeqRef.current++
        setAssignments({})
        setRoleWarnings({})
        if (!nextDate) {
            setLoading(false)
            setSelectedDate('')
            return
        }
        setLoading(true)
        setSelectedDate(nextDate)
    }

    const handleAssignmentChange = async (role: string, membroId: string) => {
        const nextAssignments = {
            ...assignments,
            [role]: membroId
        }
        setAssignments(nextAssignments)

        const { warnings, hadError } = await refreshRoleWarnings(selectedDate, nextAssignments)
        if (!membroId) return

        const roleConflicts = warnings[role]
        if (roleConflicts && roleConflicts.length > 0) {
            const memberName = membros.find(member => member.id === membroId)?.nome_completo || 'Este irmão'
            toast(conflictMessage(memberName, roleConflicts), { icon: '⚠️', duration: 6000 })
        } else if (hadError) {
            toast('Não foi possível verificar os conflitos desta data. A seleção será mantida; revise manualmente.', { icon: '⚠️', duration: 5000 })
        }
    }

    const handleAutoSuggest = async () => {
        const targetDate = selectedDate
        if (!targetDate) {
            toast.error('Selecione uma data antes de gerar as sugestões.')
            return
        }

        setGenerating(true)
        try {
            const result = await generateSupportAssignments(targetDate, assignments)
            if (!result.success || !result.data) throw new Error(result.error)
            if (selectedDateRef.current !== targetDate) return

            setAssignments(result.data)
            void refreshRoleWarnings(targetDate, result.data)

            if (result.unfilledRoles && result.unfilledRoles.length > 0) {
                toast(
                    `Sugestões aplicadas. Sem membro livre (sem parte/ausência) para: ${result.unfilledRoles.join(', ')}. Você pode escolher manualmente se necessário.`,
                    { icon: '⚠️', duration: 7000 }
                )
            } else {
                toast.success('Sugestões aplicadas. Revise antes de salvar.')
            }
        } catch (error: any) {
            console.error('Erro ao gerar sugestões de apoio:', error)
            toast.error('Erro ao gerar sugestões: ' + (error.message || 'Tente novamente.'))
        } finally {
            setGenerating(false)
        }
    }

    const handleSave = async () => {
        if (!selectedDate) {
            toast.error('Selecione uma data.')
            return
        }
        setSaving(true)
        try {
            const isWknd = isCivilWeekend(selectedDate)
            const validRoles = ROLES.filter(role => (role.id !== 'PRESIDENTE' && role.id !== 'LEITOR_SENTINELA') || isWknd)

            // 1. Get programacao_id if exists for this date
            const { data: progData, error: progError } = await supabase
                .from('programacao_semanal')
                .select('id')
                .eq('data_reuniao', selectedDate)
                .maybeSingle()

            if (progError) throw progError

            const programacaoId = progData?.id || null

            // 2. Prepare upsert data
            const upsertData: any[] = []

            // Filter roles based on weekend logic
            validRoles.forEach(role => {
                const membroId = assignments[role.id]
                if (membroId) {
                    upsertData.push({
                        data: selectedDate,
                        programacao_id: programacaoId,
                        funcao: role.id,
                        membro_id: membroId
                    })
                }
            })

            // Salva tudo em uma unica transacao. Se qualquer linha falhar,
            // a escala anterior permanece intacta.
            const { error: saveError } = await supabase.rpc('salvar_designacoes_suporte', {
                p_data: selectedDate,
                p_programacao_id: programacaoId,
                p_designacoes: upsertData,
                p_presidente_id: isWknd ? assignments['PRESIDENTE'] || null : null,
            })

            if (saveError) throw saveError

            toast.success('Escala salva com sucesso!')
            router.push('/admin/escalas')
        } catch (error: any) {
            console.error('Erro ao salvar:', error)
            toast.error('Erro ao salvar: ' + (error.message || error))
        } finally {
            setSaving(false)
        }
    }

    const getQualifiedMembers = (roleRequired: string, currentMemberId?: string) => {
        return membros.filter(m => (m as any)[roleRequired] && (m.ativo !== false || m.id === currentMemberId))
    }

    if (loading && !isNew) return <div className="p-8">Carregando...</div>

    const isWknd = isCivilWeekend(selectedDate)

    return (
        <div className="max-w-3xl mx-auto p-8 pb-24">
            <div className="flex flex-wrap justify-between items-center gap-3 mb-8">
                <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
                    {isNew ? 'Nova Escala' : 'Editar Escala'}
                </h1>
                <button
                    type="button"
                    onClick={handleAutoSuggest}
                    disabled={generating || loading || !selectedDate}
                    className="px-4 py-2 border border-purple-300 text-purple-700 dark:border-purple-600 dark:text-purple-300 rounded-md hover:bg-purple-50 dark:hover:bg-purple-900/30 disabled:opacity-50 font-medium"
                >
                    {generating ? 'Gerando...' : '✨ Sugestão Automática'}
                </button>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6 mb-6">
                <div className="mb-6">
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        Data da Reunião
                    </label>
                    <input
                        type="date"
                        value={selectedDate}
                        onChange={(e) => handleDateChange(e.target.value)}
                        className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-800"
                    />
                    {!selectedDate && (
                        <p className="mt-1.5 text-xs text-gray-500 dark:text-gray-400">
                            Selecione a data da reunião para liberar as funções e a Sugestão Automática.
                        </p>
                    )}
                </div>

                <div className="space-y-4">
                    {ROLES.map(role => {
                        if ((role.id === 'PRESIDENTE' || role.id === 'LEITOR_SENTINELA') && !isWknd) return null
                        const warnings = roleWarnings[role.id] || []

                        return (
                            <div key={role.id}>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                                    {role.label}
                                </label>
                                <select
                                    value={assignments[role.id] || ''}
                                    onChange={(e) => handleAssignmentChange(role.id, e.target.value)}
                                    disabled={!selectedDate || loading || generating || saving}
                                    className={`w-full p-2 border rounded bg-white dark:bg-gray-800 disabled:opacity-50 ${
                                        warnings.length > 0
                                            ? 'border-amber-500 dark:border-amber-400'
                                            : 'border-gray-300 dark:border-gray-600'
                                    }`}
                                >
                                    <option value="">Selecione...</option>
                                    {getQualifiedMembers(role.required, assignments[role.id]).map(m => (
                                        <option key={m.id} value={m.id}>
                                            {m.nome_completo}
                                        </option>
                                    ))}
                                </select>
                                {warnings.length > 0 && (
                                    <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
                                        Aviso: este irmão já está escalado como {warnings.join(', ')} neste dia. A seleção manual será mantida; revise se essa combinação é adequada.
                                    </p>
                                )}
                            </div>
                        )
                    })}
                </div>
            </div>

            <div className="flex justify-end gap-4">
                <button
                    onClick={() => router.back()}
                    className="px-6 py-2 border border-gray-300 dark:border-gray-600 rounded-md text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800"
                >
                    Cancelar
                </button>
                <button
                    onClick={handleSave}
                    disabled={!selectedDate || saving || loading || generating}
                    className="px-8 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 font-medium shadow-lg"
                >
                    {saving ? 'Salvando...' : 'Salvar'}
                </button>
            </div>
        </div>
    )
}
