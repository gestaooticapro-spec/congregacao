'use server'

import { createClient } from '@/lib/supabase/server'
import { revalidatePath } from 'next/cache'

export async function createTerritory(formData: FormData) {
    const supabase = await createClient()

    const nome = formData.get('nome') as string
    const referencia = formData.get('referencia') as string
    const configuracao = formData.get('configuracao') as string
    const mapaConfigRaw = formData.get('mapa_config') as string | null
    const imagem = formData.get('imagem') as File

    if (!nome || !imagem || !configuracao) {
        return { error: 'Dados incompletos' }
    }

    // 1. Upload Image (Server-side)
    const fileExt = imagem.name.split('.').pop()
    const fileName = `${Math.random()}.${fileExt}`
    const filePath = `${fileName}`

    const { error: uploadError } = await supabase.storage
        .from('mapas-territorios')
        .upload(filePath, imagem, {
            cacheControl: '3600',
            upsert: false,
        })

    if (uploadError) {
        console.error('Error uploading image:', uploadError)
        return { error: 'Erro ao fazer upload da imagem: ' + uploadError.message }
    }

    const { data: { publicUrl } } = supabase.storage
        .from('mapas-territorios')
        .getPublicUrl(filePath)

    // 2. Save Territory
    const { data: criado, error } = await supabase
        .from('territorios')
        .insert({
            nome,
            referencia,
            imagem_url: publicUrl,
            configuracao: JSON.parse(configuracao),
            mapa_config: mapaConfigRaw ? JSON.parse(mapaConfigRaw) : null,
        })
        .select('id')
        .single()

    if (error || !criado) {
        console.error('Error creating territory:', error)
        return { error: 'Erro ao criar território: ' + (error?.message || 'desconhecido') }
    }

    revalidatePath('/territorios')
    return { success: true, id: criado.id }
}

export async function updateTerritory(formData: FormData) {
    const supabase = await createClient()

    const id = formData.get('id') as string
    const nome = formData.get('nome') as string
    const referencia = formData.get('referencia') as string
    const configuracao = formData.get('configuracao') as string
    const mapaConfigRaw = formData.get('mapa_config') as string | null
    const imagem = formData.get('imagem') as File | null
    const imagemUrlOriginal = formData.get('imagem_url_original') as string

    if (!id || !nome || !configuracao) {
        return { error: 'Dados incompletos' }
    }

    let finalImageUrl = imagemUrlOriginal

    // If new image provided, upload it
    if (imagem && imagem.size > 0) {
        const fileExt = imagem.name.split('.').pop()
        const fileName = `${Math.random()}.${fileExt}`
        const filePath = `${fileName}`

        const { error: uploadError } = await supabase.storage
            .from('mapas-territorios')
            .upload(filePath, imagem, {
                cacheControl: '3600',
                upsert: false,
            })

        if (uploadError) {
            console.error('Error uploading image:', uploadError)
            return { error: 'Erro ao fazer upload da imagem: ' + uploadError.message }
        }

        const { data: { publicUrl } } = supabase.storage
            .from('mapas-territorios')
            .getPublicUrl(filePath)

        finalImageUrl = publicUrl
    }

    const { error } = await supabase
        .from('territorios')
        .update({
            nome,
            referencia,
            imagem_url: finalImageUrl,
            configuracao: JSON.parse(configuracao),
            mapa_config: mapaConfigRaw ? JSON.parse(mapaConfigRaw) : null,
        })
        .eq('id', id)

    if (error) {
        console.error('Error updating territory:', error)
        return { error: 'Erro ao atualizar território: ' + error.message }
    }

    revalidatePath('/territorios')
    revalidatePath(`/territorios/${id}`)
    return { success: true, imagem_url: finalImageUrl }
}

