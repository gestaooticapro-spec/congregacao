'use client'

import { useState, useEffect, use, useCallback, useRef } from 'react'
import { toast } from 'react-hot-toast'
import { WifiOff } from 'lucide-react'
import { getTerritory, toggleVisita, closeTerritory, assignTerritory, releaseTerritory, toggleTerritorioPessoal } from '@/app/actions/territorios.actions'
import MapaInterativo from '@/components/territorios/MapaInterativo'
import MapaTerritorioGoogle from '@/components/territorios/MapaTerritorioGoogle'
import ConfirmarPinDialog, { type PendingPin } from '@/components/territorios/ConfirmarPinDialog'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'

export default function TerritorioPage({ params }: { params: Promise<{ id: string }> }) {
    // Unwrap params using React.use()
    const { id } = use(params)

    const [territorio, setTerritorio] = useState<any>(null)
    const [visitas, setVisitas] = useState<number[]>([])
    const [loading, setLoading] = useState(true)
    const [closing, setClosing] = useState(false)
    const [membros, setMembros] = useState<any[]>([])
    const [selectedMember, setSelectedMember] = useState('')
    const [assigning, setAssigning] = useState(false)
    const [togglingPessoal, setTogglingPessoal] = useState(false)
    const [loggedMember, setLoggedMember] = useState<{ id: string; nome: string } | null>(null)
    const [mostrarMapaGoogle, setMostrarMapaGoogle] = useState(false)
    const [mapaGoogleInicializado, setMapaGoogleInicializado] = useState(false)
    const [pendingPin, setPendingPin] = useState<PendingPin | null>(null)
    const [savingPin, setSavingPin] = useState(false)
    const [pinError, setPinError] = useState<string | null>(null)
    const [isOnline, setIsOnline] = useState(true)
    const visitasRef = useRef<number[]>([])
    const savingPinRef = useRef(false)
    const router = useRouter()

    useEffect(() => {
        visitasRef.current = visitas
    }, [visitas])

    useEffect(() => {
        savingPinRef.current = savingPin
    }, [savingPin])

    useEffect(() => {
        if (typeof navigator !== 'undefined') {
            setIsOnline(navigator.onLine)
        }
        const handleOnline = () => setIsOnline(true)
        const handleOffline = () => setIsOnline(false)
        window.addEventListener('online', handleOnline)
        window.addEventListener('offline', handleOffline)
        return () => {
            window.removeEventListener('online', handleOnline)
            window.removeEventListener('offline', handleOffline)
        }
    }, [])

    useEffect(() => {
        loadTerritory()
        loadMembros()
    }, [id])

    useEffect(() => {
        const raw = localStorage.getItem('membro_sessao')
        if (raw) {
            try {
                const sessao = JSON.parse(raw)
                if (sessao.id && sessao.nome) {
                    setLoggedMember({ id: sessao.id, nome: sessao.nome })
                    setSelectedMember(sessao.id)
                }
            } catch { /* ignore */ }
        }
    }, [])

    const loadMembros = async () => {
        const { data } = await supabase
            .from('membros')
            .select('id, nome_completo')
            .eq('ativo', true)
            .order('nome_completo')
        setMembros(data || [])
    }

    const loadTerritory = async () => {
        const res = await getTerritory(id)
        if (res.error) {
            alert(res.error)
            return
        }
        setTerritorio(res.territorio)
        setVisitas(res.visitas || [])
        setLoading(false)
    }

    const handleAssign = async () => {
        if (!selectedMember) return
        setAssigning(true)
        const res = await assignTerritory(id, selectedMember)
        if (res.error) {
            alert(res.error)
        } else {
            loadTerritory()
        }
        setAssigning(false)
    }

    const handleQuadraClick = useCallback((quadraId: number) => {
        if (savingPinRef.current) return
        const isVisited = visitasRef.current.includes(quadraId)
        setPinError(null)
        setPendingPin({ quadraId, acao: isVisited ? 'remover' : 'colocar' })
    }, [])

    const handleClosePinDialog = useCallback(() => {
        if (savingPinRef.current) return
        setPendingPin(null)
        setPinError(null)
    }, [])

    const handleConfirmPin = async () => {
        if (!pendingPin || savingPin) return

        const { quadraId, acao } = pendingPin
        const marcar = acao === 'colocar'

        if (typeof navigator !== 'undefined' && !navigator.onLine) {
            const msg = marcar
                ? `Sem conexão com a internet. O pin da quadra ${quadraId} não foi colocado. Verifique sua internet e tente novamente.`
                : `Sem conexão com a internet. O pin da quadra ${quadraId} não foi removido. Verifique sua internet e tente novamente.`
            setPinError(msg)
            toast.error(msg, { duration: 5000 })
            return
        }

        setSavingPin(true)
        setPinError(null)

        let timeoutId: ReturnType<typeof setTimeout> | undefined
        try {
            const timeoutPromise = new Promise<never>((_, reject) => {
                timeoutId = setTimeout(() => reject(new Error('TIMEOUT')), 15000)
            })

            const res = await Promise.race([
                toggleVisita(id, quadraId, marcar),
                timeoutPromise,
            ])

            if (res?.error) {
                const msg = `O pin da quadra ${quadraId} não foi ${marcar ? 'colocado' : 'removido'}: ${res.error}`
                setPinError(msg)
                toast.error(msg, { duration: 5000 })
                return
            }

            setVisitas((prev) =>
                marcar
                    ? (prev.includes(quadraId) ? prev : [...prev, quadraId])
                    : prev.filter((v) => v !== quadraId)
            )
            setPendingPin(null)
            setPinError(null)
            toast.success(
                marcar
                    ? `Pin colocado na quadra ${quadraId}`
                    : `Pin removido da quadra ${quadraId}`
            )
        } catch (err) {
            const errMessage = err instanceof Error ? err.message : ''
            const isNetworkError =
                (typeof navigator !== 'undefined' && !navigator.onLine) ||
                errMessage === 'TIMEOUT' ||
                err instanceof TypeError ||
                /fetch|network|connection|load failed/i.test(errMessage)

            const msg = isNetworkError
                ? `Falha na conexão com a internet. O pin da quadra ${quadraId} não foi ${marcar ? 'colocado' : 'removido'}. Verifique sua internet e tente novamente.`
                : `Não foi possível salvar. O pin da quadra ${quadraId} não foi ${marcar ? 'colocado' : 'removido'}. Tente novamente.`

            setPinError(msg)
            toast.error(msg, { duration: 5000 })
        } finally {
            if (timeoutId !== undefined) clearTimeout(timeoutId)
            setSavingPin(false)
        }
    }

    const handleCloseTerritory = async () => {
        if (!confirm('Tem certeza que deseja fechar este território? Isso limpará todas as marcações.')) return

        setClosing(true)
        const res = await closeTerritory(id)
        if (res.error) {
            alert(res.error)
            setClosing(false)
        } else {
            alert('Território fechado com sucesso!')
            router.push('/territorios')
        }
    }

    const handleReleaseTerritory = async () => {
        if (!confirm('Tem certeza que deseja abrir mão deste território? Nenhuma marcação foi feita.')) return

        setClosing(true) // Reuse closing state for ui disabled
        const res = await releaseTerritory(id)
        if (res.error) {
            alert(res.error)
            setClosing(false)
        } else {
            alert('Território liberado!')
            router.push('/territorios')
        }
    }

    const handleTogglePessoal = async () => {
        const newValue = !territorio.territorio_pessoal
        // Optimistic update
        setTerritorio({ ...territorio, territorio_pessoal: newValue })
        setTogglingPessoal(true)

        const res = await toggleTerritorioPessoal(id)
        if (res.error) {
            // Revert on error
            setTerritorio({ ...territorio, territorio_pessoal: !newValue })
            alert(res.error)
        }
        setTogglingPessoal(false)
    }

    if (loading) return <div className="p-4">Carregando...</div>
    if (!territorio) return <div className="p-4">Território não encontrado.</div>

    const mapaConfig = territorio.mapa_config as import('@/components/territorios/EditorMapaGoogle').ConfiguracaoMapaGoogle | null
    const temMapaGoogle = Boolean(mapaConfig?.limite?.length)
    const quadrasCartao: { id: number }[] = Array.isArray(territorio.configuracao) ? territorio.configuracao : []
    const quadrasMapa: { id: number }[] = temMapaGoogle && Array.isArray(mapaConfig?.quadras) ? mapaConfig.quadras : []
    const quadrasObrigatorias = quadrasCartao.length > 0 ? quadrasCartao : quadrasMapa
    const quadrasVisiveis = mostrarMapaGoogle && quadrasMapa.length > 0 ? quadrasMapa : quadrasObrigatorias
    const totalQuadras = quadrasVisiveis.length
    const visitasVisiveis = quadrasVisiveis.filter((quadra) => visitas.includes(quadra.id)).length
    const isComplete =
        quadrasObrigatorias.length > 0 &&
        quadrasObrigatorias.every((quadra) => visitas.includes(quadra.id))

    // If no responsible, show assignment screen
    if (!territorio.responsavel_id) {
        return (
            <div className="container mx-auto p-4 max-w-md min-h-screen flex flex-col justify-center">
                <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg p-6 border border-gray-200 dark:border-gray-700">
                    <h1 className="text-2xl font-bold mb-2 text-center">{territorio.nome}</h1>

                    {loggedMember ? (
                        <p className="text-gray-600 dark:text-gray-300 text-center mb-6 text-lg">
                            Olá, <span className="font-bold">{loggedMember.nome.split(' ')[0]}</span>
                        </p>
                    ) : (
                        <p className="text-gray-500 text-center mb-6">Quem será o responsável por este território?</p>
                    )}

                    <div className="space-y-4">
                        {!loggedMember && (
                            <select
                                value={selectedMember}
                                onChange={(e) => setSelectedMember(e.target.value)}
                                className="w-full p-3 border rounded-lg bg-gray-50 dark:bg-gray-900 dark:border-gray-600"
                            >
                                <option value="">Selecione um irmão...</option>
                                {membros.map(m => (
                                    <option key={m.id} value={m.id}>{m.nome_completo}</option>
                                ))}
                            </select>
                        )}

                        <button
                            onClick={handleAssign}
                            disabled={!selectedMember || assigning}
                            className="w-full bg-blue-600 text-white py-3 rounded-lg font-bold hover:bg-blue-700 disabled:opacity-50 transition-colors"
                        >
                            {assigning ? 'Iniciando...' : 'Iniciar Território 🚀'}
                        </button>

                        <button
                            onClick={() => router.push('/territorios')}
                            className="w-full text-gray-500 py-2 hover:text-gray-700"
                        >
                            Cancelar
                        </button>
                    </div>
                </div>
            </div>
        )
    }

    const responsavel = membros.find(m => m.id === territorio.responsavel_id)

    return (
        <div className="container mx-auto p-4 max-w-2xl">
            <div className="flex justify-between items-center mb-4">
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => router.push('/territorios')}
                        className="text-gray-600 hover:text-gray-900"
                    >
                        ←
                    </button>
                    <div>
                        <h1 className="text-xl font-bold">{territorio.nome}</h1>
                        <div className="flex flex-col gap-1">
                            {territorio.referencia && (
                                <span className="text-sm text-gray-500">{territorio.referencia}</span>
                            )}
                            <span className="text-xs font-medium text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full w-fit">
                                Resp: {responsavel?.nome_completo || 'Carregando...'}
                            </span>
                        </div>
                    </div>
                </div>
                <div className="text-sm font-medium">
                    {visitasVisiveis} / {totalQuadras}
                </div>
            </div>

            {/* Territory type toggle */}
            <button
                onClick={handleTogglePessoal}
                disabled={togglingPessoal}
                className={`w-full mb-4 p-3 rounded-lg border-2 flex items-center justify-between transition-all ${territorio.territorio_pessoal
                    ? 'border-purple-300 bg-purple-100 dark:border-purple-700 dark:bg-purple-900/50'
                    : 'border-blue-300 bg-blue-50 dark:bg-blue-900/20'
                    } ${togglingPessoal ? 'opacity-50' : 'hover:shadow-md'}`}
            >
                <span className={`text-sm font-bold ${territorio.territorio_pessoal ? 'text-purple-900 dark:text-purple-200' : 'text-blue-600 dark:text-blue-400'}`}>
                    {territorio.territorio_pessoal ? '🟣 Território Pessoal' : '🔵 Congregação'}
                </span>
                <span className={`text-xs ${territorio.territorio_pessoal ? 'text-purple-800 dark:text-purple-200' : 'text-blue-400'}`}>
                    {togglingPessoal ? 'Salvando...' : 'Toque para alterar'}
                </span>
            </button>

            {!isOnline && (
                <div
                    role="status"
                    className="mb-4 flex items-center gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm font-medium text-amber-900 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200"
                >
                    <WifiOff className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span>Sem conexão com a internet. Não será possível colocar ou remover pins até a conexão voltar.</span>
                </div>
            )}

            <div className="mb-6">
                {temMapaGoogle && (
                    <div className="mb-3 flex justify-end">
                        <button
                            type="button"
                            onClick={() => {
                                if (!mapaGoogleInicializado) setMapaGoogleInicializado(true)
                                setMostrarMapaGoogle((current) => !current)
                            }}
                            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                        >
                            {mostrarMapaGoogle ? 'Ver cartão original' : 'Ver no Google Maps'}
                        </button>
                    </div>
                )}
                <div className={mostrarMapaGoogle ? 'hidden' : ''}>
                    <MapaInterativo
                        imageUrl={territorio.imagem_url}
                        configuracao={territorio.configuracao}
                        mode="user"
                        visitas={visitas}
                        onQuadraClick={handleQuadraClick}
                    />
                </div>
                {temMapaGoogle && mapaGoogleInicializado && (
                    <div className={mostrarMapaGoogle ? '' : 'hidden'}>
                        <MapaTerritorioGoogle
                            value={mapaConfig!}
                            visible={mostrarMapaGoogle}
                            visitas={visitas}
                            onQuadraClick={handleQuadraClick}
                        />
                    </div>
                )}
            </div>

            {isComplete && (
                <div className="fixed bottom-6 left-0 right-0 px-4 flex justify-center z-50">
                    <button
                        onClick={handleCloseTerritory}
                        disabled={closing}
                        className="bg-green-600 text-white px-8 py-3 rounded-full shadow-xl font-bold text-lg animate-pulse hover:bg-green-700 disabled:opacity-50"
                    >
                        {closing ? 'Fechando...' : 'Fechar Território 🎉'}
                    </button>
                </div>
            )}

            {visitas.length === 0 && Boolean(territorio.responsavel_id) && (
                <div className="fixed bottom-6 left-0 right-0 px-4 flex justify-center z-50">
                    <button
                        onClick={handleReleaseTerritory}
                        disabled={closing}
                        className="bg-red-500 text-white px-6 py-2 rounded-full shadow-lg font-semibold text-sm hover:bg-red-600 disabled:opacity-50 flex items-center gap-2"
                    >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6"></path></svg>
                        {closing ? 'Aguarde...' : 'Liberar (Peguei por engano)'}
                    </button>
                </div>
            )}

            <ConfirmarPinDialog
                pendingPin={pendingPin}
                saving={savingPin}
                error={pinError}
                onConfirm={handleConfirmPin}
                onClose={handleClosePinDialog}
            />
        </div>
    )
}
