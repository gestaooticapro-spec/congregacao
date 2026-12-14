export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type PerfilAcesso =
  | 'ADMIN'
  | 'COORDENADOR'
  | 'SECRETARIO'
  | 'SUPERINTENDENTE_SERVICO'
  | 'RESP_QUINTA'
  | 'RESP_SABADO'
  | 'RQA'
  | 'RT'
  | 'IRMAO'

export type TipoReuniao = 'QUINTA' | 'SABADO'
export type CategoriaMinisterio = 'CAMPO' | 'ESTUDO' | 'CARTA' | 'PUBLICO' | 'INFORMAL' | 'OUTROS' | 'LDC'


export interface Database {
  public: {
    Tables: {
      eventos: {
        Row: {
          id: string
          titulo: string
          tipo: 'assembleia' | 'congresso' | 'especial' | 'limpeza' | 'visita'
          data_inicio: string
          data_fim: string
          descricao: string | null
          created_at: string
        }
        Insert: {
          id?: string
          titulo: string
          tipo: 'assembleia' | 'congresso' | 'especial' | 'limpeza' | 'visita'
          data_inicio: string
          data_fim: string
          descricao?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          titulo?: string
          tipo?: 'assembleia' | 'congresso' | 'especial' | 'limpeza' | 'visita'
          data_inicio?: string
          data_fim?: string
          descricao?: string | null
          created_at?: string
        }
        Relationships: []
      }
      agenda_anciaos: {
        Row: {
          id: string
          titulo: string
          tipo: 'reuniao' | 'anuncio' | 'outro'
          data_inicio: string
          data_fim: string | null
          descricao: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          titulo: string
          tipo: 'reuniao' | 'anuncio' | 'outro'
          data_inicio: string
          data_fim?: string | null
          descricao?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          titulo?: string
          tipo?: 'reuniao' | 'anuncio' | 'outro'
          data_inicio?: string
          data_fim?: string | null
          descricao?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      dados_congregacao: {
        Row: {
          id: boolean
          nome: string
          numero: string
          circuito: string
          cep: string
          endereco: string
          cidade: string
          estado: string
          dia_reuniao_meio_semana: number | null
          dia_reuniao_fim_semana: number | null
          confirmacao_designacao_habilitada: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: boolean
          nome?: string
          numero?: string
          circuito?: string
          cep?: string
          endereco?: string
          cidade?: string
          estado?: string
          dia_reuniao_meio_semana?: number | null
          dia_reuniao_fim_semana?: number | null
          confirmacao_designacao_habilitada?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: boolean
          nome?: string
          numero?: string
          circuito?: string
          cep?: string
          endereco?: string
          cidade?: string
          estado?: string
          dia_reuniao_meio_semana?: number | null
          dia_reuniao_fim_semana?: number | null
          confirmacao_designacao_habilitada?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      escalas_campo: {
        Row: {
          id: string
          data: string
          dirigente_id: string
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          data: string
          dirigente_id: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          data?: string
          dirigente_id?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "escalas_campo_dirigente_id_fkey"
            columns: ["dirigente_id"]
            referencedRelation: "membros"
            referencedColumns: ["id"]
          }
        ]
      }
      ministerio_logs: {
        Row: {
          id: string
          membro_id: string
          data: string
          minutos: number
          categoria: CategoriaMinisterio
          comentarios: string | null
          start_time: string | null
          end_time: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          membro_id: string
          data?: string
          minutos?: number
          categoria?: CategoriaMinisterio | string
          comentarios?: string | null
          start_time?: string | null
          end_time?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          membro_id?: string
          data?: string
          minutos?: number
          categoria?: CategoriaMinisterio | string
          comentarios?: string | null
          start_time?: string | null
          end_time?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ministerio_logs_membro_id_fkey"
            columns: ["membro_id"]
            referencedRelation: "membros"
            referencedColumns: ["id"]
          }
        ]
      }
      grupos_servico: {
        Row: {
          id: string
          nome: string
          superintendente_id: string | null
          ajudante_id: string | null
        }
        Insert: {
          id?: string
          nome: string
          superintendente_id?: string | null
          ajudante_id?: string | null
        }
        Update: {
          id?: string
          nome?: string
          superintendente_id?: string | null
          ajudante_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "grupos_servico_superintendente_id_fkey"
            columns: ["superintendente_id"]
            referencedRelation: "membros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "grupos_servico_ajudante_id_fkey"
            columns: ["ajudante_id"]
            referencedRelation: "membros"
            referencedColumns: ["id"]
          }
        ]
      }
      horarios_campo: {
        Row: {
          id: string
          dia: string
          hora: string
          local: string
          obs: string | null
          ordem: number
          created_at: string
        }
        Insert: {
          id?: string
          dia: string
          hora: string
          local: string
          obs?: string | null
          ordem: number
          created_at?: string
        }
        Update: {
          id?: string
          dia?: string
          hora?: string
          local?: string
          obs?: string | null
          ordem?: number
          created_at?: string
        }
        Relationships: []
      }
      membros: {
        Row: {
          id: string
          user_id: string | null
          nome_completo: string
          nome_civil: string | null
          grupo_id: string | null
          is_anciao: boolean
          is_servo_ministerial: boolean
          is_publicador: boolean
          is_pioneiro: boolean
          is_batizado: boolean
          is_presidente: boolean
          is_leitor_biblia: boolean
          is_leitor_sentinela: boolean
          is_som: boolean
          is_microfone: boolean
          is_indicador: boolean
          is_balcao: boolean
          is_leitor_estudo_biblico: boolean
          is_parte_vida_ministerio: boolean
          is_ajudante: boolean
          data_batismo: string | null
          data_nascimento: string | null
          contato: string | null
          contato_emergencia: string | null
          endereco: string | null
          observacoes: string | null
          is_leitor_livro: boolean
          is_dirigente_campo: boolean
          is_sg: boolean
          is_conselheiro_assistente: boolean
          is_spte_vida_ministerio: boolean
          is_contato_manutencao: boolean
          is_contas: boolean
          is_balcao_publicacao: boolean
          is_ungido: boolean
          is_discurso_fora: boolean
          ativo: boolean
          genero: 'M' | 'F' | null
          pin: string | null
          ultima_visita: string | null
          ultima_visita_obs: string | null
          proxima_visita: string | null
          saldo_inicial_pioneiro: Json | null
          pioneiro_onboarding_concluido: boolean
          inicio_pioneiro_ano_servico: Json
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string | null
          nome_completo: string
          nome_civil?: string | null
          grupo_id?: string | null
          is_anciao?: boolean
          is_servo_ministerial?: boolean
          is_publicador?: boolean
          is_pioneiro?: boolean
          is_batizado?: boolean
          is_presidente?: boolean
          is_leitor_biblia?: boolean
          is_leitor_sentinela?: boolean
          is_som?: boolean
          is_microfone?: boolean
          is_indicador?: boolean
          is_balcao?: boolean
          is_leitor_estudo_biblico?: boolean
          is_parte_vida_ministerio?: boolean
          is_ajudante?: boolean
          data_batismo?: string | null
          data_nascimento?: string | null
          contato?: string | null
          contato_emergencia?: string | null
          endereco?: string | null
          observacoes?: string | null
          is_leitor_livro?: boolean
          is_dirigente_campo?: boolean
          is_sg?: boolean
          is_conselheiro_assistente?: boolean
          is_spte_vida_ministerio?: boolean
          is_contato_manutencao?: boolean
          is_contas?: boolean
          is_balcao_publicacao?: boolean
          is_ungido?: boolean
          is_discurso_fora?: boolean
          ativo?: boolean
          genero?: 'M' | 'F' | null
          pin?: string | null
          ultima_visita?: string | null
          ultima_visita_obs?: string | null
          proxima_visita?: string | null
          saldo_inicial_pioneiro?: Json | null
          pioneiro_onboarding_concluido?: boolean
          inicio_pioneiro_ano_servico?: Json
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string | null
          nome_completo?: string
          nome_civil?: string | null
          grupo_id?: string | null
          is_anciao?: boolean
          is_servo_ministerial?: boolean
          is_publicador?: boolean
          is_pioneiro?: boolean
          is_batizado?: boolean
          is_presidente?: boolean
          is_leitor_biblia?: boolean
          is_leitor_sentinela?: boolean
          is_som?: boolean
          is_microfone?: boolean
          is_indicador?: boolean
          is_balcao?: boolean
          is_leitor_estudo_biblico?: boolean
          is_parte_vida_ministerio?: boolean
          is_ajudante?: boolean
          data_batismo?: string | null
          data_nascimento?: string | null
          contato?: string | null
          contato_emergencia?: string | null
          endereco?: string | null
          observacoes?: string | null
          is_leitor_livro?: boolean
          is_dirigente_campo?: boolean
          is_sg?: boolean
          is_conselheiro_assistente?: boolean
          is_spte_vida_ministerio?: boolean
          is_contato_manutencao?: boolean
          is_contas?: boolean
          is_balcao_publicacao?: boolean
          is_ungido?: boolean
          is_discurso_fora?: boolean
          ativo?: boolean
          genero?: 'M' | 'F' | null
          pin?: string | null
          ultima_visita?: string | null
          ultima_visita_obs?: string | null
          proxima_visita?: string | null
          saldo_inicial_pioneiro?: Json | null
          pioneiro_onboarding_concluido?: boolean
          inicio_pioneiro_ano_servico?: Json
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "membros_grupo_id_fkey"
            columns: ["grupo_id"]
            referencedRelation: "grupos_servico"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "membros_user_id_fkey"
            columns: ["user_id"]
            referencedRelation: "users"
            referencedColumns: ["id"]
          }
        ]
      }
      membro_perfis: {
        Row: {
          id: string
          membro_id: string
          perfil: PerfilAcesso
        }
        Insert: {
          id?: string
          membro_id: string
          perfil: PerfilAcesso
        }
        Update: {
          id?: string
          membro_id?: string
          perfil?: PerfilAcesso
        }
        Relationships: [
          {
            foreignKeyName: "membro_perfis_membro_id_fkey"
            columns: ["membro_id"]
            referencedRelation: "membros"
            referencedColumns: ["id"]
          }
        ]
      }
      membro_ausencias: {
        Row: {
          id: string
          membro_id: string
          data_inicio: string
          data_fim: string
          created_at: string
        }
        Insert: {
          id?: string
          membro_id: string
          data_inicio: string
          data_fim: string
          created_at?: string
        }
        Update: {
          id?: string
          membro_id?: string
          data_inicio?: string
          data_fim?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "membro_ausencias_membro_id_fkey"
            columns: ["membro_id"]
            referencedRelation: "membros"
            referencedColumns: ["id"]
          }
        ]
      }
      programacao_semanal: {
        Row: {
          id: string
          data_reuniao: string
          semana_descricao: string
          evento_tipo: 'normal' | 'assembleia' | 'congresso' | 'celebração' | 'visita spte'
          temas_tesouros: string | null

          partes: Json | null
          presidente_id: string | null
          presidente_status: string | null
          oracao_inicial_id: string | null
          oracao_inicial_status: string | null
          oracao_final_id: string | null
          oracao_final_status: string | null
          created_at: string
        }
        Insert: {
          id?: string
          data_reuniao: string
          semana_descricao: string
          evento_tipo?: 'normal' | 'assembleia' | 'congresso' | 'celebração' | 'visita spte'
          temas_tesouros?: string | null

          partes?: Json | null
          presidente_id?: string | null
          oracao_inicial_id?: string | null
          oracao_final_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          data_reuniao?: string
          semana_descricao?: string
          evento_tipo?: 'normal' | 'assembleia' | 'congresso' | 'celebração' | 'visita spte'
          temas_tesouros?: string | null

          partes?: Json | null
          presidente_id?: string | null
          oracao_inicial_id?: string | null
          oracao_final_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "designacoes_programacao_id_fkey"
            columns: ["programacao_id"]
            referencedRelation: "programacao_semanal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "designacoes_parte_id_fkey"
            columns: ["parte_id"]
            referencedRelation: "partes_reuniao"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "designacoes_membro_id_fkey"
            columns: ["membro_id"]
            referencedRelation: "membros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "designacoes_ajudante_id_fkey"
            columns: ["ajudante_id"]
            referencedRelation: "membros"
            referencedColumns: ["id"]
          }
        ]
      }
      historico_designacoes: {
        Row: {
          id: string
          membro_id: string
          programacao_id: string
          data_reuniao: string
          parte_descricao: string
          created_at: string
        }
        Insert: {
          id?: string
          membro_id: string
          programacao_id: string
          data_reuniao: string
          parte_descricao: string
          created_at?: string
        }
        Update: {
          id?: string
          membro_id?: string
          programacao_id?: string
          data_reuniao?: string
          parte_descricao?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "historico_designacoes_membro_id_fkey"
            columns: ["membro_id"]
            referencedRelation: "membros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historico_designacoes_programacao_id_fkey"
            columns: ["programacao_id"]
            referencedRelation: "programacao_semanal"
            referencedColumns: ["id"]
          }
        ]
      }
      designacoes_suporte: {
        Row: {
          id: string
          programacao_id: string | null
          membro_id: string | null
          funcao: 'SOM' | 'MICROFONE_1' | 'MICROFONE_2' | 'INDICADOR_ENTRADA' | 'INDICADOR_AUDITORIO' | 'VIDEO' | 'PRESIDENTE' | 'LEITOR_SENTINELA'
          data: string
          created_at: string
        }
        Insert: {
          id?: string
          programacao_id?: string | null
          membro_id?: string | null
          funcao: 'SOM' | 'MICROFONE_1' | 'MICROFONE_2' | 'INDICADOR_ENTRADA' | 'INDICADOR_AUDITORIO' | 'VIDEO' | 'PRESIDENTE' | 'LEITOR_SENTINELA'
          data: string
          created_at?: string
        }
        Update: {
          id?: string
          programacao_id?: string | null
          membro_id?: string | null
          funcao?: 'SOM' | 'MICROFONE_1' | 'MICROFONE_2' | 'INDICADOR_ENTRADA' | 'INDICADOR_AUDITORIO' | 'VIDEO' | 'PRESIDENTE' | 'LEITOR_SENTINELA'
          data?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "designacoes_suporte_programacao_id_fkey"
            columns: ["programacao_id"]
            referencedRelation: "programacao_semanal"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "designacoes_suporte_membro_id_fkey"
            columns: ["membro_id"]
            referencedRelation: "membros"
            referencedColumns: ["id"]
          }
        ]
      }
      escala_limpeza: {
        Row: {
          id: string
          data_inicio: string
          grupo_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          data_inicio: string
          grupo_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          data_inicio?: string
          grupo_id?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "escala_limpeza_grupo_id_fkey"
            columns: ["grupo_id"]
            referencedRelation: "grupos_servico"
            referencedColumns: ["id"]
          }
        ]
      }
      temas: {
        Row: {
          id: string
          numero: number | null
          titulo: string
          tipo: string
          ano: number | null
          created_at: string
        }
        Insert: {
          id?: string
          numero?: number | null
          titulo: string
          tipo?: string
          ano?: number | null
          created_at?: string
        }
        Update: {
          id?: string
          numero?: number | null
          titulo?: string
          tipo?: string
          ano?: number | null
          created_at?: string
        }
        Relationships: []
      }
      colaboradores_externos: {
        Row: {
          id: string
          nome: string
          contato: string | null
          funcao: string
          created_at: string
        }
        Insert: {
          id?: string
          nome: string
          contato?: string | null
          funcao: string
          created_at?: string
        }
        Update: {
          id?: string
          nome?: string
          contato?: string | null
          funcao?: string
          created_at?: string
        }
        Relationships: []
      }
      oradores_visitantes: {
        Row: {
          id: string
          nome: string
          congregacao: string
          cidade: string
          telefone: string | null
          created_at: string
        }
        Insert: {
          id?: string
          nome: string
          congregacao: string
          cidade: string
          telefone?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          nome?: string
          congregacao?: string
          cidade?: string
          telefone?: string | null
          created_at?: string
        }
        Relationships: []
      }
      membros_temas: {
        Row: {
          id: string
          membro_id: string
          tema_id: string
          created_at: string
          is_paused: boolean
        }
        Insert: {
          id?: string
          membro_id: string
          tema_id: string
          created_at?: string
          is_paused?: boolean
        }
        Update: {
          id?: string
          membro_id?: string
          tema_id?: string
          created_at?: string
          is_paused?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "membros_temas_membro_id_fkey"
            columns: ["membro_id"]
            referencedRelation: "membros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "membros_temas_tema_id_fkey"
            columns: ["tema_id"]
            referencedRelation: "temas"
            referencedColumns: ["id"]
          }
        ]
      }
      agenda_discursos_locais: {
        Row: {
          id: string
          data: string
          orador_local_id: string | null
          orador_visitante_id: string | null
          tema_id: string
          cantico: number | null
          tem_midia: boolean
          created_at: string
        }
        Insert: {
          id?: string
          data: string
          orador_local_id?: string | null
          orador_visitante_id?: string | null
          tema_id: string
          cantico?: number | null
          tem_midia?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          data?: string
          orador_local_id?: string | null
          orador_visitante_id?: string | null
          tema_id?: string
          cantico?: number | null
          tem_midia?: boolean
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_discursos_locais_orador_local_id_fkey"
            columns: ["orador_local_id"]
            referencedRelation: "membros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agenda_discursos_locais_orador_visitante_id_fkey"
            columns: ["orador_visitante_id"]
            referencedRelation: "oradores_visitantes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agenda_discursos_locais_tema_id_fkey"
            columns: ["tema_id"]
            referencedRelation: "temas"
            referencedColumns: ["id"]
          }
        ]
      }
      agenda_discursos_fora: {
        Row: {
          id: string
          data: string
          orador_id: string
          destino_cidade: string
          destino_congregacao: string
          horario: string
          tema_id: string
          created_at: string
        }
        Insert: {
          id?: string
          data: string
          orador_id: string
          destino_cidade: string
          destino_congregacao: string
          horario: string
          tema_id: string
          created_at?: string
        }
        Update: {
          id?: string
          data?: string
          orador_id?: string
          destino_cidade?: string
          destino_congregacao?: string
          horario?: string
          tema_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agenda_discursos_fora_orador_id_fkey"
            columns: ["orador_id"]
            referencedRelation: "membros"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agenda_discursos_fora_tema_id_fkey"
            columns: ["tema_id"]
            referencedRelation: "temas"
            referencedColumns: ["id"]
          }
        ]
      }
      territorios: {
        Row: {
          id: string
          nome: string
          imagem_url: string
          configuracao: Json
          mapa_config?: Json | null
          referencia?: string | null
          responsavel_id?: string | null
          territorio_pessoal: boolean
          created_at: string
        }
        Insert: {
          id?: string
          nome: string
          imagem_url: string
          configuracao?: Json
          mapa_config?: Json | null
          referencia?: string | null
          responsavel_id?: string | null
          territorio_pessoal?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          nome?: string
          imagem_url?: string
          configuracao?: Json
          mapa_config?: Json | null
          referencia?: string | null
          responsavel_id?: string | null
          territorio_pessoal?: boolean
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "territorios_responsavel_id_fkey"
            columns: ["responsavel_id"]
            referencedRelation: "membros"
            referencedColumns: ["id"]
          }
        ]
      }
      visitas_ativas: {
        Row: {
          id: string
          territorio_id: string
          quadra_id: number
          data_marcacao: string
        }
        Insert: {
          id?: string
          territorio_id: string
          quadra_id: number
          data_marcacao?: string
        }
        Update: {
          id?: string
          territorio_id?: string
          quadra_id?: number
          data_marcacao?: string
        }
        Relationships: [
          {
            foreignKeyName: "visitas_ativas_territorio_id_fkey"
            columns: ["territorio_id"]
            referencedRelation: "territorios"
            referencedColumns: ["id"]
          }
        ]
      }
      historico_conclusao: {
        Row: {
          id: string
          territorio_id: string
          data_inicio: string | null
          data_fim: string
          responsavel_id: string | null
        }
        Insert: {
          id?: string
          territorio_id: string
          data_inicio?: string | null
          data_fim?: string
          responsavel_id?: string | null
        }
        Update: {
          id?: string
          territorio_id?: string
          data_inicio?: string | null
          data_fim?: string
          responsavel_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "historico_conclusao_territorio_id_fkey"
            columns: ["territorio_id"]
            referencedRelation: "territorios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historico_conclusao_responsavel_id_fkey"
            columns: ["responsavel_id"]
            referencedRelation: "membros"
            referencedColumns: ["id"]
          }
        ]
      }
      relatorios_servico: {
        Row: {
          id: string
          membro_id: string
          mes: string
          horas: number | null
          estudos: number | null
          trabalhou: boolean | null
          is_pioneiro_auxiliar: boolean | null
          qualificacao_no_relatorio: 'PUBLICADOR' | 'PIONEIRO_REGULAR' | 'PIONEIRO_AUXILIAR' | null
          membro_ativo_no_relatorio: boolean | null
          reenvio_permitido: boolean
          horas_abono: number | null
          criado_em: string
          atualizado_em: string
        }
        Insert: {
          id?: string
          membro_id: string
          mes: string
          horas?: number | null
          estudos?: number | null
          trabalhou?: boolean | null
          is_pioneiro_auxiliar?: boolean | null
          qualificacao_no_relatorio?: 'PUBLICADOR' | 'PIONEIRO_REGULAR' | 'PIONEIRO_AUXILIAR' | null
          membro_ativo_no_relatorio?: boolean | null
          reenvio_permitido?: boolean
          horas_abono?: number | null
          criado_em?: string
          atualizado_em?: string
        }
        Update: {
          id?: string
          membro_id?: string
          mes?: string
          horas?: number | null
          estudos?: number | null
          trabalhou?: boolean | null
          is_pioneiro_auxiliar?: boolean | null
          qualificacao_no_relatorio?: 'PUBLICADOR' | 'PIONEIRO_REGULAR' | 'PIONEIRO_AUXILIAR' | null
          membro_ativo_no_relatorio?: boolean | null
          reenvio_permitido?: boolean
          horas_abono?: number | null
          criado_em?: string
          atualizado_em?: string
        }
        Relationships: [
          {
            foreignKeyName: "relatorios_servico_membro_id_fkey"
            columns: ["membro_id"]
            isOneToOne: false
            referencedRelation: "membros"
            referencedColumns: ["id"]
          }
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      atualizar_membro_grupo: {
        Args: {
          p_membro_id: string
          p_grupo_id: string | null
        }
        Returns: undefined
      }
      salvar_confirmacao_designacao_habilitada: {
        Args: {
          p_habilitada: boolean
        }
        Returns: boolean
      }
      obter_confirmacao_designacao: {
        Args: {
          p_id: string
          p_membro_id: string
          p_role?: string | null
          p_tipo?: string
        }
        Returns: Json
      }
      obter_designacoes_publicas_membro: {
        Args: {
          p_membro_id: string
        }
        Returns: Json
      }
      obter_configuracao_pioneiro: {
        Args: {
          p_membro_id: string
          p_pin: string
        }
        Returns: Json
      }
      obter_conflitos_ausencia: {
        Args: { p_membro_id: string; p_data_inicio: string; p_data_fim: string }
        Returns: { data: string; designacao: string }[]
      }
      listar_membros_publicos: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          nome_completo: string
          nome_civil: string | null
          grupo_id: string | null
          is_anciao: boolean
          is_pioneiro: boolean
          is_publicador: boolean
        }[]
      }
      listar_minhas_ausencias: {
        Args: {
          p_membro_id: string
        }
        Returns: Database['public']['Tables']['membro_ausencias']['Row'][]
      }
      listar_logs_pioneiro: {
        Args: {
          p_membro_id: string
          p_pin: string
          p_data_inicio?: string | null
          p_data_fim?: string | null
        }
        Returns: Database['public']['Tables']['ministerio_logs']['Row'][]
      }
      responder_confirmacao_designacao: {
        Args: {
          p_id: string
          p_membro_id: string
          p_status: string
          p_role?: string | null
          p_tipo?: string
        }
        Returns: boolean
      }
      excluir_log_pioneiro: {
        Args: {
          p_membro_id: string
          p_pin: string
          p_log_id: string
        }
        Returns: boolean
      }
      excluir_minhas_ausencias: {
        Args: {
          p_membro_id: string
          p_ausencia_id: string
        }
        Returns: boolean
      }
      salvar_designacoes_suporte: {
        Args: {
          p_data: string
          p_programacao_id: string | null
          p_designacoes: Json
          p_presidente_id?: string | null
        }
        Returns: undefined
      }
      atualizar_minhas_ausencias: {
        Args: { p_membro_id: string; p_ausencia_id: string; p_data_inicio: string; p_data_fim: string }
        Returns: Database['public']['Tables']['membro_ausencias']['Row']
      }
      salvar_minhas_ausencias: {
        Args: {
          p_membro_id: string
          p_data_inicio: string
          p_data_fim: string
        }
        Returns: Database['public']['Tables']['membro_ausencias']['Row']
      }
      salvar_configuracao_pioneiro: {
        Args: {
          p_membro_id: string
          p_pin: string
          p_ano_servico: string
          p_saldo_inicial?: number | null
          p_data_inicio?: string | null
        }
        Returns: boolean
      }
      salvar_log_pioneiro: {
        Args: {
          p_membro_id: string
          p_pin: string
          p_data: string
          p_minutos: number
          p_categoria: string
          p_comentarios?: string | null
          p_start_time?: string | null
          p_end_time?: string | null
          p_log_id?: string | null
        }
        Returns: string
      }
      verificar_pin: {
        Args: {
          p_pin: string
        }
        Returns: {
          id: string
          nome_completo: string
          grupo_id: string | null
          is_pioneiro: boolean
        }[]
      }
      verificar_relatorio_viamembro: {
        Args: {
          p_membro_id: string
          p_mes: string
        }
        Returns: boolean
      }
      status_relatorio_viamembro: {
        Args: {
          p_membro_id: string
          p_mes: string
        }
        Returns: {
          enviado: boolean
          reenvio_permitido: boolean
          horas: number | null
          horas_abono: number | null
          estudos: number | null
          is_pioneiro_auxiliar: boolean
        }[]
      }
      permitir_reenvio_relatorio: {
        Args: {
          p_relatorio_id: string
        }
        Returns: boolean
      }
      enviar_relatorio_viamembro: {
        Args: {
          p_membro_id: string
          p_mes: string
          p_horas?: number | null
          p_estudos?: number | null
          p_trabalhou?: boolean | null
          p_is_pioneiro_auxiliar?: boolean | null
          p_horas_abono?: number | null
        }
        Returns: boolean
      }
      enviar_relatorio_viapin: {
        Args: {
          p_pin: string
          p_mes: string
          p_horas?: number | null
          p_estudos?: number | null
          p_trabalhou?: boolean | null
          p_is_pioneiro_auxiliar?: boolean | null
          p_horas_abono?: number | null
        }
        Returns: boolean
      }
    }
    Enums: {
      perfil_acesso: PerfilAcesso
      tipo_reuniao: TipoReuniao
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