export async function getTerritory(id: string) {
    const supabase = await createClient()

    const { data: territorio, error: territorioError } = await supabase
        .from('territorios')
        .select('*')
        .eq('id', id)
        .single()

    if (territorioError || !territorio) {
        console.error('Error fetching territory:', territorioError)
        return { error: 'Território não encontrado' }
    }

    const { data: visitas, error: visitasError } = await supabase
        .from('visitas_ativas')
        .select('quadra_id')
        .eq('territorio_id', id)

    if (visitasError) {
        console.error('Error fetching visits:', visitasError)
        return { error: 'Erro ao buscar visitas' }
    }

    return {
        territorio,
        visitas: visitas.map((v) => v.quadra_id),
    }
}

export async function toggleVisita(territorioId: string, quadraId: number, marcar?: boolean) {
    const supabase = await createClient()

    // Check if it exists
    const { data: existing, error: selectError } = await supabase
        .from('visitas_ativas')
        .select('id')
        .eq('territorio_id', territorioId)
        .eq('quadra_id', quadraId)
        .maybeSingle()

    if (selectError) {
        console.error('Error checking visit:', selectError)
        return { error: 'Erro ao consultar o status da quadra.' }
    }

    const shouldMark = typeof marcar === 'boolean' ? marcar : !existing

    if (shouldMark) {
        if (!existing) {
            const { error: insertError } = await supabase
                .from('visitas_ativas')
                .insert({
                    territorio_id: territorioId,
                    quadra_id: quadraId,
                })

            if (insertError && insertError.code !== '23505') {
                console.error('Error adding visit:', insertError)
                return { error: 'Erro ao colocar o pin da quadra.' }
            }
        }
    } else {
        const { error: deleteError } = await supabase
            .from('visitas_ativas')
            .delete()
            .eq('territorio_id', territorioId)
            .eq('quadra_id', quadraId)

        if (deleteError) {
            console.error('Error removing visit:', deleteError)
            return { error: 'Erro ao remover o pin da quadra.' }
        }
    }

    revalidatePath(`/territorios/${territorioId}`)
    revalidatePath('/territorios')
    return { success: true, visited: shouldMark }
}

export async function assignTerritory(territorioId: string, membroId: string) {
    const supabase = await createClient()

    const { error } = await supabase
        .from('territorios')
        .update({ responsavel_id: membroId })
        .eq('id', territorioId)

    if (error) {
        console.error('Error assigning territory:', error)
        return { error: 'Erro ao definir responsável' }
    }

    revalidatePath(`/territorios/${territorioId}`)
    return { success: true }
}

export async function closeTerritory(territorioId: string) {
    const supabase = await createClient()

    // 0. Get current responsible
    const { data: territorio } = await supabase
        .from('territorios')
        .select('responsavel_id')
        .eq('id', territorioId)
        .single()

    // 0.5 Get start date (first visit)
    const { data: firstVisit } = await supabase
        .from('visitas_ativas')
        .select('data_marcacao')
        .eq('territorio_id', territorioId)
        .order('data_marcacao', { ascending: true })
        .limit(1)
        .single()

    const dataInicio = firstVisit?.data_marcacao || new Date().toISOString()

    // 1. Log history
    const { error: historyError } = await supabase
        .from('historico_conclusao')
        .insert({
            territorio_id: territorioId,
            data_inicio: dataInicio,
            data_fim: new Date().toISOString(),
            responsavel_id: territorio?.responsavel_id
        })

    if (historyError) {
        console.error('Error logging history:', historyError)
        return { error: 'Erro ao registrar histórico' }
    }

    // 2. Clear visits AND responsible
    const { error: deleteError } = await supabase
        .from('visitas_ativas')
        .delete()
        .eq('territorio_id', territorioId)

    if (deleteError) {
        console.error('Error clearing visits:', deleteError)
        return { error: 'Erro ao limpar visitas' }
    }

    // Clear responsible
    await supabase
        .from('territorios')
        .update({ responsavel_id: null })
        .eq('id', territorioId)

    revalidatePath(`/territorios/${territorioId}`)
    return { success: true }
}

