-- =============================================================================
-- FOOD CYCLE — MIGRAÇÃO DO MÓDULO DE CHAT & COMBINAÇÃO DE ENTREGAS EM TEMPO REAL
-- Arquivo: database/migration_chat.sql
-- =============================================================================

-- 1. Tabela de Conversas entre Organizações (Empresas, Instituições, Logística e Admin)
CREATE TABLE IF NOT EXISTS public.chat_conversas (
    id BIGSERIAL PRIMARY KEY,
    titulo TEXT NOT NULL,
    doacao_id INT NULL REFERENCES public.doacoes(id) ON DELETE SET NULL,
    solicitacao_id INT NULL REFERENCES public.solicitacoes(id) ON DELETE SET NULL,

    -- Organização que iniciou a conversa
    origem_tipo VARCHAR(30) NOT NULL DEFAULT 'empresa',
    origem_entidade_id INT NULL,
    origem_nome TEXT NOT NULL,
    criador_perfil_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,

    -- Organização destinatária
    destino_tipo VARCHAR(30) NOT NULL DEFAULT 'empresa',
    destino_entidade_id INT NULL,
    destino_nome TEXT NOT NULL,
    destinatario_perfil_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,

    -- Resumo logístico combinado no chat
    status VARCHAR(30) NOT NULL DEFAULT 'ativa' CHECK (status IN ('ativa', 'agendada', 'concluida')),
    data_retirada_combinada TIMESTAMPTZ NULL,
    local_retirada TEXT NULL,
    responsavel_retirada TEXT NULL,

    -- Metadados da última mensagem
    ultima_mensagem TEXT NULL,
    ultima_mensagem_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índices para performance das consultas e ordenação
CREATE INDEX IF NOT EXISTS idx_chat_conversas_ultima_msg ON public.chat_conversas (ultima_mensagem_em DESC);
CREATE INDEX IF NOT EXISTS idx_chat_conversas_criador ON public.chat_conversas (criador_perfil_id);
CREATE INDEX IF NOT EXISTS idx_chat_conversas_destinatario ON public.chat_conversas (destinatario_perfil_id);
CREATE INDEX IF NOT EXISTS idx_chat_conversas_doacao ON public.chat_conversas (doacao_id);
CREATE INDEX IF NOT EXISTS idx_chat_conversas_solicitacao ON public.chat_conversas (solicitacao_id);

-- 2. Tabela de Mensagens do Chat (Texto, Propostas de Agendamento e Eventos do Sistema)
CREATE TABLE IF NOT EXISTS public.chat_mensagens (
    id BIGSERIAL PRIMARY KEY,
    conversa_id BIGINT NOT NULL REFERENCES public.chat_conversas(id) ON DELETE CASCADE,
    remetente_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    remetente_nome TEXT NOT NULL,
    remetente_tipo VARCHAR(30) NOT NULL DEFAULT 'empresa',
    conteudo TEXT NOT NULL,
    tipo_mensagem VARCHAR(30) NOT NULL DEFAULT 'texto' CHECK (tipo_mensagem IN ('texto', 'agendamento', 'sistema')),
    metadados JSONB NULL,
    lida BOOLEAN NOT NULL DEFAULT FALSE,
    criado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índices para carregamento cronológico rápido das mensagens e contagem de não lidas
CREATE INDEX IF NOT EXISTS idx_chat_mensagens_conversa_data ON public.chat_mensagens (conversa_id, criado_em ASC);
CREATE INDEX IF NOT EXISTS idx_chat_mensagens_remetente ON public.chat_mensagens (remetente_id);
CREATE INDEX IF NOT EXISTS idx_chat_mensagens_nao_lidas ON public.chat_mensagens (conversa_id, lida) WHERE lida = FALSE;

-- 3. Garantir permissões explícitas na API Data (PostgREST) para usuários autenticados
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_conversas TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.chat_conversas_id_seq TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_mensagens TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.chat_mensagens_id_seq TO authenticated;

-- 4. Habilitar Row Level Security (RLS)
ALTER TABLE public.chat_conversas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_mensagens ENABLE ROW LEVEL SECURITY;

-- Políticas RLS para public.chat_conversas
DROP POLICY IF EXISTS "Participantes e admins visualizam conversas" ON public.chat_conversas;
CREATE POLICY "Participantes e admins visualizam conversas"
    ON public.chat_conversas
    FOR SELECT
    TO authenticated
    USING (
        public.is_admin()
        OR criador_perfil_id = (select auth.uid())
        OR destinatario_perfil_id = (select auth.uid())
        OR (origem_tipo = 'empresa' AND origem_entidade_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.empresas e WHERE e.id = origem_entidade_id AND e.perfil_id = (select auth.uid())
        ))
        OR (destino_tipo = 'empresa' AND destino_entidade_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.empresas e WHERE e.id = destino_entidade_id AND e.perfil_id = (select auth.uid())
        ))
        OR (origem_tipo = 'instituicao' AND origem_entidade_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.instituicoes i WHERE i.id = origem_entidade_id AND i.perfil_id = (select auth.uid())
        ))
        OR (destino_tipo = 'instituicao' AND destino_entidade_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.instituicoes i WHERE i.id = destino_entidade_id AND i.perfil_id = (select auth.uid())
        ))
        OR (origem_tipo = 'intermediario' AND origem_entidade_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.intermediarios m WHERE m.id = origem_entidade_id AND m.perfil_id = (select auth.uid())
        ))
        OR (destino_tipo = 'intermediario' AND destino_entidade_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.intermediarios m WHERE m.id = destino_entidade_id AND m.perfil_id = (select auth.uid())
        ))
    );

