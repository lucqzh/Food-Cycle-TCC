"use client"

import { useCallback, useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { broadcastMetricsUpdate } from "@/lib/donation-metrics"
import { logAdminAudit } from "@/lib/admin-audit"
import { toast } from "sonner"
import {
  Database,
  Zap,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Loader2,
  Building2,
  Heart,
  Package,
  RefreshCw,
  ShieldCheck,
} from "lucide-react"
import { Button } from "@/components/ui/button"

// ─── Dados de demonstração estritamente alinhados ao schema.sql ────────────────

const EMPRESAS_SEED = [
  {
    razao_social: "Supermercado BomPreço Ltda",
    nome_fantasia: "BomPreço Alimentos",
    cnpj: "11.222.333/0001-01",
    endereco: "Av. Paulista, 1000",
    cidade: "São Paulo",
    estado: "SP",
    cep: "01310-100",
    nivel_selo: "ouro" as const,
  },
  {
    razao_social: "Distribuidora Alimentos do Norte S.A.",
    nome_fantasia: "Norte Alimentos",
    cnpj: "22.333.444/0001-02",
    endereco: "Rua das Indústrias, 500",
    cidade: "Manaus",
    estado: "AM",
    cep: "69005-010",
    nivel_selo: "prata" as const,
  },
  {
    razao_social: "Frigorífico Central Pecuária Ltda",
    nome_fantasia: "FrigoCentral",
    cnpj: "33.444.555/0001-03",
    endereco: "Rodovia BR-163, km 12",
    cidade: "Campo Grande",
    estado: "MS",
    cep: "79002-001",
    nivel_selo: "aderente" as const,
  },
  {
    razao_social: "Padaria & Confeitaria Horizonte ME",
    nome_fantasia: "Padaria Horizonte",
    cnpj: "44.555.666/0001-04",
    endereco: "Rua da Bahia, 320",
    cidade: "Belo Horizonte",
    estado: "MG",
    cep: "30160-010",
    nivel_selo: "aderente" as const,
  },
  {
    razao_social: "Cooperativa Agro Sul Ltda",
    nome_fantasia: "AgroSul Cooperativa",
    cnpj: "55.666.777/0001-05",
    endereco: "Av. Ipiranga, 2400",
    cidade: "Porto Alegre",
    estado: "RS",
    cep: "90160-090",
    nivel_selo: "ouro" as const,
  },
  {
    razao_social: "Restaurante Industrial Nexo S.A.",
    nome_fantasia: "Nexo Refeições Coletivas",
    cnpj: "66.777.888/0001-06",
    endereco: "Rua XV de Novembro, 890",
    cidade: "Curitiba",
    estado: "PR",
    cep: "80020-310",
    nivel_selo: "prata" as const,
  },
  {
    razao_social: "Hortifrutti Frescor do Campo Ltda",
    nome_fantasia: "Frescor Horti",
    cnpj: "77.888.999/0001-07",
    endereco: "Av. Orosimbo Maia, 450",
    cidade: "Campinas",
    estado: "SP",
    cep: "13010-211",
    nivel_selo: "ouro" as const,
  },
  {
    razao_social: "Laticínios Vale Verde S.A.",
    nome_fantasia: "Laticínios Vale Verde",
    cnpj: "88.999.000/0001-08",
    endereco: "Rua Halfeld, 120",
    cidade: "Juiz de Fora",
    estado: "MG",
    cep: "36010-000",
    nivel_selo: "ouro" as const,
  },
]

const INSTITUICOES_SEED = [
  {
    razao_social: "Associação Beneficente Pão da Vida",
    cnpj: "99.111.222/0001-01",
    tipo_instituicao: "ong" as const,
    capacidade_atend: 1000,
    pessoas_atendidas: 850,
    endereco: "Rua da Solidariedade, 45",
    cidade: "São Paulo",
    estado: "SP",
    cep: "01000-000",
    responsavel_tecnico: "Dra. Helena Martins",
    alvara_sanitario: "ALV-SP-2025/9981",
  },
  {
    razao_social: "Instituição de Amparo Mãos Que Acolhem",
    cnpj: "99.222.333/0001-02",
    tipo_instituicao: "ong" as const,
    capacidade_atend: 500,
    pessoas_atendidas: 420,
    endereco: "Rua do Catete, 180",
    cidade: "Rio de Janeiro",
    estado: "RJ",
    cep: "22220-000",
    responsavel_tecnico: "Carlos Eduardo Souza",
    alvara_sanitario: "ALV-RJ-2025/1102",
  },
  {
    razao_social: "Abrigo Esperança e Fraternidade",
    cnpj: "99.333.444/0001-03",
    tipo_instituicao: "abrigo" as const,
    capacidade_atend: 200,
    pessoas_atendidas: 180,
    endereco: "Ladeira do Pelourinho, 12",
    cidade: "Salvador",
    estado: "BA",
    cep: "40026-010",
    responsavel_tecnico: "Irmã Maria Clara",
    alvara_sanitario: "ALV-BA-2025/4431",
  },
  {
    razao_social: "Centro Comunitário Raízes do Ceará",
    cnpj: "99.444.555/0001-04",
    tipo_instituicao: "comunitaria" as const,
    capacidade_atend: 400,
    pessoas_atendidas: 310,
    endereco: "Av. Beira Mar, 1050",
    cidade: "Fortaleza",
    estado: "CE",
    cep: "60165-121",
    responsavel_tecnico: "Prof. Francisco Bezerra",
    alvara_sanitario: "ALV-CE-2025/7821",
  },
  {
    razao_social: "Pastoral da Criança e Assistência Social",
    cnpj: "99.555.666/0001-05",
    tipo_instituicao: "religiosa" as const,
    capacidade_atend: 650,
    pessoas_atendidas: 560,
    endereco: "Rua da Aurora, 200",
    cidade: "Recife",
    estado: "PE",
    cep: "50050-000",
    responsavel_tecnico: "Ana Paula Albuquerque",
    alvara_sanitario: "ALV-PE-2025/5519",
  },
  {
    razao_social: "Casa de Acolhimento São Francisco de Assis",
    cnpj: "99.666.777/0001-06",
    tipo_instituicao: "abrigo" as const,
    capacidade_atend: 120,
    pessoas_atendidas: 95,
    endereco: "Travessa Padre Eutíquio, 90",
    cidade: "Belém",
    estado: "PA",
    cep: "66015-000",
    responsavel_tecnico: "Dr. Roberto Caldas",
    alvara_sanitario: "ALV-PA-2025/3340",
  },
]

const SEED_EMPRESA_CNPJS = EMPRESAS_SEED.map((e) => e.cnpj)
const SEED_INSTITUICAO_CNPJS = INSTITUICOES_SEED.map((i) => i.cnpj)

type SeedStep = {
  label: string
  status: "pending" | "running" | "done" | "error"
  count?: number
}

const INITIAL_STEPS: SeedStep[] = [
  { label: "Inserir empresas doadoras de demonstração", status: "pending" },
  { label: "Inserir instituições beneficiárias de demonstração", status: "pending" },
  { label: "Gerar lotes de doação variados", status: "pending" },
  { label: "Registrar log de auditoria", status: "pending" },
  { label: "Transmitir atualização em tempo real", status: "pending" },
]

export default function SeedPage() {
  const [steps, setSteps] = useState<SeedStep[]>(INITIAL_STEPS)
  const [running, setRunning] = useState(false)
  const [done, setDone] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [erroOperacao, setErroOperacao] = useState<string | null>(null)
  const [contagemBanco, setContagemBanco] = useState<{
    empresas: number
    instituicoes: number
    doacoes: number
  }>({ empresas: 0, instituicoes: 0, doacoes: 0 })

  const updateStep = (index: number, patch: Partial<SeedStep>) => {
    setSteps((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)))
  }

  const carregarContagemSeed = useCallback(async () => {
    try {
      const supabase = createClient()
      const [empRes, instRes] = await Promise.all([
        supabase.from("empresas").select("id").in("cnpj", SEED_EMPRESA_CNPJS),
        supabase.from("instituicoes").select("id").in("cnpj", SEED_INSTITUICAO_CNPJS),
      ])

      const empIds = (empRes.data || []).map((e) => e.id)

      const { data: descDoacoes } = await supabase
        .from("doacoes")
        .select("id")
        .ilike("descricao", "%Demonstração PNCPDA%")

      let empDoacoes: { id: number }[] = []
      if (empIds.length > 0) {
        const { data } = await supabase.from("doacoes").select("id").in("empresa_id", empIds)
        empDoacoes = data || []
      }

      const uniqueDoacoes = new Set([
        ...(descDoacoes || []).map((d) => d.id),
        ...empDoacoes.map((d) => d.id),
      ])

      setContagemBanco({
        empresas: empIds.length,
        instituicoes: (instRes.data || []).length,
        doacoes: uniqueDoacoes.size,
      })
    } catch (e) {
      console.warn("Erro ao consultar contagem da seed:", e)
    }
  }, [])

  useEffect(() => {
    carregarContagemSeed()
  }, [carregarContagemSeed])

  const handleSeed = async () => {
    setRunning(true)
    setDone(false)
    setErroOperacao(null)
    setSteps(INITIAL_STEPS.map((s) => ({ ...s, status: "pending", count: undefined })))

    const supabase = createClient()
    let empresaIds: number[] = []
    let instituicaoIds: number[] = []

    try {
      // ── STEP 0: Empresas ──────────────────────────────────────────────────
      updateStep(0, { status: "running" })

      const { data: empExistentes, error: empSelErr } = await supabase
        .from("empresas")
        .select("id, cnpj")
        .in("cnpj", SEED_EMPRESA_CNPJS)
      if (empSelErr) throw new Error(`Empresas (consulta): ${empSelErr.message}`)

      const cnpjsCadastrados = new Set((empExistentes || []).map((e) => e.cnpj))
      const dataAdesao = new Date().toISOString()
      const empresasParaInserir = EMPRESAS_SEED.filter((e) => !cnpjsCadastrados.has(e.cnpj)).map(
        (e) => ({ ...e, data_adesao_selo: dataAdesao })
      )

      if (empresasParaInserir.length > 0) {
        const { data: empData, error: empErr } = await supabase
          .from("empresas")
          .insert(empresasParaInserir)
          .select("id")
        if (empErr) throw new Error(`Empresas: ${empErr.message}`)
        empresaIds = [
          ...(empExistentes || []).map((e) => e.id),
          ...(empData || []).map((e) => e.id),
        ]
      } else {
        empresaIds = (empExistentes || []).map((e) => e.id)
      }
      updateStep(0, { status: "done", count: empresasParaInserir.length })

      // ── STEP 1: Instituições ──────────────────────────────────────────────
      updateStep(1, { status: "running" })

      const { data: instExistentes, error: instSelErr } = await supabase
        .from("instituicoes")
        .select("id, cnpj")
        .in("cnpj", SEED_INSTITUICAO_CNPJS)
      if (instSelErr) throw new Error(`Instituições (consulta): ${instSelErr.message}`)

      const cnpjsInstCadastrados = new Set((instExistentes || []).map((i) => i.cnpj))
      const instParaInserir = INSTITUICOES_SEED.filter((i) => !cnpjsInstCadastrados.has(i.cnpj))

      if (instParaInserir.length > 0) {
        const { data: instData, error: instErr } = await supabase
          .from("instituicoes")
          .insert(instParaInserir)
          .select("id")
        if (instErr) throw new Error(`Instituições: ${instErr.message}`)
        instituicaoIds = [
          ...(instExistentes || []).map((i) => i.id),
          ...(instData || []).map((i) => i.id),
        ]
      } else {
        instituicaoIds = (instExistentes || []).map((i) => i.id)
      }
      updateStep(1, { status: "done", count: instParaInserir.length })

      // ── STEP 2: Lotes de doação ───────────────────────────────────────────
      updateStep(2, { status: "running" })

      const categoriasValidas = [
        "proteina",
        "graos_cereais",
        "fruta",
        "hortalica",
        "laticinio",
        "ultraprocessado",
        "outro",
      ] as const

      const statusesValidos = [
        "disponivel",
        "disponivel",
        "disponivel",
        "reservado",
        "entregue",
        "entregue",
      ] as const

      const armazenamentos = ["ambiente", "refrigerado", "congelado"] as const

      const titulosExemplo = [
        "Lote de Arroz e Feijão Orgânico",
        "Frutas Selecionadas da Estação",
        "Cortes de Frango Congelados",
        "Hortaliças e Legumes Frescos",
        "Leite Integral e Derivados",
        "Pães e Alimentos Processados",
        "Iogurtes e Queijos Pasteurizados",
        "Maçãs e Bananas Climatizadas",
      ]

      const hoje = new Date()
      const timestampBase = Date.now().toString().slice(-6)

      const lotes = Array.from({ length: 24 }, (_, i) => {
        const validade = new Date(hoje)
        validade.setDate(hoje.getDate() + Math.floor(Math.random() * 45) + 5)
        const categoria = categoriasValidas[i % categoriasValidas.length]
        const status = statusesValidos[i % statusesValidos.length]
        const empresaId = empresaIds[i % empresaIds.length]
        const armaz = armazenamentos[i % armazenamentos.length]
        const codigo = `FC-${hoje.getFullYear()}-${timestampBase}${String(i + 1).padStart(2, "0")}`

        return {
          empresa_id: empresaId,
          codigo_rastreio: codigo,
          titulo: titulosExemplo[i % titulosExemplo.length],
          tipo_alimento: categoria.replace(/_/g, " "),
          descricao: `Lote de ${categoria.replace(/_/g, " ")} para doação em conformidade com o PNCPDA — Demonstração PNCPDA TCC`,
          categoria,
          quantidade_kg: Math.round((Math.random() * 450 + 50) * 10) / 10,
          data_validade: validade.toISOString().split("T")[0],
          armazenamento: armaz,
          condicao_armazenamento: armaz,
          destino_recomendado: "humano" as const,
          destino: "humano",
          status,
          microcoleta: false,
          termo_aceite: true,
        }
      })

      const { data: loteData, error: loteErr } = await supabase
        .from("doacoes")
        .insert(lotes)
        .select("id")
      if (loteErr) throw new Error(`Lotes: ${loteErr.message}`)
      updateStep(2, { status: "done", count: (loteData || []).length })

      // ── STEP 3: Audit log ─────────────────────────────────────────────────
      updateStep(3, { status: "running" })
      await logAdminAudit({
        acao: "SEED_DADOS_DEMONSTRACAO",
        entidade: "seed",
        detalhes: {
          empresas_cadastradas: empresaIds.length,
          instituicoes_cadastradas: instituicaoIds.length,
          lotes_gerados: (loteData || []).length,
          origem: "Painel Admin → Seed Acadêmico",
        },
      })
      updateStep(3, { status: "done" })

      // ── STEP 4: Realtime broadcast ────────────────────────────────────────
      updateStep(4, { status: "running" })
      await broadcastMetricsUpdate("Carga de demonstração (Seed TCC) inserida pelo administrador")
      updateStep(4, { status: "done" })

      setDone(true)
      await carregarContagemSeed()
      toast.success("🌱 Seed concluído com sucesso!", {
        description: `${empresaIds.length} empresas, ${instituicaoIds.length} instituições e ${(loteData || []).length} lotes prontos para a banca.`,
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      setErroOperacao(msg)
      toast.error("Erro durante o seed", { description: msg })
      setSteps((prev) => prev.map((s) => (s.status === "running" ? { ...s, status: "error" } : s)))
    } finally {
      setRunning(false)
    }
  }

  const handleClear = async () => {
    setClearing(true)
    setErroOperacao(null)
    const supabase = createClient()

    try {
      // 1. Localiza IDs das empresas de demonstração
      const { data: empSeedRows, error: empFindErr } = await supabase
        .from("empresas")
        .select("id")
        .in("cnpj", SEED_EMPRESA_CNPJS)
      if (empFindErr) throw new Error(`Erro ao buscar empresas da seed: ${empFindErr.message}`)

      const empIds = (empSeedRows || []).map((e) => e.id)

      // 2. Remove doações ligadas às empresas da seed + doações marcadas na descrição
      let totalLotesRemovidos = 0

      if (empIds.length > 0) {
        const { data: delByEmp, error: errDelEmpDoacoes } = await supabase
          .from("doacoes")
          .delete()
          .in("empresa_id", empIds)
          .select("id")
        if (errDelEmpDoacoes) {
          throw new Error(`Erro ao excluir lotes vinculados às empresas da seed: ${errDelEmpDoacoes.message}`)
        }
        totalLotesRemovidos += (delByEmp || []).length
      }

      const { data: delByDesc, error: errDelDesc } = await supabase
        .from("doacoes")
        .delete()
        .ilike("descricao", "%Demonstração PNCPDA%")
        .select("id")
      if (errDelDesc) {
        throw new Error(`Erro ao excluir lotes pela descrição: ${errDelDesc.message}`)
      }
      totalLotesRemovidos += (delByDesc || []).length

      // 3. Remove instituições da seed
      const { data: delInst, error: errDelInst } = await supabase
        .from("instituicoes")
        .delete()
        .in("cnpj", SEED_INSTITUICAO_CNPJS)
        .select("id")
      if (errDelInst) {
        throw new Error(`Erro ao excluir instituições da seed: ${errDelInst.message}`)
      }

      // 4. Remove empresas da seed
      const { data: delEmp, error: errDelEmp } = await supabase
        .from("empresas")
        .delete()
        .in("cnpj", SEED_EMPRESA_CNPJS)
        .select("id")
      if (errDelEmp) {
        throw new Error(`Erro ao excluir empresas da seed: ${errDelEmp.message}`)
      }

      const totalInstRemovidas = (delInst || []).length
      const totalEmpRemovidas = (delEmp || []).length
      const totalGeral = totalLotesRemovidos + totalInstRemovidas + totalEmpRemovidas

      if (totalGeral === 0) {
        toast.info("Nenhum dado de demonstração estava no banco para remover.")
      } else {
        await logAdminAudit({
          acao: "LIMPAR_SEED_DEMONSTRACAO",
          entidade: "seed",
          detalhes: {
            lotes_removidos: totalLotesRemovidos,
            instituicoes_removidas: totalInstRemovidas,
            empresas_removidas: totalEmpRemovidas,
            origem: "Painel Admin → Seed",
          },
        })
        await broadcastMetricsUpdate("Dados de demonstração removidos pelo administrador")
        toast.success("🧹 Dados de demonstração excluídos!", {
          description: `${totalEmpRemovidas} empresas, ${totalInstRemovidas} instituições e ${totalLotesRemovidos} lotes removidos do banco.`,
        })
      }

      setDone(false)
      setSteps(INITIAL_STEPS.map((s) => ({ ...s, status: "pending", count: undefined })))
      await carregarContagemSeed()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err)
      setErroOperacao(msg)
      toast.error("Não foi possível excluir os dados da seed", { description: msg })
    } finally {
      setClearing(false)
    }
  }

  const handleResetStatus = async () => {
    setDone(false)
    setErroOperacao(null)
    setSteps(INITIAL_STEPS.map((s) => ({ ...s, status: "pending", count: undefined })))
    await carregarContagemSeed()
    toast.info("Status das etapas reiniciado.")
  }

  const statusIcon = (s: SeedStep["status"]) => {
    if (s === "running") return <Loader2 className="h-4 w-4 animate-spin text-purple-400" />
    if (s === "done") return <CheckCircle2 className="h-4 w-4 text-emerald-500" />
    if (s === "error") return <AlertCircle className="h-4 w-4 text-red-500" />
    return <div className="h-4 w-4 rounded-full border border-slate-400 dark:border-slate-600" />
  }

  const totalNoBanco = contagemBanco.empresas + contagemBanco.instituicoes + contagemBanco.doacoes

  return (
    <div className="space-y-8 max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex flex-col gap-2">
        <div className="inline-flex items-center gap-2 rounded-full bg-purple-100 dark:bg-purple-950/80 border border-purple-300 dark:border-purple-800/40 px-3 py-1 text-xs font-mono text-purple-700 dark:text-purple-300 w-fit">
          <Database className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />
          Seed de Dados · Apresentação Acadêmica
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white font-serif">
          Carga de Dados de Demonstração
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Popula o banco com dados realistas de empresas, instituições e lotes de doação para apresentação do TCC. Todos os registros são marcados para fácil identificação e remoção posterior.
        </p>
      </div>

      {/* Stats de o que será inserido e o que existe agora no banco */}
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-3">
        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/40 bg-emerald-50/70 dark:bg-emerald-950/20 p-5 text-center">
          <Building2 className="h-6 w-6 mx-auto mb-2 text-emerald-600 dark:text-emerald-400" />
          <p className="text-2xl font-black text-slate-900 dark:text-white font-mono">{EMPRESAS_SEED.length}</p>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">Empresas Doadoras</p>
          <p className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400 mt-1">
            No banco: {contagemBanco.empresas}
          </p>
        </div>

        <div className="rounded-2xl border border-purple-200 dark:border-purple-900/40 bg-purple-50/70 dark:bg-purple-950/20 p-5 text-center">
          <Heart className="h-6 w-6 mx-auto mb-2 text-purple-600 dark:text-purple-400" />
          <p className="text-2xl font-black text-slate-900 dark:text-white font-mono">{INSTITUICOES_SEED.length}</p>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">Instituições Receptoras</p>
          <p className="text-[11px] font-mono text-purple-700 dark:text-purple-400 mt-1">
            No banco: {contagemBanco.instituicoes}
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 dark:border-amber-900/40 bg-amber-50/70 dark:bg-amber-950/20 p-5 text-center">
          <Package className="h-6 w-6 mx-auto mb-2 text-amber-600 dark:text-amber-400" />
          <p className="text-2xl font-black text-slate-900 dark:text-white font-mono">24</p>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">Lotes de Doação</p>
          <p className="text-[11px] font-mono text-amber-700 dark:text-amber-400 mt-1">
            No banco: {contagemBanco.doacoes}
          </p>
        </div>
      </div>

      {erroOperacao && (
        <div className="rounded-2xl border border-red-400/50 bg-red-500/10 p-4 text-xs text-red-600 dark:text-red-300 flex items-start gap-2.5">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Erro ao operar no Supabase:</p>
            <p className="mt-0.5 font-mono">{erroOperacao}</p>
          </div>
        </div>
      )}

      {/* Progresso */}
      <div className="rounded-2xl border border-slate-200 dark:border-emerald-950/60 bg-white dark:bg-[#071B17]/80 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-purple-500 dark:text-purple-400" />
            Etapas de Execução
          </h2>
          {done && (
            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-mono flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5" /> Concluído
            </span>
          )}
        </div>

        <div className="space-y-3">
          {steps.map((step, i) => (
            <div key={i} className="flex items-center gap-3">
              {statusIcon(step.status)}
              <span
                className={`text-sm flex-1 ${
                  step.status === "done"
                    ? "text-slate-900 dark:text-white font-medium"
                    : step.status === "error"
                    ? "text-red-500 dark:text-red-400"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                {step.label}
              </span>
              {step.count !== undefined && (
                <span className="text-xs font-mono text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/40 px-2 py-0.5 rounded-full">
                  +{step.count}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Botões */}
      <div className="flex gap-3 flex-wrap">
        <Button
          onClick={handleSeed}
          disabled={running || clearing}
          className="bg-emerald-600 hover:bg-emerald-500 text-white font-semibold gap-2 px-6 cursor-pointer"
        >
          {running ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Carregando dados...
            </>
          ) : (
            <>
              <Zap className="h-4 w-4" /> Executar Seed de Demonstração
            </>
          )}
        </Button>

        <Button
          variant="outline"
          onClick={handleClear}
          disabled={running || clearing || totalNoBanco === 0}
          className="border-red-300 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 hover:text-red-700 dark:hover:text-red-300 gap-2 cursor-pointer"
        >
          {clearing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Limpando...
            </>
          ) : (
            <>
              <Trash2 className="h-4 w-4" /> Limpar Dados de Demonstração ({totalNoBanco})
            </>
          )}
        </Button>

        <Button
          variant="ghost"
          onClick={handleResetStatus}
          disabled={running || clearing}
          className="text-slate-600 dark:text-slate-400 gap-1.5 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Resetar Status
        </Button>
      </div>

      {/* Aviso */}
      <div className="rounded-xl border border-amber-300 dark:border-amber-900/40 bg-amber-50 dark:bg-amber-950/20 p-4 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
        <strong className="text-amber-900 dark:text-amber-200">⚠️ Atenção:</strong> Este seed insere dados reais no banco de dados do Supabase. Use apenas em ambiente de desenvolvimento ou demonstração acadêmica. Os registros podem ser removidos a qualquer momento pelo botão &quot;Limpar Dados de Demonstração&quot; após a apresentação.
      </div>
    </div>
  )
}
