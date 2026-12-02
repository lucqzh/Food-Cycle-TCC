export type OrganizacaoTipo = "empresa" | "instituicao" | "intermediario" | "admin"

export interface AgendamentoMetadata {
  data_hora: string
  local: string
  responsavel: string
  veiculo?: string
  condicao_termica?: string
  observacoes?: string
  status_confirmacao: "pendente" | "confirmado" | "reagendado"
  confirmado_por?: string
  confirmado_em?: string
}

export interface ChatDoacaoResumo {
  id: number
  codigo_rastreio: string
  tipo_alimento: string | null
  titulo: string | null
  quantidade_kg: number
  categoria: string
  condicao_armazenamento: string | null
  data_validade: string
  status: string
  empresa_id: number
}

export interface ChatConversa {
  id: number
  titulo: string
  doacao_id: number | null
  solicitacao_id: number | null
  origem_tipo: OrganizacaoTipo
  origem_entidade_id: number | null
  origem_nome: string
  criador_perfil_id: string
  destino_tipo: OrganizacaoTipo
  destino_entidade_id: number | null
  destino_nome: string
  destinatario_perfil_id: string | null
  status: "ativa" | "agendada" | "concluida"
  data_retirada_combinada: string | null
  local_retirada: string | null
  responsavel_retirada: string | null
  ultima_mensagem: string | null
  ultima_mensagem_em: string
  criado_em: string
  doacoes?: ChatDoacaoResumo | null
}

export interface ChatMensagem {
  id: number
  conversa_id: number
  remetente_id: string
  remetente_nome: string
  remetente_tipo: OrganizacaoTipo
  conteudo: string
  tipo_mensagem: "texto" | "agendamento" | "sistema"
  metadados: AgendamentoMetadata | null
  lida: boolean
  criado_em: string
}

export interface OrganizacaoContato {
  key: string
  entidade_id: number
  tipo: "empresa" | "instituicao" | "intermediario"
  nome: string
  razao_social: string
  cidade: string | null
  estado: string | null
  endereco: string | null
  perfil_id: string | null
}

export interface UsuarioChatContexto {
  uid: string
  email: string
  nome: string
  tipo: OrganizacaoTipo
  entidadeId: number | null
  enderecoPadrao: string | null
  isAdmin: boolean
}

export const CHAT_QUICK_REPLIES = [
  "Qual o melhor horário para retirada do lote?",
  "Podemos enviar nosso veículo hoje às 14h.",
  "Endereço e portão de carga confirmados.",
  "Cadeia de frio / veículo refrigerado confirmado.",
  "Lote separado, higienizado e pronto para coleta!",
]
