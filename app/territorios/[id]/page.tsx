'use client'

import { useState, useEffect, use } from 'react'
import { getTerritory, toggleVisita, closeTerritory, assignTerritory, releaseTerritory, toggleTerritorioPessoal } from '@/app/actions/territorios.actions'
import MapaInterativo from '@/components/territorios/MapaInterativo'
import MapaTerritorioGoogle from '@/components/territorios/MapaTerritorioGoogle'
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
    const router = useRouter()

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

    const handleQuadraClick = async (quadraId: number) => {
        // Optimistic update
        const isVisited = visitas.includes(quadraId)
        const newVisitas = isVisited
            ? visitas.filter((v) => v !== quadraId)
            : [...visitas, quadraId]

        setVisitas(newVisitas)

        const res = await toggleVisita(id, quadraId)
        if (res.error) {
            // Revert on error
            setVisitas(visitas)
            alert(res.error)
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
        </div>
    )
}
