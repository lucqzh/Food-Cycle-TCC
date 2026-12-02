"use client"

import { useMemo, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Building2, Heart, MapPin, MessageSquarePlus, Package, Search, Truck } from "lucide-react"
import type { ChatDoacaoResumo, OrganizacaoContato } from "@/lib/chat-types"

interface NovaConversaModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  contatos: OrganizacaoContato[]
  doacoes: ChatDoacaoResumo[]
  criando: boolean
  onCriar: (params: {
    contato: OrganizacaoContato
    doacao: ChatDoacaoResumo | null
    titulo: string
    mensagemInicial: string
  }) => Promise<void>
}

export function NovaConversaModal({
  open,
  onOpenChange,
  contatos,
  doacoes,
  criando,
  onCriar,
}: NovaConversaModalProps) {
  const [filtroTipo, setFiltroTipo] = useState<"todos" | "empresa" | "instituicao" | "intermediario">("todos")
  const [busca, setBusca] = useState("")
  const [selectedKey, setSelectedKey] = useState<string>("")
  const [doacaoIdStr, setDoacaoIdStr] = useState<string>("nenhuma")
  const [mensagemInicial, setMensagemInicial] = useState(
    "Olá! Gostaria de combinar os detalhes logísticos para retirada/entrega do lote de alimentos."
  )
  const [erro, setErro] = useState<string | null>(null)

  const contatosFiltrados = useMemo(() => {
    const t = busca.trim().toLowerCase()
    return contatos.filter((c) => {
      const matchTipo = filtroTipo === "todos" || c.tipo === filtroTipo
      const matchBusca =
        !t ||
        c.nome.toLowerCase().includes(t) ||
        c.razao_social.toLowerCase().includes(t) ||
        (c.cidade || "").toLowerCase().includes(t) ||
        (c.estado || "").toLowerCase().includes(t)
      return matchTipo && matchBusca
    })
  }, [contatos, filtroTipo, busca])

  const contatoSelecionado = useMemo(
    () => contatos.find((c) => c.key === selectedKey) || null,
    [contatos, selectedKey]
  )

  const doacaoSelecionada = useMemo(() => {
    if (doacaoIdStr === "nenhuma") return null
    return doacoes.find((d) => String(d.id) === doacaoIdStr) || null
  }, [doacoes, doacaoIdStr])

  const tipoLabel = (tipo: OrganizacaoContato["tipo"]) => {
    if (tipo === "empresa") return "Empresa Doadora"
    if (tipo === "instituicao") return "Instituição"
    return "Logística"
  }

  const TipoIcon = (tipo: OrganizacaoContato["tipo"]) => {
    if (tipo === "empresa") return Building2
    if (tipo === "instituicao") return Heart
    return Truck
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!contatoSelecionado) {
      setErro("Selecione a empresa ou instituição com quem deseja conversar.")
      return
    }
    if (!mensagemInicial.trim()) {
      setErro("Escreva uma mensagem inicial para iniciar o atendimento.")
      return
    }

    setErro(null)
    const titulo = doacaoSelecionada
      ? `${doacaoSelecionada.tipo_alimento || doacaoSelecionada.titulo || "Lote"} (${doacaoSelecionada.codigo_rastreio})`
      : `Logística & Entrega • ${contatoSelecionado.nome}`

    await onCriar({
      contato: contatoSelecionado,
      doacao: doacaoSelecionada,
      titulo,
      mensagemInicial: mensagemInicial.trim(),
    })

    setSelectedKey("")
    setDoacaoIdStr("nenhuma")
    setBusca("")
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-white dark:bg-[#071B17] border-slate-200 dark:border-emerald-900 text-slate-900 dark:text-white sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-bold font-serif">
            <MessageSquarePlus className="h-5 w-5 text-emerald-500" />
            Nova Conversa entre Organizações
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
            Selecione uma empresa doadora, instituição receptora ou parceiro logístico para combinar coleta e entrega.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-1 text-xs">
          {erro && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-red-600 dark:text-red-300 font-medium">
              {erro}
            </div>
          )}

          {/* Filtros de tipo de organização */}
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: "todos", label: "Todas" },
              { id: "empresa", label: "Empresas" },
              { id: "instituicao", label: "Instituições" },
              { id: "intermediario", label: "Logística" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFiltroTipo(tab.id as typeof filtroTipo)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                  filtroTipo === tab.id
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "bg-slate-100 dark:bg-[#0A241F] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-emerald-950"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Busca */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Buscar organização por nome ou cidade..."
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="pl-9 h-9 bg-slate-50 dark:bg-[#0A241F]/80 border-slate-300 dark:border-emerald-900/60"
            />
          </div>

          {/* Lista selecionável */}
          <div className="max-h-48 overflow-y-auto rounded-xl border border-slate-200 dark:border-emerald-950 divide-y divide-slate-100 dark:divide-emerald-950/60 bg-slate-50/70 dark:bg-[#040E0B]/40">
            {contatosFiltrados.length === 0 ? (
              <div className="p-6 text-center text-slate-500 dark:text-slate-400">
                Nenhuma organização encontrada para este filtro.
              </div>
            ) : (
              contatosFiltrados.map((c) => {
                const Icon = TipoIcon(c.tipo)
                const isSelected = selectedKey === c.key
                return (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => setSelectedKey(c.key)}
                    className={`w-full flex items-center justify-between gap-3 p-3 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? "bg-emerald-50 dark:bg-emerald-950/70"
                        : "hover:bg-slate-100 dark:hover:bg-[#0A241F]/60"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                          c.tipo === "empresa"
                            ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400"
                            : c.tipo === "instituicao"
                            ? "bg-amber-500/15 border-amber-500/30 text-amber-600 dark:text-amber-400"
                            : "bg-sky-500/15 border-sky-500/30 text-sky-600 dark:text-sky-400"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white truncate">{c.nome}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                          <MapPin className="h-3 w-3 shrink-0" />
                          {c.cidade && c.estado ? `${c.cidade}/${c.estado}` : "Localidade não informada"}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                        isSelected
                          ? "bg-emerald-600 text-white border-emerald-500"
                          : "bg-white dark:bg-[#071B17] text-slate-600 dark:text-slate-400 border-slate-200 dark:border-emerald-900"
                      }`}
                    >
                      {isSelected ? "Selecionada" : tipoLabel(c.tipo)}
                    </span>
                  </button>
                )
              })
            )}
          </div>

          {/* Vincular Lote opcional */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Package className="h-3.5 w-3.5 text-emerald-500" />
              Vincular Lote de Alimento (opcional)
            </label>
            <Select value={doacaoIdStr} onValueChange={setDoacaoIdStr}>
              <SelectTrigger className="h-10 bg-slate-50 dark:bg-[#0A241F]/80 border-slate-300 dark:border-emerald-900/60">
                <SelectValue placeholder="Selecione um lote (opcional)" />
              </SelectTrigger>
              <SelectContent className="bg-white dark:bg-[#071B17] border-slate-200 dark:border-emerald-900 max-h-60">
                <SelectItem value="nenhuma">Conversa geral (sem lote específico)</SelectItem>
                {doacoes.map((d) => (
                  <SelectItem key={d.id} value={String(d.id)}>
                    {d.codigo_rastreio} • {d.tipo_alimento || d.titulo || d.categoria} ({d.quantidade_kg} kg)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Mensagem inicial */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Mensagem Inicial
            </label>
            <Textarea
              value={mensagemInicial}
              onChange={(e) => setMensagemInicial(e.target.value)}
              rows={3}
              placeholder="Escreva como gostaria de combinar a entrega..."
              className="bg-slate-50 dark:bg-[#0A241F]/80 border-slate-300 dark:border-emerald-900/60 rounded-xl"
              required
            />
          </div>

          <DialogFooter className="gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={criando}
              className="border-slate-300 dark:border-emerald-950"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={criando || !contatoSelecionado}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
            >
              {criando ? "Abrindo Sala..." : "Iniciar Conversa"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
