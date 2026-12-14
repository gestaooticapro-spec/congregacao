'use client'

import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabaseClient'
import { useAuth } from '@/contexts/AuthProvider'
import { toast } from 'react-hot-toast'
import {
    Users,
    CheckCircle2,
    XCircle,
    Shield,
    Clock,
    RotateCcw,
    Unlock
} from 'lucide-react'
import { format, startOfMonth, subMonths } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Database } from '@/types/database.types'
import { useSearchParams } from 'next/navigation'
import { Suspense } from 'react'
import PageHeader from '@/components/PageHeader'
import MonthSelect from '@/components/MonthSelect'

type Membro = Database['public']['Tables']['membros']['Row']
type Relatorio = Database['public']['Tables']['relatorios_servico']['Row']

interface RelatorioView {
    membro: Membro
    relatorio: Relatorio | null
}

const getMonthOptions = () => {
    const now = new Date()

    return Array.from({ length: 6 }, (_, i) => {
        const month = startOfMonth(subMonths(now, i))
        return {
            value: format(month, 'yyyy-MM-dd'),
            label: format(month, 'MMMM yyyy', { locale: ptBR })
        }
    })
}

function RelatoriosGrupoContent() {
    const { user, hasRole } = useAuth()
    const searchParams = useSearchParams()
    const queryMes = searchParams.get('mes')
    const queryGrupoId = searchParams.get('grupo_id')

    // Somente a secretaria (Admin/Coordenador/Secretário) pode liberar reenvio de relatório.
    const podeLiberarReenvio = hasRole(['ADMIN', 'COORDENADOR', 'SECRETARIO'])

    const [isLoading, setIsLoading] = useState(true)
    const [meses] = useState(getMonthOptions())
    const [mes, setMes] = useState(queryMes || meses[1]?.value || meses[0].value)
    const [membrosGrupo, setMembrosGrupo] = useState<RelatorioView[]>([])
    const [nomeGrupo, setNomeGrupo] = useState('')
    const [liberandoReenvioId, setLiberandoReenvioId] = useState<string | null>(null)

    // Estado do Modal
    const [membroEditando, setMembroEditando] = useState<RelatorioView | null>(null)
    const [isSaving, setIsSaving] = useState(false)
    const [formRelatorio, setFormRelatorio] = useState({
        participou: true,
        estudos: 0,
        horas: 0,
        horas_abono: 0,
        is_pioneiro_auxiliar: false
    })

    const getQualificacaoDoRelatorio = (membro: Membro, relatorio: Relatorio | null) =>
        relatorio?.qualificacao_no_relatorio
        ?? (membro.is_pioneiro
            ? 'PIONEIRO_REGULAR'
            : relatorio?.is_pioneiro_auxiliar
                ? 'PIONEIRO_AUXILIAR'
                : 'PUBLICADOR')

    const handleOpenModal = (view: RelatorioView) => {
        setMembroEditando(view)
        setFormRelatorio({
            participou: view.relatorio ? (view.relatorio.trabalhou ?? true) : true,
            estudos: view.relatorio?.estudos || 0,
            horas: view.relatorio?.horas || 0,
            horas_abono: view.relatorio?.horas_abono || 0,
            is_pioneiro_auxiliar: view.relatorio?.is_pioneiro_auxiliar || false
        })
    }

    const handleSaveRelatorio = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!membroEditando) return

        setIsSaving(true)
        try {
            const qualificacaoExistente = membroEditando.relatorio?.qualificacao_no_relatorio
            const isPioneiroRegular = qualificacaoExistente === 'PIONEIRO_REGULAR'
                || (!qualificacaoExistente && membroEditando.membro.is_pioneiro)
            const isAuxiliar = formRelatorio.is_pioneiro_auxiliar
            const isPioneiro = isPioneiroRegular || isAuxiliar
            const qualificacaoNoRelatorio = isPioneiroRegular
                ? 'PIONEIRO_REGULAR'
                : isAuxiliar
                    ? 'PIONEIRO_AUXILIAR'
                    : 'PUBLICADOR'

            const payload = {
                membro_id: membroEditando.membro.id,
                mes: mes,
                trabalhou: formRelatorio.participou,
                estudos: formRelatorio.estudos,
                horas: isPioneiro ? formRelatorio.horas : (formRelatorio.horas > 0 ? formRelatorio.horas : null),
                horas_abono: isPioneiro ? formRelatorio.horas_abono : null,
                is_pioneiro_auxiliar: isAuxiliar
            }

            if (membroEditando.relatorio?.id) {
                const { error } = await supabase
                    .from('relatorios_servico')
                    .update(payload)
                    .eq('id', membroEditando.relatorio.id)
                if (error) throw error
            } else {
                const { error } = await supabase
                    .from('relatorios_servico')
                    .insert([{
                        ...payload,
                        qualificacao_no_relatorio: qualificacaoNoRelatorio,
                        membro_ativo_no_relatorio: true
                    }])
                if (error) throw error
                
                // Tenta pegar o ID gerado se for um insert
                const { data: newRel } = await supabase
                    .from('relatorios_servico')
                    .select('*')
                    .eq('membro_id', payload.membro_id)
                    .eq('mes', payload.mes)
                    .maybeSingle()
                    
                if (newRel) {
                    (payload as any).id = newRel.id
                }
            }

            toast.success('Relatório salvo com sucesso!')
            setMembroEditando(null)
            
            // Update local state without reload
            setMembrosGrupo(prev => prev.map(m => {
                if (m.membro.id === membroEditando.membro.id) {
                    return {
                        ...m,
                        relatorio: {
                            ...m.relatorio,
                            ...payload,
                            qualificacao_no_relatorio: membroEditando.relatorio?.qualificacao_no_relatorio || qualificacaoNoRelatorio,
                            membro_ativo_no_relatorio: membroEditando.relatorio?.membro_ativo_no_relatorio ?? true,
                            reenvio_permitido: m.relatorio?.reenvio_permitido ?? false,
                            id: membroEditando.relatorio?.id || (payload as any).id || 'temp-id'
                        } as Relatorio
                    }
                }
                return m
            }))
        } catch (error) {
            console.error(error)
            toast.error('Erro ao salvar o relatório.')
        } finally {
            setIsSaving(false)
        }
    }

    // Libera para o irmão reenviar/corrigir o relatório já entregue deste mês.
    const handlePermitirReenvio = async (view: RelatorioView) => {
        if (!view.relatorio?.id) return

        setLiberandoReenvioId(view.membro.id)
        try {
            const { error } = await supabase.rpc('permitir_reenvio_relatorio', {
                p_relatorio_id: view.relatorio.id
            })
            if (error) throw error

            setMembrosGrupo(prev => prev.map(m => {
                if (m.membro.id === view.membro.id && m.relatorio) {
                    return { ...m, relatorio: { ...m.relatorio, reenvio_permitido: true } }
                }
                return m
            }))
            const mesLabel = meses.find(m => m.value === mes)?.label
            toast.success(`Reenvio liberado para ${view.membro.nome_completo}. Ele já pode corrigir o relatório referente a ${mesLabel}.`)
        } catch (error) {
            console.error(error)
            toast.error('Erro ao liberar o reenvio do relatório.')
        } finally {
            setLiberandoReenvioId(null)
        }
    }

    const userId = user?.id

    // Se é admin, deve poder escolher o grupo. Por hora vamos fazer pro próprio grupo
    useEffect(() => {
        if (!userId) return

        const fetchDados = async () => {
            // Só mostra loading de tela inteira se for a primeira vez
            setIsLoading(membrosGrupo.length === 0)
            
            try {
                // Descobre de qual grupo o cara logado é dirigente (superintendente) ou ajudante
                // Por hora, vamos pegar os membros do MESMO grupo_id do usuário logado (Dirigente ou não)
                // O ideal é validar se ele é dirigente, mas para MVP vamos mostrar do próprio grupo_id

                const { data: logadoInfo } = await supabase
                    .from('membros')
                    .select('grupo_id')
                    .eq('user_id', userId)
                    .single()

                // Se houver query param, tenta usar ele. Senão, usa o do usuário logado.
                const grupoId = queryGrupoId || logadoInfo?.grupo_id

                if (!grupoId) {
                    toast.error('Você não pertence a um grupo de serviço e não selecionou nenhum grupo.')
                    setIsLoading(false)
                    return
                }

                // 1. Pegar info do Grupo
                const { data: grpData } = await supabase
                    .from('grupos_servico')
                    .select('nome')
                    .eq('id', grupoId)
                    .single()

                if (grpData) setNomeGrupo(grpData.nome)

                // 2. Pegar membros do grupo, inclusive os inativos para preservar relatórios carimbados.
                const { data: membros, error: erroMembros } = await supabase
                    .from('membros')
                    .select('*')
                    .eq('grupo_id', grupoId)
                    .order('nome_completo')

                if (erroMembros) throw erroMembros

                // 3. Pegar os relatórios ddesse mês
                const membroIds = membros?.map(m => m.id) || []

                const { data: rels } = await supabase
                    .from('relatorios_servico')
                    .select('*')
                    .in('membro_id', membroIds)
                    .eq('mes', mes)

                const viewData: RelatorioView[] = (membros || [])
                    .map(m => ({
                        membro: m,
                        relatorio: rels?.find(r => r.membro_id === m.id) || null
                    }))
                    .filter(({ membro, relatorio }) => membro.ativo || relatorio?.membro_ativo_no_relatorio === true)

                setMembrosGrupo(viewData)

            } catch (err) {
                console.error(err)
                toast.error('Erro ao carregar os dados.')
            } finally {
                setIsLoading(false)
            }
        }

        fetchDados()
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [userId, mes])

    if (isLoading && membrosGrupo.length === 0) return <div className="p-8 flex justify-center"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div></div>

    const entregues = membrosGrupo.filter(v => v.relatorio).length
    const total = membrosGrupo.length
    const pgs = Math.round((entregues / total) * 100) || 0

    const prEntregues = membrosGrupo.filter(v => v.relatorio && getQualificacaoDoRelatorio(v.membro, v.relatorio) === 'PIONEIRO_REGULAR').length
    const paEntregues = membrosGrupo.filter(v => v.relatorio && getQualificacaoDoRelatorio(v.membro, v.relatorio) === 'PIONEIRO_AUXILIAR').length
    const qualificacaoEditando = membroEditando
        ? getQualificacaoDoRelatorio(membroEditando.membro, membroEditando.relatorio)
        : 'PUBLICADOR'

    return (
        <div className="p-4 md:p-8 max-w-5xl mx-auto space-y-6">

            <PageHeader
                title={nomeGrupo ? `Relatório do Grupo do ${nomeGrupo}` : 'Relatório do Grupo'}
                subtitle="Acompanhe a entrega dos relatórios do seu grupo de serviço."
                backHref={queryGrupoId ? '/admin/relatorios-secretaria' : '/anciaos'}
                backLabel={queryGrupoId ? 'Relatórios' : 'Anciãos'}
                actions={
                    <MonthSelect
                        value={mes}
                        options={meses}
                        onChange={setMes}
                    />
                }
            />

            {/* Stats */}
            <div className="space-y-3">
                <div className="grid grid-cols-3 gap-3">
                    <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-sm">
                        <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Total</p>
                        <div className="flex items-end justify-between mt-1">
                            <span className="text-2xl font-bold text-gray-900 dark:text-white leading-none">{total}</span>
                            <Users className="w-4 h-4 text-blue-500 dark:text-blue-400 mb-0.5" />
                        </div>
                    </div>

                    <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-sm">
                        <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Pendentes</p>
                        <div className="flex items-end justify-between mt-1">
                            <span className="text-2xl font-bold text-gray-900 dark:text-white leading-none">{total - entregues}</span>
                            <XCircle className="w-4 h-4 text-red-500 dark:text-red-400 mb-0.5" />
                        </div>
                    </div>

                    <div className="bg-white dark:bg-slate-900 p-3 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-sm">
                        <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Pioneiros</p>
                        <div className="flex items-end gap-3 mt-1">
                            <div>
                                <span className="block text-lg font-bold text-amber-600 dark:text-amber-500 leading-none">{prEntregues}</span>
                                <span className="text-[9px] uppercase font-bold text-gray-400">Reg</span>
                            </div>
                            <div>
                                <span className="block text-lg font-bold text-blue-600 dark:text-blue-500 leading-none">{paEntregues}</span>
                                <span className="text-[9px] uppercase font-bold text-gray-400">Aux</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl border border-gray-100 dark:border-slate-800 shadow-sm">
                    <div className="flex justify-between items-start mb-3">
                        <div>
                            <p className="text-sm font-medium text-gray-500 dark:text-gray-400">Entregues</p>
                            <h3 className="text-3xl font-bold text-gray-900 dark:text-white mt-0.5">{entregues}</h3>
                        </div>
                        <div className="w-10 h-10 rounded-full bg-green-50 dark:bg-green-900/20 flex items-center justify-center text-green-600 dark:text-green-400">
                            <CheckCircle2 className="w-5 h-5" />
                        </div>
                    </div>
                    <div className="w-full bg-gray-100 dark:bg-slate-800 rounded-full h-1.5">
                        <div className="bg-green-500 h-1.5 rounded-full transition-all duration-500" style={{ width: `${pgs}%` }}></div>
                    </div>
                    <p className="mt-3 text-xs sm:text-sm text-gray-500 dark:text-gray-400 leading-relaxed">
                        Clique no membro que não entregou o relatório pelo programa para você mesmo lançar.
                    </p>
                </div>
            </div>

            {/* Lista de Membros */}
            <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-800 overflow-hidden">
                <div className="md:hidden divide-y divide-gray-100 dark:divide-slate-800">
                    {membrosGrupo.map(({ membro, relatorio }) => {
                        const qualificacao = getQualificacaoDoRelatorio(membro, relatorio)
                        return (
                            <div
                                key={membro.id}
                                className="flex items-center gap-2 p-4 hover:bg-gray-50/50 dark:hover:bg-slate-800/20 transition-colors"
                            >
                                <button
                                    type="button"
                                    onClick={() => handleOpenModal({ membro, relatorio })}
                                    className="min-w-0 flex-1 text-left"
                                >
                                    <div className="flex items-start gap-3">
                                        <div className="w-8 h-8 shrink-0 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center text-gray-500 text-sm font-medium">
                                            {membro.nome_completo.charAt(0)}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-start justify-between gap-2">
                                                <p className="font-medium text-gray-900 dark:text-white leading-tight break-words">
                                                    {membro.nome_completo}
                                                </p>
                                                <span className="shrink-0 font-mono text-[11px] font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 px-2 py-0.5 rounded-md border border-blue-100 dark:border-blue-800/50">
                                                    {membro.pin || '----'}
                                                </span>
                                            </div>
                                            <div className="flex flex-wrap gap-1.5 mt-2">
                                                {relatorio ? (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-green-50 dark:bg-green-900/10 text-green-700 dark:text-green-400">
                                                        <CheckCircle2 className="w-3 h-3" /> Entregue
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-gray-400">
                                                        <Clock className="w-3 h-3" /> Pendente
                                                    </span>
                                                )}
                                                {qualificacao === 'PIONEIRO_REGULAR' && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400">
                                                        Pioneiro Regular
                                                    </span>
                                                )}
                                                {qualificacao === 'PIONEIRO_AUXILIAR' && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400">
                                                        Pioneiro Auxiliar
                                                    </span>
                                                )}
                                                {relatorio && qualificacao !== 'PUBLICADOR' && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                                        {relatorio.horas || 0}h
                                                    </span>
                                                )}
                                                {relatorio && qualificacao !== 'PUBLICADOR' && (relatorio.horas_abono || 0) > 0 && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-purple-50 dark:bg-purple-900/20 text-purple-700 dark:text-purple-400">
                                                        Abono {relatorio.horas_abono}
                                                    </span>
                                                )}
                                                {relatorio && (relatorio.estudos || 0) > 0 && (
                                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                                        {relatorio.estudos} est.
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </button>
                                {podeLiberarReenvio && relatorio && (
                                    <div className="flex shrink-0 items-center">
                                        {relatorio.reenvio_permitido ? (
                                            <span
                                                className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-medium text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-400"
                                                title="Reenvio liberado: o irmão pode corrigir o relatório deste mês"
                                            >
                                                <Unlock className="w-3 h-3" /> Liberado
                                            </span>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => handlePermitirReenvio({ membro, relatorio })}
                                                disabled={liberandoReenvioId === membro.id}
                                                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1.5 text-[10px] font-medium text-blue-700 transition-colors hover:bg-blue-100 disabled:opacity-50 dark:border-blue-900/50 dark:bg-blue-900/20 dark:text-blue-400 dark:hover:bg-blue-900/40"
                                                title="Permitir reenviar relatório"
                                                aria-label={`Permitir que ${membro.nome_completo} reenvie o relatório`}
                                            >
                                                <RotateCcw className="w-3 h-3" />
                                                {liberandoReenvioId === membro.id ? 'Liberando...' : 'Reenvio'}
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        )
                    })}
                    {membrosGrupo.length === 0 && (
                        <div className="p-8 text-center text-gray-500 dark:text-gray-400">
                            Nenhum membro encontrado neste grupo.
                        </div>
                    )}
                </div>

                <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-gray-100 dark:border-slate-800 bg-gray-50/50 dark:bg-slate-800/30">
                                <th className="py-4 px-6 font-medium text-sm text-gray-500 dark:text-gray-400">Publicador</th>
                                <th className="py-4 px-6 font-medium text-sm text-gray-500 dark:text-gray-400 text-center">PIN</th>
                                <th className="py-4 px-6 font-medium text-sm text-gray-500 dark:text-gray-400">Status</th>
                                <th className="py-4 px-6 font-medium text-sm text-gray-500 dark:text-gray-400">Horas Reais</th>
                                <th className="py-4 px-6 font-medium text-sm text-gray-500 dark:text-gray-400 text-purple-600 dark:text-purple-400">Abono (LDC)</th>
                                <th className="py-4 px-6 font-medium text-sm text-gray-500 dark:text-gray-400">Estudos</th>
                                {podeLiberarReenvio && (
                                    <th className="py-4 px-6 font-medium text-sm text-gray-500 dark:text-gray-400 text-center">Reenvio</th>
                                )}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                            {membrosGrupo.map(({ membro, relatorio }) => (
                                <tr 
                                    key={membro.id} 
                                    onClick={() => handleOpenModal({ membro, relatorio })}
                                    className="hover:bg-gray-50/50 dark:hover:bg-slate-800/20 transition-colors cursor-pointer"
                                >
                                    <td className="py-4 px-6">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center text-gray-500 text-sm font-medium shadow-sm">
                                                {membro.nome_completo.charAt(0)}
                                            </div>
                                            <div>
                                                <p className="font-medium text-gray-900 dark:text-white">{membro.nome_completo}</p>
                                                <div className="flex items-center gap-2 mt-0.5">
                                                    {getQualificacaoDoRelatorio(membro, relatorio) === 'PIONEIRO_REGULAR' && (
                                                        <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400">
                                                            Pioneiro Regular
                                                        </span>
                                                    )}
                                                    {getQualificacaoDoRelatorio(membro, relatorio) === 'PIONEIRO_AUXILIAR' && (
                                                        <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400">
                                                            Pioneiro Auxiliar
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="py-4 px-6 text-center">
                                        <span className="font-mono font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 px-2.5 py-1 rounded-lg border border-blue-100 dark:border-blue-800/50">
                                            {membro.pin || '----'}
                                        </span>
                                    </td>
                                    <td className="py-4 px-6">
                                        {relatorio ? (
                                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-green-50 dark:bg-green-900/10 text-green-700 dark:text-green-400 border border-green-200 dark:border-green-800/30">
                                                <CheckCircle2 className="w-3.5 h-3.5" /> Entregue
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-gray-400">
                                                <Clock className="w-3.5 h-3.5" /> Pendente
                                            </span>
                                        )}
                                    </td>
                                    <td className="py-4 px-6 text-sm text-gray-600 dark:text-gray-300">
                                        {relatorio ? (
                                            // Se for normal, ver se trabalhou ou não
                                            (getQualificacaoDoRelatorio(membro, relatorio) !== 'PUBLICADOR')
                                                ? <span className="font-semibold text-gray-900 dark:text-white">{relatorio.horas || 0}</span>
                                                : (relatorio.trabalhou ? <CheckCircle2 className="w-4 h-4 text-green-500" /> : '-')
                                        ) : '-'}
                                    </td>
                                    <td className="py-4 px-6 text-sm text-purple-600 dark:text-purple-400 font-semibold">
                                        {(relatorio && getQualificacaoDoRelatorio(membro, relatorio) !== 'PUBLICADOR') ? (relatorio.horas_abono || 0) : '-'}
                                    </td>
                                    <td className="py-4 px-6 text-sm text-gray-600 dark:text-gray-300">
                                        {relatorio ? (
                                            <span className="font-semibold text-gray-900 dark:text-white">{relatorio.estudos || 0}</span>
                                        ) : '-'}
                                    </td>
                                    {podeLiberarReenvio && (
                                        <td className="py-4 px-6 text-center" onClick={e => e.stopPropagation()}>
                                            {relatorio ? (
                                                relatorio.reenvio_permitido ? (
                                                    <span
                                                        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-800/30 dark:bg-emerald-900/10 dark:text-emerald-400"
                                                        title="Reenvio liberado: o irmão pode corrigir o relatório deste mês"
                                                    >
                                                        <Unlock className="w-3.5 h-3.5" /> Liberado
                                                    </span>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => handlePermitirReenvio({ membro, relatorio })}
                                                        disabled={liberandoReenvioId === membro.id}
                                                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100 disabled:opacity-50 dark:border-blue-900/50 dark:bg-blue-900/20 dark:text-blue-400 dark:hover:bg-blue-900/40"
                                                        title="Permitir reenviar relatório"
                                                    >
                                                        <RotateCcw className="w-3.5 h-3.5" />
                                                        {liberandoReenvioId === membro.id ? 'Liberando...' : 'Permitir reenvio'}
                                                    </button>
                                                )
                                            ) : (
                                                <span className="text-gray-300 dark:text-slate-700">—</span>
                                            )}
                                        </td>
                                    )}
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    {membrosGrupo.length === 0 && (
                        <div className="p-8 text-center text-gray-500 dark:text-gray-400">
                            Nenhum membro encontrado neste grupo.
                        </div>
                    )}
                </div>
            </div>

            {/* Modal de Lançamento Local */}
            {membroEditando && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
                        <div className="flex justify-between items-start p-6 border-b border-gray-100 dark:border-slate-800">
                            <div>
                                <h3 className="text-xl font-bold text-gray-900 dark:text-white">Relatório de {membroEditando.membro.nome_completo}</h3>
                                <p className="text-sm font-medium text-blue-600 dark:text-blue-400 mt-1">
                                    Referente a <span className="capitalize">{meses.find(m => m.value === mes)?.label}</span>
                                </p>
                            </div>
                            <button onClick={() => setMembroEditando(null)} className="text-gray-400 hover:text-red-500 dark:hover:text-red-400 transition-colors p-1 rounded-full hover:bg-gray-100 dark:hover:bg-slate-800">
                                <XCircle className="w-6 h-6" />
                            </button>
                        </div>
                        <form onSubmit={handleSaveRelatorio} className="p-6 space-y-4">
                            {qualificacaoEditando !== 'PIONEIRO_REGULAR' && (
                                <label className="flex items-center gap-3 p-4 bg-blue-50/50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/50 rounded-xl cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors">
                                    <input 
                                        type="checkbox" 
                                        checked={formRelatorio.is_pioneiro_auxiliar}
                                        onChange={e => setFormRelatorio(prev => ({ ...prev, is_pioneiro_auxiliar: e.target.checked }))}
                                        className="w-5 h-5 rounded text-blue-600 focus:ring-blue-500 dark:bg-slate-800 border-gray-300 dark:border-slate-600"
                                    />
                                    <span className="font-medium text-blue-900 dark:text-blue-300">Pioneiro Auxiliar neste mês</span>
                                </label>
                            )}

                            <label className="flex items-center gap-3 p-4 bg-gray-50 dark:bg-slate-800 rounded-xl cursor-pointer hover:bg-gray-100 dark:hover:bg-slate-700 transition-colors border border-transparent dark:border-slate-700">
                                <input 
                                    type="checkbox" 
                                    checked={formRelatorio.participou}
                                    onChange={e => setFormRelatorio(prev => ({ ...prev, participou: e.target.checked }))}
                                    className="w-5 h-5 rounded text-blue-600 focus:ring-blue-500 dark:bg-slate-900 border-gray-300 dark:border-slate-600"
                                />
                                <span className="font-medium text-gray-700 dark:text-gray-300">Participou no Ministério</span>
                            </label>

                            {(qualificacaoEditando === 'PIONEIRO_REGULAR' || formRelatorio.is_pioneiro_auxiliar) && (
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Horas Reais</label>
                                        <input 
                                            type="number" 
                                            min="0"
                                            required
                                            value={formRelatorio.horas === null ? '' : formRelatorio.horas}
                                            onChange={e => setFormRelatorio(prev => ({ ...prev, horas: parseInt(e.target.value) || 0 }))}
                                            className="w-full p-3 bg-white dark:bg-slate-950 border border-gray-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
                                            placeholder="Ex: 50"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-purple-700 dark:text-purple-400 mb-1">Abono (LDC)</label>
                                        <input 
                                            type="number" 
                                            min="0"
                                            value={formRelatorio.horas_abono === null ? '' : formRelatorio.horas_abono}
                                            onChange={e => setFormRelatorio(prev => ({ ...prev, horas_abono: parseInt(e.target.value) || 0 }))}
                                            className="w-full p-3 bg-white dark:bg-slate-950 border border-purple-200 dark:border-purple-900/50 rounded-xl focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 outline-none transition-all text-purple-900 dark:text-purple-100 placeholder:text-purple-300"
                                            placeholder="Ex: 10"
                                        />
                                    </div>
                                </div>
                            )}

                            <div>
                                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Diferentes Estudos Bíblicos Dirigidos</label>
                                <input 
                                    type="number" 
                                    min="0"
                                    value={formRelatorio.estudos || ''}
                                    onChange={e => setFormRelatorio(prev => ({ ...prev, estudos: parseInt(e.target.value) || 0 }))}
                                    className="w-full p-3 bg-white dark:bg-slate-950 border border-gray-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"
                                    placeholder="Ex: 2"
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={isSaving}
                                className="w-full py-4 mt-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow-lg shadow-blue-600/20 disabled:opacity-50 transition-all"
                            >
                                {isSaving ? 'Salvando...' : 'Salvar Relatório'}
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    )
}

export default function RelatoriosGrupoPage() {
    return (
        <Suspense fallback={<div className="p-8 flex justify-center"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div></div>}>
            <RelatoriosGrupoContent />
        </Suspense>
    )
}