DROP POLICY IF EXISTS "Usuarios autenticados criam conversas" ON public.chat_conversas;
CREATE POLICY "Usuarios autenticados criam conversas"
    ON public.chat_conversas
    FOR INSERT
    TO authenticated
    WITH CHECK (
        criador_perfil_id = (select auth.uid())
        OR public.is_admin()
    );

DROP POLICY IF EXISTS "Participantes e admins atualizam conversas" ON public.chat_conversas;
CREATE POLICY "Participantes e admins atualizam conversas"
    ON public.chat_conversas
    FOR UPDATE
    TO authenticated
    USING (
        public.is_admin()
        OR criador_perfil_id = (select auth.uid())
        OR destinatario_perfil_id = (select auth.uid())
        OR (origem_tipo = 'empresa' AND origem_entidade_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.empresas e WHERE e.id = origem_entidade_id AND e.perfil_id = (select auth.uid())
        ))
        OR (destino_tipo = 'empresa' AND destino_entidade_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.empresas e WHERE e.id = destino_entidade_id AND e.perfil_id = (select auth.uid())
        ))
        OR (origem_tipo = 'instituicao' AND origem_entidade_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.instituicoes i WHERE i.id = origem_entidade_id AND i.perfil_id = (select auth.uid())
        ))
        OR (destino_tipo = 'instituicao' AND destino_entidade_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.instituicoes i WHERE i.id = destino_entidade_id AND i.perfil_id = (select auth.uid())
        ))
        OR (origem_tipo = 'intermediario' AND origem_entidade_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.intermediarios m WHERE m.id = origem_entidade_id AND m.perfil_id = (select auth.uid())
        ))
        OR (destino_tipo = 'intermediario' AND destino_entidade_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.intermediarios m WHERE m.id = destino_entidade_id AND m.perfil_id = (select auth.uid())
        ))
    )
    WITH CHECK (
        public.is_admin()
        OR criador_perfil_id = (select auth.uid())
        OR destinatario_perfil_id = (select auth.uid())
        OR (origem_tipo = 'empresa' AND origem_entidade_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.empresas e WHERE e.id = origem_entidade_id AND e.perfil_id = (select auth.uid())
        ))
        OR (destino_tipo = 'empresa' AND destino_entidade_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.empresas e WHERE e.id = destino_entidade_id AND e.perfil_id = (select auth.uid())
        ))
        OR (origem_tipo = 'instituicao' AND origem_entidade_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.instituicoes i WHERE i.id = origem_entidade_id AND i.perfil_id = (select auth.uid())
        ))
        OR (destino_tipo = 'instituicao' AND destino_entidade_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.instituicoes i WHERE i.id = destino_entidade_id AND i.perfil_id = (select auth.uid())
        ))
        OR (origem_tipo = 'intermediario' AND origem_entidade_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.intermediarios m WHERE m.id = origem_entidade_id AND m.perfil_id = (select auth.uid())
        ))
        OR (destino_tipo = 'intermediario' AND destino_entidade_id IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.intermediarios m WHERE m.id = destino_entidade_id AND m.perfil_id = (select auth.uid())
        ))
    );

DROP POLICY IF EXISTS "Admins podem excluir conversas" ON public.chat_conversas;
CREATE POLICY "Admins podem excluir conversas"
    ON public.chat_conversas
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- Políticas RLS para public.chat_mensagens
DROP POLICY IF EXISTS "Participantes e admins visualizam mensagens" ON public.chat_mensagens;
CREATE POLICY "Participantes e admins visualizam mensagens"
    ON public.chat_mensagens
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.chat_conversas c
            WHERE c.id = chat_mensagens.conversa_id
        )
    );

DROP POLICY IF EXISTS "Participantes e admins enviam mensagens" ON public.chat_mensagens;
CREATE POLICY "Participantes e admins enviam mensagens"
    ON public.chat_mensagens
    FOR INSERT
    TO authenticated
    WITH CHECK (
        (remetente_id = (select auth.uid()) OR public.is_admin())
        AND EXISTS (
            SELECT 1 FROM public.chat_conversas c
            WHERE c.id = chat_mensagens.conversa_id
        )
    );

DROP POLICY IF EXISTS "Participantes e admins atualizam mensagens" ON public.chat_mensagens;
CREATE POLICY "Participantes e admins atualizam mensagens"
    ON public.chat_mensagens
    FOR UPDATE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.chat_conversas c
            WHERE c.id = chat_mensagens.conversa_id
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM public.chat_conversas c
            WHERE c.id = chat_mensagens.conversa_id
        )
    );

-- 5. Habilitar Supabase Realtime para atualização instantânea das conversas e mensagens
ALTER TABLE public.chat_conversas REPLICA IDENTITY FULL;
ALTER TABLE public.chat_mensagens REPLICA IDENTITY FULL;

DO $$
BEGIN
    BEGIN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_conversas;
    EXCEPTION WHEN duplicate_object THEN
        NULL;
    END;

    BEGIN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.chat_mensagens;
    EXCEPTION WHEN duplicate_object THEN
        NULL;
    END;
END $$;
