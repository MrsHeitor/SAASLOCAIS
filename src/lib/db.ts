import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import fs from "node:fs";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "organograma.db");

declare global {
  // eslint-disable-next-line no-var
  var __db: DatabaseSync | undefined;
}

export function getDb(): DatabaseSync {
  if (global.__db) return global.__db;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  migrate(db);
  global.__db = db;
  return db;
}

function migrate(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS orgao (
      code TEXT PRIMARY KEY,          -- '01'..'90' (numeração do organograma novo)
      sigla TEXT NOT NULL UNIQUE,
      nome TEXT NOT NULL,
      orgao_loa TEXT                  -- numeração LOA correspondente (pode ser NULL)
    );

    CREATE TABLE IF NOT EXISTS unidade_loa (
      orgao_unidade TEXT PRIMARY KEY, -- '05.001' (numeração LOA)
      unidade TEXT NOT NULL,
      obs TEXT
    );

    CREATE TABLE IF NOT EXISTS setor_novo (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,      -- ex.: '04.02.01' (máscara 00.00.00.00)
      sigla TEXT NOT NULL UNIQUE,
      nome TEXT NOT NULL,
      parent_code TEXT NOT NULL,      -- code do órgão (nível 1) ou de outro setor_novo
      nivel INTEGER NOT NULL,         -- 2..4
      orgao_code TEXT NOT NULL REFERENCES orgao(code), -- órgão-raiz (denormalizado p/ ACL e filtros)
      orgao_loa TEXT,
      unidade_loa TEXT REFERENCES unidade_loa(orgao_unidade),
      unidade_sei TEXT,
      habilita_pd INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho','validado')),
      justificativa TEXT,
      criado_por TEXT,
      criado_em TEXT NOT NULL DEFAULT (datetime('now')),
      atualizado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_setor_novo_parent ON setor_novo(parent_code);
    CREATE INDEX IF NOT EXISTS idx_setor_novo_orgao ON setor_novo(orgao_code);

    CREATE TABLE IF NOT EXISTS setor_antigo (
      id TEXT PRIMARY KEY,            -- uuid do sistema real
      code TEXT,
      acronym TEXT,
      name TEXT NOT NULL,
      parent_id TEXT,
      parent_name TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      deleted INTEGER NOT NULL DEFAULT 0,
      visible INTEGER NOT NULL DEFAULT 1,
      processo_digital_visible INTEGER NOT NULL DEFAULT 1,
      usuarios INTEGER NOT NULL DEFAULT 0,
      doing INTEGER NOT NULL DEFAULT 0,
      todo INTEGER NOT NULL DEFAULT 0,
      stopped INTEGER NOT NULL DEFAULT 0,
      archived INTEGER NOT NULL DEFAULT 0,
      cluster_dup TEXT,               -- id do cluster de nomes duplicados (nome normalizado)
      sob_pai_nao_usar INTEGER NOT NULL DEFAULT 0,
      orgao_sugerido TEXT             -- code do órgão NOVO sugerido (heurística da planilha)
    );
    CREATE INDEX IF NOT EXISTS idx_setor_antigo_cluster ON setor_antigo(cluster_dup);
    CREATE INDEX IF NOT EXISTS idx_setor_antigo_orgao_sug ON setor_antigo(orgao_sugerido);

    CREATE TABLE IF NOT EXISTS mapeamento (
      setor_antigo_id TEXT PRIMARY KEY REFERENCES setor_antigo(id),
      setor_novo_id INTEGER REFERENCES setor_novo(id) ON DELETE SET NULL,
      sem_destino INTEGER NOT NULL DEFAULT 0,
      justificativa TEXT,
      mapeado_por TEXT,
      mapeado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_mapeamento_destino ON mapeamento(setor_novo_id);

    CREATE TABLE IF NOT EXISTS usuario (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      senha_hash TEXT NOT NULL,
      papel TEXT NOT NULL DEFAULT 'secretaria' CHECK (papel IN ('admin','secretaria')),
      orgaos_atribuidos TEXT NOT NULL DEFAULT '', -- codes separados por vírgula; admin ignora
      criado_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessao (
      token TEXT PRIMARY KEY,
      usuario_id INTEGER NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
      criado_em TEXT NOT NULL DEFAULT (datetime('now')),
      expira_em TEXT NOT NULL
    );

    -- Responsabilidade manual de um setor antigo por um órgão (definida pelo admin).
    -- Tem prioridade sobre setor_antigo.orgao_sugerido. Tabela separada (sem FK)
    -- de propósito: o seed apaga e recarrega setor_antigo e isto precisa sobreviver.
    CREATE TABLE IF NOT EXISTS responsavel_antigo (
      setor_antigo_id TEXT PRIMARY KEY,
      orgao_code TEXT NOT NULL REFERENCES orgao(code),
      definido_por TEXT,
      definido_em TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Trilha de auditoria: quem fez o quê e quando.
    CREATE TABLE IF NOT EXISTS auditoria (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      quando TEXT NOT NULL DEFAULT (datetime('now')),
      usuario TEXT NOT NULL,
      acao TEXT NOT NULL,
      alvo TEXT,
      detalhe TEXT
    );
  `);
}

// ---------- Tipos ----------

export type Orgao = {
  code: string;
  sigla: string;
  nome: string;
  orgao_loa: string | null;
};

export type SetorNovo = {
  id: number;
  code: string;
  sigla: string;
  nome: string;
  parent_code: string;
  nivel: number;
  orgao_code: string;
  orgao_loa: string | null;
  unidade_loa: string | null;
  unidade_sei: string | null;
  habilita_pd: number;
  status: "rascunho" | "validado";
  justificativa: string | null;
  criado_por: string | null;
  criado_em: string;
  atualizado_em: string;
};

export type SetorAntigo = {
  id: string;
  code: string | null;
  acronym: string | null;
  name: string;
  parent_id: string | null;
  parent_name: string | null;
  active: number;
  deleted: number;
  visible: number;
  processo_digital_visible: number;
  usuarios: number;
  doing: number;
  todo: number;
  stopped: number;
  archived: number;
  cluster_dup: string | null;
  sob_pai_nao_usar: number;
  orgao_sugerido: string | null;
};

export type Mapeamento = {
  setor_antigo_id: string;
  setor_novo_id: number | null;
  sem_destino: number;
  justificativa: string | null;
  mapeado_por: string | null;
  mapeado_em: string;
};

export type Usuario = {
  id: number;
  nome: string;
  email: string;
  senha_hash: string;
  papel: "admin" | "secretaria";
  orgaos_atribuidos: string;
  criado_em: string;
};
