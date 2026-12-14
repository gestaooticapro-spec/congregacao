'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { toast } from 'react-hot-toast'
import {
    FileText,
    Calendar,
    Clock,
    BookOpen,
    CheckCircle2,
    LogOut,
    User,
    Shield,
    Unlock
} from 'lucide-react'
import { format, startOfMonth, subMonths, parseISO } from 'date-fns'
import { membroSessaoEhPublicador } from '@/lib/membroSessao'
import { ptBR } from 'date-fns/locale'

interface SessaoMembro {
    id: string
    nome: string
    grupo_id: string
    is_pioneiro: boolean
    pin?: string
    timestamp: number
}

// Opções de meses (Atual e anterior)
const getMonthOptions = () => {
    const now = new Date()
    const currentMonth = startOfMonth(now)
    const prevMonth = startOfMonth(subMonths(now, 1))

    return [
        { value: format(prevMonth, 'yyyy-MM-dd'), label: format(prevMonth, 'MMMM yyyy', { locale: ptBR }) },
        { value: format(currentMonth, 'yyyy-MM-dd'), label: format(currentMonth, 'MMMM yyyy', { locale: ptBR }) }
    ]
}

export default function MeuRelatorioPage() {
    const router = useRouter()
    const [sessao, setSessao] = useState<SessaoMembro | null>(null)
    const [isLoading, setIsLoading] = useState(true)
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [meses] = useState(getMonthOptions())

    // Formulário
    const [mes, setMes] = useState(meses[0].value)
    const [horas, setHoras] = useState<string>('')
    const [horasAbono, setHorasAbono] = useState<string>('')
    const [estudos, setEstudos] = useState<string>('')
    const [isPioneiroAuxiliar, setIsPioneiroAuxiliar] = useState(false)
    const [relatorioEnviado, setRelatorioEnviado] = useState(false)
    const [reenvioPermitido, setReenvioPermitido] = useState(false)
    const avisoSemSessaoExibido = useRef(false)

    useEffect(() => {
        const stored = localStorage.getItem('membro_sessao')
        if (!stored) {
            if (!avisoSemSessaoExibido.current) {
                avisoSemSessaoExibido.current = true
                toast('Escolha seu nome na tela inicial pra mandar seu relatório.', {
                    id: 'meu-relatorio-sem-sessao',
                    icon: 'ℹ️',
                    duration: 5000
                })
            }
            router.replace('/')
            setIsLoading(false)
            return
        }

        const validateAndFetchDrafts = async () => {
            try {
                const parsed: SessaoMembro = JSON.parse(stored)
                if (!(await membroSessaoEhPublicador())) {
                    toast('O relatório fica disponível para quem está marcado como publicador.', {
                        id: 'meu-relatorio-sem-publicador',
                        icon: 'ℹ️',
                        duration: 5000,
                    })
                    router.replace('/')
                    return
                }
                setSessao(parsed)

                const { data: statusRelatorio, error: relatorioError } = await supabase.rpc('status_relatorio_viamembro', {
                    p_membro_id: parsed.id,
                    p_mes: mes
                })

                const status = statusRelatorio?.[0]
                const enviado = Boolean(status?.enviado)
                const liberado = enviado && Boolean(status?.reenvio_permitido)

                if (!relatorioError) {
                    setRelatorioEnviado(enviado)
                    setReenvioPermitido(liberado)
                }

                if (enviado && liberado && status) {
                    // Reenvio liberado pela secretaria: pré-carrega os dados já enviados
                    // para o irmão apenas corrigir o que precisa.
                    setHoras(status.horas != null ? String(status.horas) : '')
                    setHorasAbono(status.horas_abono != null ? String(status.horas_abono) : '')
                    setEstudos(status.estudos != null ? String(status.estudos) : '')
                    setIsPioneiroAuxiliar(Boolean(status.is_pioneiro_auxiliar))
                    toast('O secretário liberou o reenvio do seu relatório. Corrija os dados e envie novamente.', {
                        icon: '🔓',
                        duration: 5000
                    })
                    return
                }

                // 2. Fetch Logs from Pioneer Panel to use as draft
                if (parsed.is_pioneiro && !enviado) {
                    if (!parsed.pin) throw new Error('Sessão de pioneiro inválida.')
                    const startOfMonth = mes
                    const endOfMonth = format(new Date(new Date(mes).getFullYear(), new Date(mes).getMonth() + 1, 0), 'yyyy-MM-dd')
                    
                    const { data: logs, error: logsError } = await supabase.rpc('listar_logs_pioneiro', {
                        p_membro_id: parsed.id,
                        p_pin: parsed.pin,
                        p_data_inicio: startOfMonth,
                        p_data_fim: endOfMonth,
                    })
                    if (logsError) throw logsError

                    if (logs && logs.length > 0) {
                        let totalMin = 0
                        let abonoMin = 0
                        logs.forEach(l => {
                            if (l.categoria === 'LDC') abonoMin += (l.minutos || 0)
                            else totalMin += (l.minutos || 0)
                        })
                        
                        setHoras(Math.floor(totalMin / 60).toString())
                        setHorasAbono(Math.floor(abonoMin / 60).toString())
                        
                        if (totalMin > 0 || abonoMin > 0) {
                            toast('Dados importados do seu Painel do Pioneiro!', { icon: '✨', duration: 3000 })
                        }
                    }
                }

            } catch (e) {
                handleLogout()
            } finally {
                setIsLoading(false)
            }
        }

        validateAndFetchDrafts()
    }, [router, mes])

    const handleLogout = () => {
        localStorage.removeItem('membro_sessao')
        window.dispatchEvent(new Event('membro-sessao-atualizada'))
        router.replace('/')
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!sessao) return

        setIsSubmitting(true)
        try {
            // Chama a RPC de forma segura com o PIN validado no localStorage
            const { error } = await supabase.rpc('enviar_relatorio_viamembro', {
                p_membro_id: sessao.id,
                p_mes: mes,
                p_horas: (sessao.is_pioneiro || isPioneiroAuxiliar) ? (parseInt(horas) || 0) : null,
                p_horas_abono: sessao.is_pioneiro ? (parseInt(horasAbono) || 0) : 0,
                p_estudos: parseInt(estudos) || 0,
                p_trabalhou: true,
                p_is_pioneiro_auxiliar: isPioneiroAuxiliar
            })

            if (error) {
                console.error('Erro detalhado Supabase:', {
                    message: error.message,
                    code: error.code,
                    details: error.details,
                    hint: error.hint
                })
                throw new Error(error.message || 'Erro de permissão ou salvamento')
            }

            const eraReenvio = reenvioPermitido
            setRelatorioEnviado(true)
            setReenvioPermitido(false)
            const mesNome = format(parseISO(mes), 'MMMM', { locale: ptBR })
            toast.success(
                eraReenvio
                    ? `Relatório de ${mesNome} reenviado com sucesso!`
                    : `Parabéns! O relatório de ${mesNome} foi enviado com sucesso.`,
                { duration: 4000 }
            )
            setTimeout(() => {
                router.push('/')
            }, 3000)

        } catch (err: unknown) {
            console.error('Erro no Catch:', err)
            const mensagem = err instanceof Error ? err.message : 'Erro desconhecido.'
            toast.error(`Erro ao enviar: ${mensagem}`)
        } finally {
            setIsSubmitting(false)
        }
    }

    if (isLoading) return <div className="p-8 flex justify-center"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div></div>
    if (!sessao) return null

    const mostraHoras = sessao.is_pioneiro || isPioneiroAuxiliar
    // Após o envio, o relatório fica travado até a secretaria liberar o reenvio.
    const formBloqueado = relatorioEnviado && !reenvioPermitido

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-slate-950 p-4 md:p-8">
            <div className="max-w-xl mx-auto space-y-6">

                {/* Header Profile */}
                <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-sm border border-gray-100 dark:border-slate-800 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-full flex items-center justify-center">
                            <User className="w-6 h-6" />
                        </div>
                        <div>
                            <h2 className="font-bold text-gray-900 dark:text-white text-lg">
                                {sessao.nome}
                            </h2>
                            <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
                                {sessao.is_pioneiro ? (
                                    <span className="flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                                        <Shield className="w-4 h-4" />
                                        Pioneiro Regular
                                    </span>
                                ) : (
                                    <span>Publicador</span>
                                )}
                            </div>
                        </div>
                    </div>
                    <button
                        onClick={handleLogout}
                        className="text-gray-400 hover:text-red-500 transition-colors p-2"
                        title="Sair"
                    >
                        <LogOut className="w-5 h-5" />
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={handleSubmit} className="bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-sm border border-gray-100 dark:border-slate-800 space-y-6">
                    <div className="flex items-center gap-2 border-b dark:border-slate-800 pb-4">
                        <FileText className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                        <h3 className="font-semibold text-lg text-gray-800 dark:text-gray-200">
                            Meu Relatório de Serviço
                        </h3>
                    </div>

                    {/* Mês Option */}
                    <div className="space-y-2">
                        <label className="text-sm font-medium text-gray-700 dark:text-gray-300 flex items-center gap-2">
                            <Calendar className="w-4 h-4 text-gray-400" />
                            Mês de Referência
                        </label>
                        <select
                            value={mes}
                            onChange={e => {
                                setRelatorioEnviado(false)
                                setReenvioPermitido(false)
                                setMes(e.target.value)
                            }}
                            className="w-full h-12 px-4 rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 capitalize"
                        >
                            {meses.map(m => (
                                <option key={m.value} value={m.value}>{m.label}</option>
                            ))}
                        </select>
                        {relatorioEnviado && !reenvioPermitido && (
                            <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-900/20 dark:text-emerald-300">
                                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                                <span>
                                    Você já enviou seu relatório pra esse mês. Se precisar corrigir algum dado,
                                    peça ao secretário para liberar o reenvio.
                                </span>
                            </div>
                        )}
                        {relatorioEnviado && reenvioPermitido && (
                            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-900/20 dark:text-amber-300">
                                <Unlock className="mt-0.5 h-4 w-4 shrink-0" />
                                <span>
                                    <strong>Reenvio liberado!</strong> O secretário permitiu que você reenvie o relatório
                                    deste mês. Seus dados já enviados estão preenchidos abaixo — corrija o que precisar
                                    e envie novamente.
                                </span>
                            </div>
                        )}
                    </div>

                    {/* Pioneiro Auxiliar Toggle (Only for Publishers) */}
                    {!sessao.is_pioneiro && (
                        <div className="flex items-center justify-between p-4 bg-amber-50 dark:bg-amber-900/10 rounded-xl border border-amber-100 dark:border-amber-900/20">
                            <div>
                                <p className="font-medium text-amber-900 dark:text-amber-500">Pioneiro Auxiliar?</p>
                                <p className="text-xs text-amber-700/70 dark:text-amber-500/70">Marque se você serviu como auxiliar neste mês.</p>
                            </div>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={isPioneiroAuxiliar}
                                    onChange={e => setIsPioneiroAuxiliar(e.target.checked)}
                                    disabled={formBloqueado}
                                    className="sr-only peer"
                                />
                                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-amber-300 dark:peer-focus:ring-amber-800 rounded-full peer dark:bg-gray-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-amber-500"></div>
                            </label>
                        </div>
                    )}

                    {/* Horas (Only for pioneers) */}
                    {mostraHoras && (
                        <div className={sessao.is_pioneiro ? 'grid grid-cols-2 gap-4' : 'grid grid-cols-1 gap-4'}>
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-gray-700 dark:text-gray-300 flex items-center gap-2">
                                    <Clock className="w-4 h-4 text-gray-400" />
                                    Horas
                                </label>
                                <input
                                    type="number"
                                    min="1"
                                    required
                                    value={horas}
                                    onChange={e => setHoras(e.target.value)}
                                    disabled={formBloqueado}
                                    placeholder="0"
                                    className="w-full h-12 px-4 rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 disabled:opacity-60 disabled:cursor-not-allowed"
                                />
                            </div>
                            {sessao.is_pioneiro && (
                                <div className="space-y-2">
                                    <label className="text-sm font-medium text-purple-700 dark:text-purple-400 flex items-center gap-2">
                                        Abono (LDC)
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        value={horasAbono}
                                        onChange={e => setHorasAbono(e.target.value)}
                                        disabled={formBloqueado}
                                        placeholder="0"
                                        className="w-full h-12 px-4 rounded-xl border border-purple-200 dark:border-purple-900/50 bg-white dark:bg-slate-900 text-purple-900 dark:text-purple-100 placeholder:text-purple-300 focus:ring-2 focus:ring-purple-500 transition-all font-medium disabled:opacity-60 disabled:cursor-not-allowed"
                                    />
                                </div>
                            )}
                        </div>
                    )}

                    {/* Estudos Diferentes */}
                    <div className="space-y-2">
                        <label className="text-sm font-medium text-gray-700 dark:text-gray-300 flex items-center gap-2">
                            <BookOpen className="w-4 h-4 text-gray-400" />
                            Estudos Bíblicos
                        </label>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">
                            Quantas pessoas diferentes você dirigiu estudos no mês?
                        </p>
                        <input
                            type="number"
                            min="0"
                            value={estudos}
                            onChange={e => setEstudos(e.target.value)}
                            disabled={formBloqueado}
                            placeholder="0"
                            className="w-full h-12 px-4 rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 disabled:opacity-60 disabled:cursor-not-allowed"
                        />
                    </div>

                    {/* Submit */}
                    <button
                        type="submit"
                        disabled={isSubmitting || formBloqueado}
                        className="w-full h-12 rounded-xl bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {isSubmitting ? (
                            <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                        ) : relatorioEnviado && reenvioPermitido ? (
                            <>
                                <Unlock className="w-5 h-5" />
                                Reenviar Relatório
                            </>
                        ) : (
                            <>
                                <CheckCircle2 className="w-5 h-5" />
                                Enviar Relatório
                            </>
                        )}
                    </button>

                </form>
            </div>
        </div>
    )
}
