"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { ADMIN_MASTER_EMAIL } from "@/lib/constants"
import { CHAT_MIGRATION_SQL } from "@/lib/chat-sql"
import {
  CHAT_QUICK_REPLIES,
  type AgendamentoMetadata,
  type ChatConversa,
  type ChatDoacaoResumo,
  type ChatMensagem,
  type OrganizacaoContato,
  type OrganizacaoTipo,
  type UsuarioChatContexto,
} from "@/lib/chat-types"
import { AgendamentoModal } from "@/components/chat/agendamento-modal"
import { NovaConversaModal } from "@/components/chat/nova-conversa-modal"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "sonner"
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  CalendarClock,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Copy,
  Heart,
  MapPin,
  MessageSquare,
  MessageSquarePlus,
  Package,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Thermometer,
  Truck,
  UserCheck,
} from "lucide-react"

interface ChatWorkspaceProps {
  mode?: "dashboard" | "admin"
}

export function ChatWorkspace({ mode = "dashboard" }: ChatWorkspaceProps) {
  const searchParams = useSearchParams()
  const router = useRouter()

  const [ctx, setCtx] = useState<UsuarioChatContexto | null>(null)
  const [conversas, setConversas] = useState<ChatConversa[]>([])
  const [mensagens, setMensagens] = useState<ChatMensagem[]>([])
  const [contatos, setContatos] = useState<OrganizacaoContato[]>([])
  const [doacoes, setDoacoes] = useState<ChatDoacaoResumo[]>([])
  const [naoLidasPorConversa, setNaoLidasPorConversa] = useState<Record<number, number>>({})

  const [conversaAtivaId, setConversaAtivaId] = useState<number | null>(null)
  const [busca, setBusca] = useState("")
  const [filtroStatus, setFiltroStatus] = useState<"todas" | "ativa" | "agendada" | "concluida">("todas")
  const [textoMensagem, setTextoMensagem] = useState("")
  const [peerDigitando, setPeerDigitando] = useState<string | null>(null)

  const [carregando, setCarregando] = useState(true)
  const [carregandoMensagens, setCarregandoMensagens] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [realtimeAtivo, setRealtimeAtivo] = useState(false)
  const [tabelaAusente, setTabelaAusente] = useState(false)
  const [sqlCopiado, setSqlCopiado] = useState(false)

  const [modalNovaAberto, setModalNovaAberto] = useState(false)
  const [modalAgendamentoAberto, setModalAgendamentoAberto] = useState(false)

  const deepLinkProcessado = useRef(false)
  const mensagensEndRef = useRef<HTMLDivElement | null>(null)
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastTypingSentRef = useRef<number>(0)
  const roomChannelRef = useRef<ReturnType<ReturnType<typeof createClient>["channel"]> | null>(null)
  const conversaAtivaIdRef = useRef<number | null>(null)

  useEffect(() => {
    conversaAtivaIdRef.current = conversaAtivaId
  }, [conversaAtivaId])

  const conversaAtiva = useMemo(
    () => conversas.find((c) => c.id === conversaAtivaId) || null,
    [conversas, conversaAtivaId]
  )

  const isMissingTableError = (err: { code?: string; message?: string } | null | undefined) => {
    if (!err) return false
    const msg = (err.message || "").toLowerCase()
    return (
      err.code === "42P01" ||
      err.code === "PGRST205" ||
      msg.includes("chat_conversas") && (msg.includes("does not exist") || msg.includes("schema cache"))
    )
  }

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      mensagensEndRef.current?.scrollIntoView({ behavior: "smooth" })
    }, 60)
  }, [])

  const carregarContextoEDiretorio = useCallback(async (): Promise<UsuarioChatContexto | null> => {
    const supabase = createClient()
    const { data: authData } = await supabase.auth.getUser()
    const user = authData?.user
    if (!user) return null

    const uid = user.id
    const email = user.email || ""
    const isMaster = email.toLowerCase() === ADMIN_MASTER_EMAIL.toLowerCase()

    const [perfilRes, empPropriaRes, instPropriaRes, interProprioRes, empsRes, instsRes, interRes, doacRes] =
      await Promise.all([
        supabase.from("profiles").select("nome, tipo").eq("id", uid).maybeSingle(),
        supabase.from("empresas").select("id, nome_fantasia, razao_social, endereco, cidade, estado").eq("perfil_id", uid).maybeSingle(),
        supabase.from("instituicoes").select("id, razao_social, endereco, cidade, estado").eq("perfil_id", uid).maybeSingle(),
        supabase.from("intermediarios").select("id, razao_social, endereco, cidade, estado").eq("perfil_id", uid).maybeSingle(),
        supabase.from("empresas").select("id, nome_fantasia, razao_social, cidade, estado, endereco, perfil_id").order("id", { ascending: false }),
        supabase.from("instituicoes").select("id, razao_social, cidade, estado, endereco, perfil_id").order("id", { ascending: false }),
        supabase.from("intermediarios").select("id, razao_social, cidade, estado, endereco, perfil_id").order("id", { ascending: false }),
        supabase
          .from("doacoes")
          .select("id, codigo_rastreio, tipo_alimento, titulo, quantidade_kg, categoria, condicao_armazenamento, data_validade, status, empresa_id")
          .order("id", { ascending: false })
          .limit(60),
      ])

    const isAdmin = isMaster || perfilRes.data?.tipo === "admin"

    let tipo: OrganizacaoTipo = "empresa"
    let entidadeId: number | null = null
    let nome = perfilRes.data?.nome || email.split("@")[0] || "Organização"
    let enderecoPadrao: string | null = null

    if (empPropriaRes.data) {
      tipo = "empresa"
      entidadeId = empPropriaRes.data.id
      nome = empPropriaRes.data.nome_fantasia || empPropriaRes.data.razao_social
      enderecoPadrao = [empPropriaRes.data.endereco, empPropriaRes.data.cidade, empPropriaRes.data.estado]
        .filter(Boolean)
        .join(" - ")
    } else if (instPropriaRes.data) {
      tipo = "instituicao"
      entidadeId = instPropriaRes.data.id
      nome = instPropriaRes.data.razao_social
      enderecoPadrao = [instPropriaRes.data.endereco, instPropriaRes.data.cidade, instPropriaRes.data.estado]
        .filter(Boolean)
        .join(" - ")
    } else if (interProprioRes.data) {
      tipo = "intermediario"
      entidadeId = interProprioRes.data.id
      nome = interProprioRes.data.razao_social
      enderecoPadrao = [interProprioRes.data.endereco, interProprioRes.data.cidade, interProprioRes.data.estado]
        .filter(Boolean)
        .join(" - ")
    } else if (isAdmin) {
      tipo = "admin"
      nome = perfilRes.data?.nome || "Governança FoodCycle (Admin)"
    }

    const listaContatos: OrganizacaoContato[] = [
      ...(empsRes.data || []).map((e) => ({
        key: `empresa-${e.id}`,
        entidade_id: e.id,
        tipo: "empresa" as const,
        nome: e.nome_fantasia || e.razao_social,
        razao_social: e.razao_social,
        cidade: e.cidade || null,
        estado: e.estado || null,
        endereco: e.endereco || null,
        perfil_id: e.perfil_id || null,
      })),
      ...(instsRes.data || []).map((i) => ({
        key: `instituicao-${i.id}`,
        entidade_id: i.id,
        tipo: "instituicao" as const,
        nome: i.razao_social,
        razao_social: i.razao_social,
        cidade: i.cidade || null,
        estado: i.estado || null,
        endereco: i.endereco || null,
        perfil_id: i.perfil_id || null,
      })),
      ...(interRes.data || []).map((m) => ({
        key: `intermediario-${m.id}`,
        entidade_id: m.id,
        tipo: "intermediario" as const,
        nome: m.razao_social,
        razao_social: m.razao_social,
        cidade: m.cidade || null,
        estado: m.estado || null,
        endereco: m.endereco || null,
        perfil_id: m.perfil_id || null,
      })),
    ].filter((c) => isAdmin || !(c.tipo === tipo && c.entidade_id === entidadeId))

    setContatos(listaContatos)
    setDoacoes((doacRes.data as ChatDoacaoResumo[]) || [])

    const contextData: UsuarioChatContexto = {
      uid,
      email,
      nome,
      tipo,
      entidadeId,
      enderecoPadrao: enderecoPadrao || null,
      isAdmin,
    }
    setCtx(contextData)
    return contextData
  }, [])

  const carregarConversas = useCallback(async (userCtx?: UsuarioChatContexto | null) => {
    const supabase = createClient()
    const { data, error } = await supabase
      .from("chat_conversas")
      .select(`
        *,
        doacoes (
          id,
          codigo_rastreio,
          tipo_alimento,
          titulo,
          quantidade_kg,
          categoria,
          condicao_armazenamento,
          data_validade,
          status,
          empresa_id
        )
      `)
      .order("ultima_mensagem_em", { ascending: false })

    if (error) {
      if (isMissingTableError(error)) {
        setTabelaAusente(true)
        return []
      }
      console.error("Erro ao carregar conversas:", error)
      return []
    }

    setTabelaAusente(false)
    const lista = (data as unknown as ChatConversa[]) || []
    setConversas(lista)

    const currentUid = userCtx?.uid
    if (currentUid && lista.length > 0) {
      const { data: unreadData } = await supabase
        .from("chat_mensagens")
        .select("conversa_id")
        .eq("lida", false)
        .neq("remetente_id", currentUid)

      if (unreadData) {
        const counts: Record<number, number> = {}
        for (const row of unreadData) {
          counts[row.conversa_id] = (counts[row.conversa_id] || 0) + 1
        }
        setNaoLidasPorConversa(counts)
      }
    }

    return lista
  }, [])

  const carregarMensagens = useCallback(
    async (conversaId: number, currentUid?: string) => {
      setCarregandoMensagens(true)
      try {
        const supabase = createClient()
        const { data, error } = await supabase
          .from("chat_mensagens")
          .select("*")
          .eq("conversa_id", conversaId)
          .order("criado_em", { ascending: true })

        if (error) {
          if (isMissingTableError(error)) setTabelaAusente(true)
          else console.error("Erro ao carregar mensagens:", error)
          return
        }

        setMensagens((data as ChatMensagem[]) || [])
        scrollToBottom()

        const uid = currentUid || ctx?.uid
        if (uid) {
          await supabase
            .from("chat_mensagens")
            .update({ lida: true })
            .eq("conversa_id", conversaId)
            .eq("lida", false)
            .neq("remetente_id", uid)

          setNaoLidasPorConversa((prev) => {
            if (!prev[conversaId]) return prev
            const next = { ...prev }
            delete next[conversaId]
            return next
          })
        }
      } finally {
        setCarregandoMensagens(false)
      }
    },
    [ctx?.uid, scrollToBottom]
  )

  // Inicialização + tratamento de deep link (?doacaoId=...&solicitacaoId=...)
  useEffect(() => {
    let ativo = true

    async function init() {
      setCarregando(true)
      try {
        const userCtx = await carregarContextoEDiretorio()
        if (!ativo) return
        const lista = await carregarConversas(userCtx)
        if (!ativo) return

        const paramConvId = searchParams.get("conversaId")
        const paramDoacaoId = searchParams.get("doacaoId")
        const paramSolicitacaoId = searchParams.get("solicitacaoId")
        const paramEmpresaId = searchParams.get("empresaId")
        const paramInstituicaoId = searchParams.get("instituicaoId")

        if (paramConvId) {
          const idNum = Number(paramConvId)
          if (!Number.isNaN(idNum)) {
            setConversaAtivaId(idNum)
            return
          }
        }

        if ((paramSolicitacaoId || paramDoacaoId) && userCtx && !deepLinkProcessado.current) {
          deepLinkProcessado.current = true
          const solIdNum = paramSolicitacaoId ? Number(paramSolicitacaoId) : null
          const doacIdNum = paramDoacaoId ? Number(paramDoacaoId) : null

          const existente = lista.find(
            (c) =>
              (solIdNum && c.solicitacao_id === solIdNum) ||
              (doacIdNum && !solIdNum && c.doacao_id === doacIdNum)
          )

          if (existente) {
            setConversaAtivaId(existente.id)
            return
          }

          // Criar automaticamente a conversa vinculada à doação/solicitação
          const supabase = createClient()
          let doacaoInfo: ChatDoacaoResumo | null = null
          if (doacIdNum) {
            const { data: dData } = await supabase
              .from("doacoes")
              .select("id, codigo_rastreio, tipo_alimento, titulo, quantidade_kg, categoria, condicao_armazenamento, data_validade, status, empresa_id")
              .eq("id", doacIdNum)
              .maybeSingle()
            doacaoInfo = (dData as ChatDoacaoResumo) || null
          }

          const empIdNum = paramEmpresaId ? Number(paramEmpresaId) : doacaoInfo?.empresa_id || null
          const instIdNum = paramInstituicaoId ? Number(paramInstituicaoId) : null

          let destinoTipo: OrganizacaoTipo = "empresa"
          let destinoEntidadeId: number | null = empIdNum
          let destinoNome = "Empresa Doadora"
          let destinatarioPerfilId: string | null = null

          // Se quem clicou foi a própria empresa doadora e temos instituicaoId, conversa com a instituição
          if (userCtx.tipo === "empresa" && instIdNum) {
            const { data: instRow } = await supabase
              .from("instituicoes")
              .select("id, razao_social, perfil_id")
              .eq("id", instIdNum)
              .maybeSingle()
            if (instRow) {
              destinoTipo = "instituicao"
              destinoEntidadeId = instRow.id
              destinoNome = instRow.razao_social
              destinatarioPerfilId = instRow.perfil_id || null
            }
          } else if (empIdNum) {
            const { data: empRow } = await supabase
              .from("empresas")
              .select("id, nome_fantasia, razao_social, perfil_id")
              .eq("id", empIdNum)
              .maybeSingle()
            if (empRow) {
              destinoTipo = "empresa"
              destinoEntidadeId = empRow.id
              destinoNome = empRow.nome_fantasia || empRow.razao_social
              destinatarioPerfilId = empRow.perfil_id || null
            }
          }

          const titulo = doacaoInfo
            ? `${doacaoInfo.tipo_alimento || doacaoInfo.titulo || "Lote"} (${doacaoInfo.codigo_rastreio})`
            : `Combinação de Entrega • ${destinoNome}`

          const msgBoasVindas = doacaoInfo
            ? `Sala iniciada para combinar a retirada/entrega do lote ${doacaoInfo.codigo_rastreio} (${doacaoInfo.tipo_alimento || doacaoInfo.titulo} • ${doacaoInfo.quantidade_kg} kg).`
            : "Sala iniciada para combinar detalhes logísticos da entrega."

          const { data: novaConv, error: errConv } = await supabase
            .from("chat_conversas")
            .insert({
              titulo,
              doacao_id: doacIdNum,
              solicitacao_id: solIdNum,
              origem_tipo: userCtx.tipo,
              origem_entidade_id: userCtx.entidadeId,
              origem_nome: userCtx.nome,
              criador_perfil_id: userCtx.uid,
              destino_tipo: destinoTipo,
              destino_entidade_id: destinoEntidadeId,
              destino_nome: destinoNome,
              destinatario_perfil_id: destinatarioPerfilId,
              status: "ativa",
              ultima_mensagem: msgBoasVindas,
              ultima_mensagem_em: new Date().toISOString(),
            })
            .select("*")
            .single()

          if (!errConv && novaConv) {
            await supabase.from("chat_mensagens").insert({
              conversa_id: novaConv.id,
              remetente_id: userCtx.uid,
              remetente_nome: userCtx.nome,
              remetente_tipo: userCtx.tipo,
              conteudo: msgBoasVindas,
              tipo_mensagem: "sistema",
              lida: false,
            })

            await carregarConversas(userCtx)
            setConversaAtivaId(novaConv.id)
            router.replace(mode === "admin" ? "/admin/chat" : "/dashboard/chat")
            return
          }
        }

        if (lista.length > 0) {
          setConversaAtivaId((prev) => prev || lista[0].id)
        }
      } finally {
        if (ativo) setCarregando(false)
      }
    }

    init()
    return () => {
      ativo = false
    }
  }, [carregarContextoEDiretorio, carregarConversas, mode, router, searchParams])

  // Carrega mensagens quando muda a conversa ativa
  useEffect(() => {
    if (conversaAtivaId && !tabelaAusente) {
      carregarMensagens(conversaAtivaId, ctx?.uid)
      setPeerDigitando(null)
    } else {
      setMensagens([])
    }
  }, [conversaAtivaId, tabelaAusente, carregarMensagens, ctx?.uid])

  // Supabase Realtime global (postgres_changes em chat_conversas e chat_mensagens)
  useEffect(() => {
    if (tabelaAusente || !ctx?.uid) return

    const supabase = createClient()
    const channelName = `foodcycle-chat-global-${Date.now()}-${Math.random().toString(36).slice(2)}`
    const channel = supabase
      .channel(channelName)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "chat_conversas" },
        () => {
          carregarConversas(ctx)
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_mensagens" },
        (payload) => {
          const novaMsg = payload.new as ChatMensagem
          if (!novaMsg) return

          carregarConversas(ctx)

          if (novaMsg.conversa_id === conversaAtivaIdRef.current) {
            setMensagens((prev) => {
              if (prev.some((m) => m.id === novaMsg.id)) return prev
              return [...prev, novaMsg]
            })
            scrollToBottom()

            if (novaMsg.remetente_id !== ctx.uid) {
              supabase
                .from("chat_mensagens")
                .update({ lida: true })
                .eq("id", novaMsg.id)
            }
          } else if (novaMsg.remetente_id !== ctx.uid) {
            toast.info(`💬 Nova mensagem de ${novaMsg.remetente_nome}`, {
              description: novaMsg.conteudo.slice(0, 90),
              duration: 4500,
            })
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "chat_mensagens" },
        (payload) => {
          const atualizada = payload.new as ChatMensagem
          if (!atualizada || atualizada.conversa_id !== conversaAtivaIdRef.current) return
          setMensagens((prev) => prev.map((m) => (m.id === atualizada.id ? atualizada : m)))
        }
      )
      .subscribe((status) => {
        setRealtimeAtivo(status === "SUBSCRIBED")
      })

    return () => {
      supabase.removeChannel(channel)
    }
  }, [tabelaAusente, ctx, carregarConversas, scrollToBottom])

  // Canal Realtime por sala para indicador "digitando..." e broadcast imediato
  useEffect(() => {
    if (!conversaAtivaId || tabelaAusente || !ctx?.uid) return

    const supabase = createClient()
    const room = supabase.channel(`foodcycle-chat-room-${conversaAtivaId}`)
    roomChannelRef.current = room

    room
      .on("broadcast", { event: "typing" }, (payload) => {
        const data = payload?.payload as { uid?: string; nome?: string }
        if (!data?.uid || data.uid === ctx.uid) return
        setPeerDigitando(data.nome || "Organização parceira")
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
        typingTimeoutRef.current = setTimeout(() => setPeerDigitando(null), 2600)
      })
      .on("broadcast", { event: "sync_msg" }, () => {
        carregarMensagens(conversaAtivaId, ctx.uid)
        carregarConversas(ctx)
      })
      .subscribe()

    return () => {
      roomChannelRef.current = null
      supabase.removeChannel(room)
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
    }
  }, [conversaAtivaId, tabelaAusente, ctx, carregarMensagens, carregarConversas])

  const emitirTyping = () => {
    if (!roomChannelRef.current || !ctx) return
    const agora = Date.now()
    if (agora - lastTypingSentRef.current < 1500) return
    lastTypingSentRef.current = agora
    roomChannelRef.current.send({
      type: "broadcast",
      event: "typing",
      payload: { uid: ctx.uid, nome: ctx.nome },
    })
  }

  const emitirSyncSala = () => {
    if (!roomChannelRef.current) return
    roomChannelRef.current.send({
      type: "broadcast",
      event: "sync_msg",
      payload: { timestamp: Date.now() },
    })
  }

  const enviarMensagemTexto = async (conteudoCustom?: string) => {
    const texto = (conteudoCustom ?? textoMensagem).trim()
    if (!texto || !conversaAtivaId || !ctx || enviando) return

    setEnviando(true)
    if (!conteudoCustom) setTextoMensagem("")

    try {
      const supabase = createClient()
      const { data: msgCriada, error: msgErr } = await supabase
        .from("chat_mensagens")
        .insert({
          conversa_id: conversaAtivaId,
          remetente_id: ctx.uid,
          remetente_nome: ctx.nome,
          remetente_tipo: ctx.tipo,
          conteudo: texto,
          tipo_mensagem: "texto",
          lida: false,
        })
        .select("*")
        .single()

      if (msgErr) throw msgErr

      await supabase
        .from("chat_conversas")
        .update({
          ultima_mensagem: texto,
          ultima_mensagem_em: new Date().toISOString(),
        })
        .eq("id", conversaAtivaId)

      if (msgCriada) {
        setMensagens((prev) => (prev.some((m) => m.id === msgCriada.id) ? prev : [...prev, msgCriada as ChatMensagem]))
        scrollToBottom()
      }

      emitirSyncSala()
      await carregarConversas(ctx)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Não foi possível enviar a mensagem."
      toast.error("Erro ao enviar mensagem", { description: msg })
      if (!conteudoCustom) setTextoMensagem(texto)
    } finally {
      setEnviando(false)
    }
  }

  const handleProporAgendamento = async (dados: Omit<AgendamentoMetadata, "status_confirmacao">) => {
    if (!conversaAtivaId || !ctx) return
    setEnviando(true)

    try {
      const supabase = createClient()
      const dataFormatada = new Date(dados.data_hora).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })

      const resumo = `📅 Proposta de retirada para ${dataFormatada} em ${dados.local}`
      const metadados: AgendamentoMetadata = {
        ...dados,
        status_confirmacao: "pendente",
      }

      const { data: msgCriada, error } = await supabase
        .from("chat_mensagens")
        .insert({
          conversa_id: conversaAtivaId,
          remetente_id: ctx.uid,
          remetente_nome: ctx.nome,
          remetente_tipo: ctx.tipo,
          conteudo: resumo,
          tipo_mensagem: "agendamento",
          metadados,
          lida: false,
        })
        .select("*")
        .single()

      if (error) throw error

      await supabase
        .from("chat_conversas")
        .update({
          ultima_mensagem: resumo,
          ultima_mensagem_em: new Date().toISOString(),
        })
        .eq("id", conversaAtivaId)

      if (msgCriada) {
        setMensagens((prev) => (prev.some((m) => m.id === msgCriada.id) ? prev : [...prev, msgCriada as ChatMensagem]))
        scrollToBottom()
      }

      setModalAgendamentoAberto(false)
      emitirSyncSala()
      await carregarConversas(ctx)
      toast.success("Proposta de entrega enviada no chat!")
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao enviar proposta."
      toast.error("Erro no agendamento", { description: msg })
    } finally {
      setEnviando(false)
    }
  }

  const confirmarAgendamentoMensagem = async (mensagem: ChatMensagem) => {
    if (!ctx || !mensagem.metadados || !conversaAtivaId) return
    setEnviando(true)

    try {
      const supabase = createClient()
      const atualizado: AgendamentoMetadata = {
        ...mensagem.metadados,
        status_confirmacao: "confirmado",
        confirmado_por: ctx.nome,
        confirmado_em: new Date().toISOString(),
      }

      const { error: msgErr } = await supabase
        .from("chat_mensagens")
        .update({ metadados: atualizado })
        .eq("id", mensagem.id)

      if (msgErr) throw msgErr

      const dataFmt = new Date(mensagem.metadados.data_hora).toLocaleString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })

      const textoSistema = `✅ Retirada confirmada por ${ctx.nome} para ${dataFmt} (${mensagem.metadados.local}).`

      await supabase
        .from("chat_conversas")
        .update({
          status: "agendada",
          data_retirada_combinada: mensagem.metadados.data_hora,
          local_retirada: mensagem.metadados.local,
          responsavel_retirada: mensagem.metadados.responsavel,
          ultima_mensagem: textoSistema,
          ultima_mensagem_em: new Date().toISOString(),
        })
        .eq("id", conversaAtivaId)

      await supabase.from("chat_mensagens").insert({
        conversa_id: conversaAtivaId,
        remetente_id: ctx.uid,
        remetente_nome: ctx.nome,
        remetente_tipo: ctx.tipo,
        conteudo: textoSistema,
        tipo_mensagem: "sistema",
        lida: false,
      })

      emitirSyncSala()
      await Promise.all([carregarMensagens(conversaAtivaId, ctx.uid), carregarConversas(ctx)])
      toast.success("Entrega combinada com sucesso!")
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Não foi possível confirmar."
      toast.error("Erro ao confirmar retirada", { description: msg })
    } finally {
      setEnviando(false)
    }
  }

  const marcarConversaConcluida = async () => {
    if (!conversaAtivaId || !ctx) return
    setEnviando(true)
    try {
      const supabase = createClient()
      const textoSistema = `🏁 Entrega marcada como concluída por ${ctx.nome}.`

      await supabase
        .from("chat_conversas")
        .update({
          status: "concluida",
          ultima_mensagem: textoSistema,
          ultima_mensagem_em: new Date().toISOString(),
        })
        .eq("id", conversaAtivaId)

      await supabase.from("chat_mensagens").insert({
        conversa_id: conversaAtivaId,
        remetente_id: ctx.uid,
        remetente_nome: ctx.nome,
        remetente_tipo: ctx.tipo,
        conteudo: textoSistema,
        tipo_mensagem: "sistema",
        lida: false,
      })

      emitirSyncSala()
      await Promise.all([carregarMensagens(conversaAtivaId, ctx.uid), carregarConversas(ctx)])
      toast.success("Ciclo logístico concluído no chat!")
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao concluir conversa."
      toast.error("Erro", { description: msg })
    } finally {
      setEnviando(false)
    }
  }

  const handleCriarConversa = async ({
    contato,
    doacao,
    titulo,
    mensagemInicial,
  }: {
    contato: OrganizacaoContato
    doacao: ChatDoacaoResumo | null
    titulo: string
    mensagemInicial: string
  }) => {
    if (!ctx) return
    setEnviando(true)

    try {
      const supabase = createClient()
      const { data: novaConv, error: errConv } = await supabase
        .from("chat_conversas")
        .insert({
          titulo,
          doacao_id: doacao?.id || null,
          solicitacao_id: null,
          origem_tipo: ctx.tipo,
          origem_entidade_id: ctx.entidadeId,
          origem_nome: ctx.nome,
          criador_perfil_id: ctx.uid,
          destino_tipo: contato.tipo,
          destino_entidade_id: contato.entidade_id,
          destino_nome: contato.nome,
          destinatario_perfil_id: contato.perfil_id,
          status: "ativa",
          ultima_mensagem: mensagemInicial,
          ultima_mensagem_em: new Date().toISOString(),
        })
        .select("*")
        .single()

      if (errConv) throw errConv

      await supabase.from("chat_mensagens").insert({
        conversa_id: novaConv.id,
        remetente_id: ctx.uid,
        remetente_nome: ctx.nome,
        remetente_tipo: ctx.tipo,
        conteudo: mensagemInicial,
        tipo_mensagem: "texto",
        lida: false,
      })

      setModalNovaAberto(false)
      await carregarConversas(ctx)
      setConversaAtivaId(novaConv.id)
      toast.success(`Conversa iniciada com ${contato.nome}!`)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao criar conversa."
      toast.error("Falha ao abrir conversa", { description: msg })
    } finally {
      setEnviando(false)
    }
  }

  const copiarSqlMigracao = async () => {
    try {
      await navigator.clipboard.writeText(CHAT_MIGRATION_SQL)
      setSqlCopiado(true)
      toast.success("SQL copiado! Cole no SQL Editor do Supabase e clique em Run.")
      setTimeout(() => setSqlCopiado(false), 3000)
    } catch {
      toast.error("Não foi possível copiar automaticamente. Abra database/migration_chat.sql.")
    }
  }

  const obterNomeParceiro = (c: ChatConversa) => {
    if (!ctx) return c.destino_nome
    if (ctx.isAdmin && c.criador_perfil_id !== ctx.uid) {
      return `${c.origem_nome} ↔ ${c.destino_nome}`
    }
    const souOrigem =
      c.criador_perfil_id === ctx.uid ||
      (c.origem_tipo === ctx.tipo && c.origem_entidade_id !== null && c.origem_entidade_id === ctx.entidadeId)
    return souOrigem ? c.destino_nome : c.origem_nome
  }

  const obterTipoParceiro = (c: ChatConversa): OrganizacaoTipo => {
    if (!ctx) return c.destino_tipo
    const souOrigem =
      c.criador_perfil_id === ctx.uid ||
      (c.origem_tipo === ctx.tipo && c.origem_entidade_id !== null && c.origem_entidade_id === ctx.entidadeId)
    return souOrigem ? c.destino_tipo : c.origem_tipo
  }

  const conversasFiltradas = useMemo(() => {
    const t = busca.trim().toLowerCase()
    return conversas.filter((c) => {
      const matchStatus = filtroStatus === "todas" || c.status === filtroStatus
      const matchBusca =
        !t ||
        c.titulo.toLowerCase().includes(t) ||
        c.origem_nome.toLowerCase().includes(t) ||
        c.destino_nome.toLowerCase().includes(t) ||
        (c.doacoes?.codigo_rastreio || "").toLowerCase().includes(t) ||
        (c.doacoes?.tipo_alimento || "").toLowerCase().includes(t)
      return matchStatus && matchBusca
    })
  }, [conversas, filtroStatus, busca])

  const renderStatusPill = (status: ChatConversa["status"]) => {
    if (status === "agendada") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30">
          <CalendarClock className="h-3 w-3" />
          Entrega Combinada
        </span>
      )
    }
    if (status === "concluida") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-blue-500/15 text-blue-600 dark:text-blue-300 border border-blue-500/30">
          <CheckCircle2 className="h-3 w-3" />
          Concluída
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30">
        <Clock className="h-3 w-3" />
        Em Negociação
      </span>
    )
  }

  const renderOrgIcon = (tipo: OrganizacaoTipo) => {
    if (tipo === "instituicao") return Heart
    if (tipo === "intermediario") return Truck
    if (tipo === "admin") return ShieldCheck
    return Building2
  }

  const formatHora = (iso: string) =>
    new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })

  const accentBadge =
    mode === "admin"
      ? "bg-purple-100 dark:bg-purple-950/80 border-purple-300 dark:border-purple-800/50 text-purple-700 dark:text-purple-300"
      : "bg-emerald-100 dark:bg-emerald-950/80 border-emerald-300 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300"

  if (tabelaAusente) {
    return (
      <div className="space-y-6 max-w-3xl mx-auto">
        <div className="rounded-3xl border border-amber-500/40 bg-white dark:bg-[#0A241F]/80 p-8 shadow-xl space-y-5">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-500">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white font-serif">
                Ative as Tabelas de Chat no Supabase (1 passo)
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                O módulo de chat já está pronto no código, mas as tabelas{" "}
                <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-black/40 text-emerald-600 dark:text-emerald-400">
                  chat_conversas
                </code>{" "}
                e{" "}
                <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-black/40 text-emerald-600 dark:text-emerald-400">
                  chat_mensagens
                </code>{" "}
                ainda não foram criadas no seu banco Supabase.
              </p>
            </div>
          </div>

          <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#071B17] p-4 rounded-2xl border border-slate-200 dark:border-emerald-950">
            <li>Clique em <strong>Copiar SQL da Migração</strong> abaixo (ou abra <code>database/migration_chat.sql</code>).</li>
            <li>Acesse seu projeto no <strong>Supabase Dashboard → SQL Editor</strong>.</li>
            <li>Cole o código e clique em <strong>Run</strong>.</li>
            <li>Volte aqui e clique em <strong>Verificar Conexão</strong>.</li>
          </ol>

          <div className="flex flex-wrap gap-3">
            <Button onClick={copiarSqlMigracao} className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold gap-2">
              {sqlCopiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {sqlCopiado ? "SQL Copiado!" : "Copiar SQL da Migração"}
            </Button>
            <Button
              variant="outline"
              onClick={() => carregarConversas(ctx)}
              className="border-slate-300 dark:border-emerald-900 gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              Verificar Conexão
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      {/* Header da Página */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between pb-5 border-b border-slate-200 dark:border-emerald-950/60">
        <div>
          <div className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10px] font-mono mb-1.5 ${accentBadge}`}>
            <Sparkles className="h-3 w-3" />
            Comunicação & Logística Colaborativa • PNCPDA
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white font-serif">
            {mode === "admin" ? "Mediação & Chat de Entregas" : "Chat de Entregas entre Empresas"}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {ctx
              ? `Conectado como ${ctx.nome} — combine horários, endereços, responsáveis e cadeia fria em tempo real.`
              : "Conectando sessão para comunicação logística em tempo real."}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-mono bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300">
            <span className={`h-2 w-2 rounded-full ${realtimeAtivo ? "bg-emerald-500 animate-pulse" : "bg-amber-400"}`} />
            {realtimeAtivo ? "Chat Realtime Online" : "Sincronizando..."}
          </div>

          <Button
            onClick={() => setModalNovaAberto(true)}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs h-9.5 px-4 shadow-md shadow-emerald-950/20 cursor-pointer"
          >
            <MessageSquarePlus className="h-4 w-4 mr-1.5" />
            Nova Conversa
          </Button>
        </div>
      </div>

      {/* Container Split-Pane */}
      <div className="grid grid-cols-1 lg:grid-cols-12 rounded-3xl border border-slate-200 dark:border-emerald-950/80 bg-white dark:bg-[#040E0B]/85 shadow-2xl overflow-hidden min-h-[620px] lg:h-[calc(100vh-220px)]">
        {/* Coluna Esquerda: Lista de Conversas */}
        <aside
          className={`lg:col-span-4 border-r border-slate-200 dark:border-emerald-950/60 flex flex-col bg-slate-50/70 dark:bg-[#071B17]/60 ${
            conversaAtiva ? "hidden lg:flex" : "flex"
          }`}
        >
          <div className="p-4 space-y-3 border-b border-slate-200 dark:border-emerald-950/60">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Buscar empresa, alimento ou rastreio..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-9 h-9 text-xs bg-white dark:bg-[#040E0B] border-slate-200 dark:border-emerald-900/60 rounded-xl"
              />
            </div>

            <div className="flex gap-1 overflow-x-auto pb-0.5">
              {[
                { id: "todas", label: "Todas" },
                { id: "ativa", label: "Ativas" },
                { id: "agendada", label: "Combinadas" },
                { id: "concluida", label: "Concluídas" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setFiltroStatus(tab.id as typeof filtroStatus)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    filtroStatus === tab.id
                      ? "bg-emerald-600 text-white"
                      : "text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-emerald-950/60"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-200/80 dark:divide-emerald-950/50">
            {carregando ? (
              <div className="p-8 text-center text-xs font-mono text-emerald-500">
                Carregando conversas...
              </div>
            ) : conversasFiltradas.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <MessageSquare className="h-10 w-10 text-emerald-500/40 mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    Nenhuma conversa por aqui
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Inicie uma conversa com outra empresa doadora ou instituição para combinar retirada, endereço e horário.
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => setModalNovaAberto(true)}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs"
                >
                  <MessageSquarePlus className="h-3.5 w-3.5 mr-1.5" />
                  Iniciar Primeiro Chat
                </Button>
              </div>
            ) : (
              conversasFiltradas.map((c) => {
                const selecionada = c.id === conversaAtivaId
                const parceiroNome = obterNomeParceiro(c)
                const parceiroTipo = obterTipoParceiro(c)
                const Icon = renderOrgIcon(parceiroTipo)
                const naoLidas = naoLidasPorConversa[c.id] || 0

                return (
                  <button
                    key={c.id}
                    onClick={() => setConversaAtivaId(c.id)}
                    className={`w-full p-4 text-left transition-all cursor-pointer flex items-start gap-3 ${
                      selecionada
                        ? "bg-emerald-50 dark:bg-emerald-950/70 border-l-4 border-l-emerald-500"
                        : "hover:bg-slate-100/80 dark:hover:bg-[#0A241F]/50"
                    }`}
                  >
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                        parceiroTipo === "instituicao"
                          ? "bg-amber-500/15 border-amber-500/30 text-amber-600 dark:text-amber-400"
                          : parceiroTipo === "intermediario"
                          ? "bg-sky-500/15 border-sky-500/30 text-sky-600 dark:text-sky-400"
                          : "bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {parceiroNome}
                        </p>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          {formatHora(c.ultima_mensagem_em)}
                        </span>
                      </div>

                      <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 truncate">
                        {c.doacoes
                          ? `${c.doacoes.codigo_rastreio} • ${c.doacoes.tipo_alimento || c.doacoes.titulo} (${c.doacoes.quantidade_kg} kg)`
                          : c.titulo}
                      </p>

                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {c.ultima_mensagem || "Sem mensagens ainda"}
                        </p>
                        {naoLidas > 0 && (
                          <span className="shrink-0 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-500 px-1.5 text-[10px] font-bold text-white">
                            {naoLidas}
                          </span>
                        )}
                      </div>

                      <div className="pt-0.5">{renderStatusPill(c.status)}</div>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </aside>

        {/* Coluna Direita: Mensagens da Conversa Ativa */}
        <section
          className={`lg:col-span-8 flex flex-col bg-white dark:bg-[#040E0B] ${
            !conversaAtiva ? "hidden lg:flex" : "flex"
          }`}
        >
          {!conversaAtiva ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
              <div className="h-16 w-16 rounded-3xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-500">
                <MessageSquare className="h-8 w-8" />
              </div>
              <div className="max-w-md space-y-1.5">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white font-serif">
                  Selecione uma conversa ou inicie um novo chat
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Aqui empresas doadoras, instituições e transportadores alinham horários de coleta, endereço das docas e condições térmicas dos lotes.
                </p>
              </div>
              <Button
                onClick={() => setModalNovaAberto(true)}
                className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs"
              >
                <MessageSquarePlus className="h-4 w-4 mr-1.5" />
                Nova Conversa
              </Button>
            </div>
          ) : (
            <>
              {/* Cabeçalho da Conversa Ativa */}
              <div className="p-4 border-b border-slate-200 dark:border-emerald-950/60 bg-slate-50/80 dark:bg-[#071B17]/80 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => setConversaAtivaId(null)}
                      className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-emerald-900 text-slate-600 dark:text-slate-300"
                      aria-label="Voltar para conversas"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </button>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                          {obterNomeParceiro(conversaAtiva)}
                        </h2>
                        {renderStatusPill(conversaAtiva.status)}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {conversaAtiva.titulo}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {conversaAtiva.status !== "concluida" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setModalAgendamentoAberto(true)}
                        className="h-8.5 text-xs border-emerald-500/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 cursor-pointer"
                      >
                        <CalendarClock className="h-3.5 w-3.5 mr-1.5" />
                        Combinar Entrega
                      </Button>
                    )}

                    {conversaAtiva.status === "agendada" && (
                      <Button
                        size="sm"
                        onClick={marcarConversaConcluida}
                        disabled={enviando}
                        className="h-8.5 text-xs bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                        Concluir Entrega
                      </Button>
                    )}
                  </div>
                </div>

                {/* Faixa do Lote Vinculado e/ou Entrega Combinada */}
                <div className="flex flex-wrap gap-2">
                  {conversaAtiva.doacoes && (
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-[#040E0B] border border-slate-200 dark:border-emerald-900/60 text-[11px]">
                      <Package className="h-3.5 w-3.5 text-emerald-500" />
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {conversaAtiva.doacoes.codigo_rastreio}
                      </span>
                      <span className="text-slate-600 dark:text-slate-300">
                        {conversaAtiva.doacoes.tipo_alimento || conversaAtiva.doacoes.titulo} •{" "}
                        <strong>{conversaAtiva.doacoes.quantidade_kg} kg</strong>
                      </span>
                      {conversaAtiva.doacoes.condicao_armazenamento && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-600 dark:text-sky-300 font-mono">
                          {conversaAtiva.doacoes.condicao_armazenamento}
                        </span>
                      )}
                    </div>
                  )}

                  {conversaAtiva.data_retirada_combinada && (
                    <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-700 dark:text-emerald-300">
                      <Truck className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        <strong>Retirada:</strong>{" "}
                        {new Date(conversaAtiva.data_retirada_combinada).toLocaleString("pt-BR", {
                          day: "2-digit",
                          month: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                        {conversaAtiva.local_retirada ? ` • ${conversaAtiva.local_retirada}` : ""}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Área de Mensagens */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-slate-50/40 dark:bg-[#040E0B]">
                {carregandoMensagens ? (
                  <div className="flex h-full items-center justify-center text-xs font-mono text-emerald-500">
                    Carregando histórico da conversa...
                  </div>
                ) : mensagens.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-xs text-slate-400">
                    Envie a primeira mensagem para iniciar a combinação logística.
                  </div>
                ) : (
                  mensagens.map((msg) => {
                    const isMine = ctx?.uid === msg.remetente_id

                    if (msg.tipo_mensagem === "sistema") {
                      return (
                        <div key={msg.id} className="flex justify-center py-1">
                          <div className="max-w-lg rounded-full bg-slate-200/80 dark:bg-[#0A241F] border border-slate-300 dark:border-emerald-900/50 px-4 py-1.5 text-[11px] text-slate-700 dark:text-slate-300 text-center">
                            {msg.conteudo}
                          </div>
                        </div>
                      )
                    }

                    if (msg.tipo_mensagem === "agendamento" && msg.metadados) {
                      const meta = msg.metadados
                      const confirmado = meta.status_confirmacao === "confirmado"
                      return (
                        <div key={msg.id} className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
                          <div
                            className={`max-w-md w-full rounded-2xl border p-4 space-y-3 shadow-md ${
                              confirmado
                                ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-400/50"
                                : "bg-white dark:bg-[#071B17] border-amber-500/40"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                                <CalendarClock
                                  className={`h-4 w-4 ${confirmado ? "text-emerald-500" : "text-amber-500"}`}
                                />
                                Proposta de Retirada / Entrega
                              </div>
                              <span
                                className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-semibold ${
                                  confirmado
                                    ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                                    : "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                                }`}
                              >
                                {confirmado ? "Confirmado ✓" : "Aguardando Confirmação"}
                              </span>
                            </div>

                            <div className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                              <p className="flex items-center gap-2">
                                <Clock className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                                <span>
                                  <strong>Data/Hora:</strong>{" "}
                                  {new Date(meta.data_hora).toLocaleString("pt-BR", {
                                    day: "2-digit",
                                    month: "2-digit",
                                    year: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </span>
                              </p>
                              <p className="flex items-center gap-2">
                                <MapPin className="h-3.5 w-3.5 text-amber-500 shrink-0" />
                                <span>
                                  <strong>Local:</strong> {meta.local}
                                </span>
                              </p>
                              <p className="flex items-center gap-2">
                                <UserCheck className="h-3.5 w-3.5 text-sky-500 shrink-0" />
                                <span>
                                  <strong>Responsável:</strong> {meta.responsavel}
                                  {meta.veiculo ? ` • ${meta.veiculo}` : ""}
                                </span>
                              </p>
                              {meta.condicao_termica && (
                                <p className="flex items-center gap-2">
                                  <Thermometer className="h-3.5 w-3.5 text-purple-500 shrink-0" />
                                  <span>
                                    <strong>Armazenamento:</strong> {meta.condicao_termica}
                                  </span>
                                </p>
                              )}
                              {meta.observacoes && (
                                <p className="rounded-xl bg-slate-100 dark:bg-black/25 p-2 text-[11px] italic">
                                  &ldquo;{meta.observacoes}&rdquo;
                                </p>
                              )}
                            </div>

                            <div className="flex items-center justify-between pt-1 border-t border-slate-200 dark:border-emerald-900/40">
                              <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                Enviado por {msg.remetente_nome} • {formatHora(msg.criado_em)}
                              </span>

                              {!confirmado && (!isMine || ctx?.isAdmin) && (
                                <Button
                                  size="sm"
                                  onClick={() => confirmarAgendamentoMensagem(msg)}
                                  disabled={enviando}
                                  className="h-7.5 text-[11px] bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                                  Confirmar Retirada
                                </Button>
                              )}
                            </div>
                          </div>
                        </div>
                      )
                    }

                    return (
                      <div key={msg.id} className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
                        <div
                          className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 shadow-sm space-y-1 ${
                            isMine
                              ? "bg-gradient-to-br from-emerald-600 to-emerald-700 text-white rounded-br-sm"
                              : "bg-white dark:bg-[#0A241F] border border-slate-200 dark:border-emerald-900/60 text-slate-900 dark:text-slate-100 rounded-bl-sm"
                          }`}
                        >
                          {!isMine && (
                            <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                              {msg.remetente_nome}
                            </p>
                          )}
                          <p className="text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap break-words">
                            {msg.conteudo}
                          </p>
                          <div
                            className={`flex items-center justify-end gap-1 text-[10px] ${
                              isMine ? "text-emerald-100/80" : "text-slate-400"
                            }`}
                          >
                            <span>{formatHora(msg.criado_em)}</span>
                            {isMine && <CheckCheck className={`h-3 w-3 ${msg.lida ? "text-sky-200" : "opacity-70"}`} />}
                          </div>
                        </div>
                      </div>
                    )
                  })
                )}

                {peerDigitando && (
                  <div className="flex justify-start">
                    <div className="rounded-2xl bg-slate-200/70 dark:bg-[#0A241F] px-3.5 py-2 text-[11px] text-slate-600 dark:text-emerald-300 font-mono animate-pulse">
                      {peerDigitando} está digitando...
                    </div>
                  </div>
                )}

                <div ref={mensagensEndRef} />
              </div>

              {/* Respostas Rápidas + Composer */}
              <div className="p-3 sm:p-4 border-t border-slate-200 dark:border-emerald-950/60 bg-slate-50/80 dark:bg-[#071B17]/80 space-y-2.5">
                {conversaAtiva.status !== "concluida" && (
                  <div className="flex gap-1.5 overflow-x-auto pb-1">
                    {CHAT_QUICK_REPLIES.map((sugestao) => (
                      <button
                        key={sugestao}
                        type="button"
                        onClick={() => setTextoMensagem(sugestao)}
                        className="shrink-0 px-2.5 py-1 rounded-full text-[11px] bg-white dark:bg-[#040E0B] border border-slate-200 dark:border-emerald-900/60 text-slate-600 dark:text-slate-300 hover:border-emerald-500 hover:text-emerald-600 dark:hover:text-emerald-300 transition-colors cursor-pointer"
                      >
                        {sugestao}
                      </button>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    enviarMensagemTexto()
                  }}
                  className="flex items-end gap-2"
                >
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => setModalAgendamentoAberto(true)}
                    disabled={conversaAtiva.status === "concluida"}
                    title="Propor data e local de entrega"
                    className="h-10 w-10 shrink-0 rounded-xl border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#040E0B] text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                  >
                    <CalendarClock className="h-4 w-4" />
                  </Button>

                  <Textarea
                    value={textoMensagem}
                    onChange={(e) => {
                      setTextoMensagem(e.target.value)
                      emitirTyping()
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault()
                        enviarMensagemTexto()
                      }
                    }}
                    placeholder={
                      conversaAtiva.status === "concluida"
                        ? "Entrega concluída — envie uma mensagem complementar se necessário..."
                        : "Digite sua mensagem para combinar horário, local ou logística... (Enter envia)"
                    }
                    rows={1}
                    className="min-h-10 max-h-28 resize-none bg-white dark:bg-[#040E0B] border-slate-300 dark:border-emerald-900/60 rounded-xl text-xs sm:text-sm py-2.5"
                  />

                  <Button
                    type="submit"
                    disabled={enviando || !textoMensagem.trim()}
                    className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold shrink-0 cursor-pointer"
                  >
                    <Send className="h-4 w-4 sm:mr-1.5" />
                    <span className="hidden sm:inline">Enviar</span>
                  </Button>
                </form>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Modais */}
      <NovaConversaModal
        open={modalNovaAberto}
        onOpenChange={setModalNovaAberto}
        contatos={contatos}
        doacoes={doacoes}
        criando={enviando}
        onCriar={handleCriarConversa}
      />

      <AgendamentoModal
        open={modalAgendamentoAberto}
        onOpenChange={setModalAgendamentoAberto}
        defaultLocal={conversaAtiva?.local_retirada || ctx?.enderecoPadrao}
        defaultResponsavel={ctx?.nome}
        enviando={enviando}
        onSubmit={handleProporAgendamento}
      />
    </div>
  )
}