export async function getTerritoryReport(serviceYear: number) {
    const supabase = await createClient()

    // Calculate range: Sept 1 of (Year-1) to Aug 31 of Year
    // Example: Service Year 2025 = 2024-09-01 to 2025-08-31
    const startDate = `${serviceYear - 1}-09-01T00:00:00.000Z`
    const endDate = `${serviceYear}-08-31T23:59:59.999Z`

    console.log('Fetching report for Service Year:', serviceYear, `range: ${startDate} to ${endDate}`)

    // 1. Get all territories
    const { data: territories, error: territoriesError } = await supabase
        .from('territorios')
        .select('id, nome, referencia')
        .order('nome')

    if (territoriesError) {
        console.error('Error fetching territories for report:', territoriesError)
        return { error: 'Erro ao buscar territórios' }
    }

    // 2. Get history within range with Responsible Name
    const { data: history, error: historyError } = await supabase
        .from('historico_conclusao')
        .select(`
            territorio_id,
            data_inicio,
            data_fim,
            membros (
                nome_completo
            )
        `)
        .gte('data_fim', startDate)
        .lte('data_fim', endDate)
        .order('data_fim', { ascending: true }) // Oldest first to fill slots chronologically

    if (historyError) {
        console.error('Error fetching history for report:', historyError)
        return { error: 'Erro ao buscar histórico' }
    }

    // 3. Combine data
    const reportData = territories.map(t => {
        const territoryHistory = history
            .filter((h: any) => h.territorio_id === t.id)
            .map((h: any) => {
                const nomeCompleto = h.membros?.nome_completo || 'Desconhecido'
                const parts = nomeCompleto.split(' ')
                const shortName = parts.length > 1
                    ? `${parts[0]} ${parts[1][0]}.`
                    : parts[0]

                return {
                    responsavel: shortName,
                    data_designacao: h.data_inicio ? new Date(h.data_inicio).toLocaleDateString('pt-BR') : '-',
                    data_conclusao: new Date(h.data_fim).toLocaleDateString('pt-BR')
                }
            })

        // Pad with empty slots to ensure 4 slots
        const slots: any[] = [...territoryHistory]
        while (slots.length < 4) {
            slots.push(null)
        }
        // If more than 4, take last 4? Or first 4? Usually first 4 of the year.
        // User didn't specify, but usually you want to see what happened. 
        // If there are more than 4, we might need another row, but for now let's cap at 4 or just return all and let UI handle.
        // The UI has fixed 4 columns. I'll slice to 4.

        return {
            id: t.id,
            nome: t.nome,
            referencia: t.referencia,
            slots: slots.slice(0, 4)
        }
    })

    return { data: reportData }
}

export async function toggleTerritorioPessoal(territorioId: string) {
    const supabase = await createClient()

    // Read current value
    const { data: territorio, error: readError } = await supabase
        .from('territorios')
        .select('territorio_pessoal')
        .eq('id', territorioId)
        .single()

    if (readError || !territorio) {
        console.error('Error reading territorio_pessoal:', readError)
        return { error: 'Erro ao ler território' }
    }

    const newValue = !territorio.territorio_pessoal

    const { error } = await supabase
        .from('territorios')
        .update({ territorio_pessoal: newValue })
        .eq('id', territorioId)

    if (error) {
        console.error('Error toggling territorio_pessoal:', error)
        return { error: 'Erro ao atualizar território' }
    }

    revalidatePath(`/territorios/${territorioId}`)
    revalidatePath('/territorios')
    return { success: true }
}

export async function releaseTerritory(territorioId: string) {
    const supabase = await createClient()

    // Clear responsible ONLY, do not touch history (this signifies a cancellation)
    const { error } = await supabase
        .from('territorios')
        .update({ responsavel_id: null })
        .eq('id', territorioId)

    if (error) {
        console.error('Error releasing territory:', error)
        return { error: 'Erro ao liberar território' }
    }

    // Since no pins were supposed to be added, but just in case, ensure no active visits are left
    await supabase
        .from('visitas_ativas')
        .delete()
        .eq('territorio_id', territorioId)

    revalidatePath(`/territorios/${territorioId}`)
    revalidatePath('/territorios')
    return { success: true }
}
