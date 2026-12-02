"use client"

import { useEffect, useState } from "react"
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
import { CalendarClock, MapPin, Thermometer, Truck, UserCheck } from "lucide-react"
import type { AgendamentoMetadata } from "@/lib/chat-types"

interface AgendamentoModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultLocal?: string | null
  defaultResponsavel?: string | null
  enviando: boolean
  onSubmit: (dados: Omit<AgendamentoMetadata, "status_confirmacao">) => Promise<void>
}

export function AgendamentoModal({
  open,
  onOpenChange,
  defaultLocal,
  defaultResponsavel,
  enviando,
  onSubmit,
}: AgendamentoModalProps) {
  const [dataHora, setDataHora] = useState("")
  const [local, setLocal] = useState("")
  const [responsavel, setResponsavel] = useState("")
  const [veiculo, setVeiculo] = useState("")
  const [condicaoTermica, setCondicaoTermica] = useState("refrigerado")
  const [observacoes, setObservacoes] = useState("")
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      const amanha = new Date(Date.now() + 2 * 60 * 60 * 1000)
      const localIso = new Date(amanha.getTime() - amanha.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16)
      setDataHora(localIso)
      setLocal(defaultLocal || "")
      setResponsavel(defaultResponsavel || "")
      setVeiculo("")
      setCondicaoTermica("refrigerado")
      setObservacoes("")
      setErro(null)
    }
  }, [open, defaultLocal, defaultResponsavel])

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!dataHora) {
      setErro("Informe a data e horário previstos para a retirada ou entrega.")
      return
    }
    if (!local.trim()) {
      setErro("Informe o endereço ou doca de retirada/entrega.")
      return
    }
    if (!responsavel.trim()) {
      setErro("Informe o nome do responsável ou motorista.")
      return
    }

    setErro(null)
    await onSubmit({
      data_hora: new Date(dataHora).toISOString(),
      local: local.trim(),
      responsavel: responsavel.trim(),
      veiculo: veiculo.trim() || undefined,
      condicao_termica: condicaoTermica,
      observacoes: observacoes.trim() || undefined,
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-white dark:bg-[#071B17] border-slate-200 dark:border-emerald-900 text-slate-900 dark:text-white sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-bold font-serif">
            <CalendarClock className="h-5 w-5 text-emerald-500" />
            Combinar Retirada / Entrega do Alimento
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-500 dark:text-slate-400">
            Envie uma proposta estruturada de logística no chat para que a outra organização confirme data, local e condições sanitárias.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleConfirm} className="space-y-4 py-2 text-xs">
          {erro && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-red-600 dark:text-red-300 font-medium">
              {erro}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <CalendarClock className="h-3.5 w-3.5 text-emerald-500" />
                Data e Horário
              </label>
              <Input
                type="datetime-local"
                value={dataHora}
                onChange={(e) => setDataHora(e.target.value)}
                className="h-10 bg-slate-50 dark:bg-[#0A241F]/80 border-slate-300 dark:border-emerald-900/60"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <Thermometer className="h-3.5 w-3.5 text-sky-500" />
                Cadeia Térmica
              </label>
              <Select value={condicaoTermica} onValueChange={setCondicaoTermica}>
                <SelectTrigger className="h-10 bg-slate-50 dark:bg-[#0A241F]/80 border-slate-300 dark:border-emerald-900/60">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-white dark:bg-[#071B17] border-slate-200 dark:border-emerald-900">
                  <SelectItem value="refrigerado">Refrigerado (2°C a 6°C)</SelectItem>
                  <SelectItem value="congelado">Congelado (-18°C)</SelectItem>
                  <SelectItem value="ambiente">Temperatura Ambiente</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-amber-500" />
              Local / Endereço e Portão de Carga
            </label>
            <Input
              placeholder="Ex: Av. Paulista, 1000 - Doca B (Recebimento)"
              value={local}
              onChange={(e) => setLocal(e.target.value)}
              className="h-10 bg-slate-50 dark:bg-[#0A241F]/80 border-slate-300 dark:border-emerald-900/60"
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <UserCheck className="h-3.5 w-3.5 text-emerald-500" />
                Responsável pela Retirada
              </label>
              <Input
                placeholder="Nome completo / CPF ou RG"
                value={responsavel}
                onChange={(e) => setResponsavel(e.target.value)}
                className="h-10 bg-slate-50 dark:bg-[#0A241F]/80 border-slate-300 dark:border-emerald-900/60"
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <Truck className="h-3.5 w-3.5 text-purple-500" />
                Veículo / Placa (opcional)
              </label>
              <Input
                placeholder="Ex: Fiorino Baú • ABC-1D23"
                value={veiculo}
                onChange={(e) => setVeiculo(e.target.value)}
                className="h-10 bg-slate-50 dark:bg-[#0A241F]/80 border-slate-300 dark:border-emerald-900/60"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Observações Logísticas / Sanitárias
            </label>
            <Textarea
              placeholder="Ex: Levaremos caixas térmicas higienizadas. Favor deixar nota de doação separada."
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              rows={2}
              className="bg-slate-50 dark:bg-[#0A241F]/80 border-slate-300 dark:border-emerald-900/60 rounded-xl"
            />
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={enviando}
              className="border-slate-300 dark:border-emerald-950"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={enviando}
              className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
            >
              {enviando ? "Enviando Proposta..." : "Enviar Proposta no Chat"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
