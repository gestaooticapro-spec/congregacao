import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { formatarCantico } from './canticos'
import { temaCodigo, temaTipo, type TemaIdentidade } from './temaLabel'

export type DiscursoPresidenteMensagemInput = {
    data: string
    cantico?: number | null
    tema?: TemaIdentidade | null
    oradorNome?: string | null
    congregacao?: string | null
}

function formatarTemaPresidente(tema?: TemaIdentidade | null): string {
    const tipo = temaTipo(tema)
    const titulo = tema?.titulo?.trim() || ''
    const prefixo =
        tipo === 'NUMERADO'
            ? tema?.numero != null
                ? String(tema.numero)
                : ''
            : temaCodigo(tema)

    if (prefixo && titulo) return `${prefixo} — *${titulo}*`
    if (titulo) return `*${titulo}*`
    if (prefixo) return prefixo
    return 'A definir'
}

export function buildDiscursoPresidenteMessage(input: DiscursoPresidenteMensagemInput): string {
    const dataFormatada = format(new Date(input.data + 'T00:00:00'), 'dd/MM/yyyy', { locale: ptBR })
    const canticoLinha = formatarCantico(input.cantico)
    const temaTexto = formatarTemaPresidente(input.tema)
    const orador = input.oradorNome?.trim()
    const congregacaoRaw = input.congregacao?.trim()
    const congregacao = congregacaoRaw && congregacaoRaw !== 'A definir' ? congregacaoRaw : ''

    return [
        `*Discurso Público - ${dataFormatada}*`,
        `Cântico: ${canticoLinha}`,
        `Tema: ${temaTexto}`,
        `Orador: ${orador ? `*${orador}*` : 'A definir'}`,
        `Congregação: ${congregacao ? `*${congregacao}*` : 'A definir'}`,
    ].join('\n\n')
}
