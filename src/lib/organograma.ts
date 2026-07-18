/**
 * Regras de negócio do organograma: geração de código, criação/edição de
 * setores e as 9 regras de validação do prompt.
 */
import { getDb, type Orgao, type SetorNovo } from "./db";
import { normalizeSigla, normalizeName } from "./normalize";
import { registrarAuditoria } from "./auditoria";

export const META_MAX_SETORES = 200;
export const ORGAOS_RUBRICA = ["30", "90"]; // Encargos Especiais / Reserva de Contingência

export class RegraError extends Error {
  constructor(msg: string, public regra?: number) {
    super(msg);
  }
}

// ---------- helpers ----------

export function listarOrgaos(): Orgao[] {
  return getDb().prepare("SELECT * FROM orgao ORDER BY code").all() as unknown as Orgao[];
}

export function obterSetor(id: number): SetorNovo | undefined {
  return getDb().prepare("SELECT * FROM setor_novo WHERE id = ?").get(id) as
    | SetorNovo
    | undefined;
}

export function obterSetorPorCode(code: string): SetorNovo | undefined {
  return getDb().prepare("SELECT * FROM setor_novo WHERE code = ?").get(code) as
    | SetorNovo
    | undefined;
}

/** Nível de um code na máscara 00.00.00.00 (1..4). */
export function nivelDoCode(code: string): number {
  return code.split(".").length;
}

/** Regra 1: máscara 00.00.00.00 — 2 dígitos por nível, até 4 níveis. */
export function codeValido(code: string): boolean {
  return /^\d{2}(\.\d{2}){0,3}$/.test(code);
}

function temFilhos(code: string): boolean {
  const r = getDb()
    .prepare("SELECT COUNT(*) AS n FROM setor_novo WHERE parent_code = ?")
    .get(code) as { n: number };
  return r.n > 0;
}

/** Órgão-raiz (nível 1) de qualquer code. */
export function orgaoDoCode(code: string): string {
  return code.split(".")[0];
}

/** Próximo code disponível sob um pai (pai + sequencial de 2 dígitos). */
export function proximoCode(parentCode: string): string {
  if (nivelDoCode(parentCode) >= 4) {
    throw new RegraError("Profundidade máxima de 4 níveis atingida", 1);
  }
  const rows = getDb()
    .prepare("SELECT code FROM setor_novo WHERE parent_code = ?")
    .all(parentCode) as unknown as Array<{ code: string }>;
  let max = 0;
  for (const r of rows) {
    const seq = parseInt(r.code.slice(parentCode.length + 1), 10);
    if (seq > max) max = seq;
  }
  if (max >= 99) throw new RegraError("Limite de 99 filhos sob o mesmo pai", 1);
  return `${parentCode}.${String(max + 1).padStart(2, "0")}`;
}

// ---------- criação / edição ----------

export type NovoSetorInput = {
  nome: string;
  sigla: string;
  parentCode: string;
  orgaoLoa?: string | null;
  unidadeLoa?: string | null;
  unidadeSei?: string | null;
  habilitaPd?: boolean;
  justificativa?: string | null;
  criadoPor?: string;
};

export type CriarSetorResultado = {
  setor: SetorNovo;
  avisos: string[];
};

export function criarSetor(input: NovoSetorInput): CriarSetorResultado {
  const db = getDb();
  const avisos: string[] = [];

  const sigla = normalizeSigla(input.sigla);
  const nome = normalizeName(input.nome);
  if (!sigla) throw new RegraError("Sigla é obrigatória");
  if (!nome) throw new RegraError("Nome é obrigatório");

  // pai existe? (órgão nível 1 ou setor novo)
  const parentCode = input.parentCode;
  const orgaoRaiz = orgaoDoCode(parentCode);
  const orgao = db.prepare("SELECT * FROM orgao WHERE code = ?").get(orgaoRaiz) as
    | Orgao
    | undefined;
  if (!orgao) throw new RegraError(`Órgão-raiz '${orgaoRaiz}' não existe`);
  const paiEhOrgao = nivelDoCode(parentCode) === 1;
  const paiSetor = paiEhOrgao ? null : obterSetorPorCode(parentCode);
  if (!paiEhOrgao && !paiSetor) {
    throw new RegraError(`Setor pai '${parentCode}' não existe`);
  }

  // Regra 2: sigla única
  const siglaDup = db
    .prepare("SELECT code FROM setor_novo WHERE sigla = ? UNION SELECT code FROM orgao WHERE sigla = ?")
    .get(sigla, sigla) as { code: string } | undefined;
  if (siglaDup) {
    throw new RegraError(
      `Sigla '${sigla}' já usada (em ${siglaDup.code}). Siglas devem ser únicas no organograma inteiro.`,
      2
    );
  }

  // Regra 1: profundidade/máscara via geração automática
  const code = proximoCode(parentCode);
  const nivel = nivelDoCode(code);

  // LOA: obrigatórios juntos
  const orgaoLoa = input.orgaoLoa?.trim() || null;
  const unidadeLoa = input.unidadeLoa?.trim() || null;
  if ((orgaoLoa && !unidadeLoa) || (!orgaoLoa && unidadeLoa)) {
    throw new RegraError("orgao_loa e unidade_loa devem ser preenchidos juntos");
  }
  if (unidadeLoa) {
    const un = db
      .prepare("SELECT orgao_unidade FROM unidade_loa WHERE orgao_unidade = ?")
      .get(unidadeLoa);
    if (!un) throw new RegraError(`Unidade LOA '${unidadeLoa}' não existe`);
  }

  // Regra 6: órgãos 30/90 são rubricas orçamentárias
  const habilitaPd = input.habilitaPd ?? true;
  if (ORGAOS_RUBRICA.includes(orgaoRaiz) && habilitaPd) {
    throw new RegraError(
      `Órgão ${orgaoRaiz} é rubrica orçamentária: setores sob ele não podem habilitar Processo Digital.`,
      6
    );
  }

  // Regra 3: ao criar filho de folha habilitada, pai é desabilitado (com aviso)
  if (paiSetor && paiSetor.habilita_pd === 1) {
    db.prepare("UPDATE setor_novo SET habilita_pd = 0, atualizado_em = datetime('now') WHERE id = ?")
      .run(paiSetor.id);
    avisos.push(
      `O setor pai ${paiSetor.code} (${paiSetor.sigla}) deixou de ser folha e teve o Processo Digital desabilitado. ` +
      `Mapeamentos que apontavam para ele precisam ser revistos.`
    );
  }

  const info = db
    .prepare(`
      INSERT INTO setor_novo (code, sigla, nome, parent_code, nivel, orgao_code,
        orgao_loa, unidade_loa, unidade_sei, habilita_pd, justificativa, criado_por)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
    `)
    .run(
      code, sigla, nome, parentCode, nivel, orgaoRaiz,
      orgaoLoa, unidadeLoa, input.unidadeSei?.trim() || null,
      habilitaPd ? 1 : 0, input.justificativa?.trim() || null, input.criadoPor ?? null
    );

  // Regra 8: aviso de dimensionamento
  const total = (db.prepare("SELECT COUNT(*) AS n FROM setor_novo").get() as { n: number }).n;
  if (total > META_MAX_SETORES) {
    avisos.push(`Atenção: o organograma novo já tem ${total} setores (meta: 100–${META_MAX_SETORES}).`);
  }

  registrarAuditoria(input.criadoPor ?? "sistema", "criou setor", `${code} ${sigla}`, nome);

  return { setor: obterSetor(Number(info.lastInsertRowid))!, avisos };
}

export type EditarSetorInput = Partial<Omit<NovoSetorInput, "parentCode" | "criadoPor">> & {
  status?: "rascunho" | "validado";
};

export function editarSetor(
  id: number,
  input: EditarSetorInput,
  por?: string
): CriarSetorResultado {
  const db = getDb();
  const setor = obterSetor(id);
  if (!setor) throw new RegraError("Setor não encontrado");
  const avisos: string[] = [];

  const updates: string[] = [];
  const args: Array<string | number | null> = [];

  if (input.nome !== undefined) {
    const nome = normalizeName(input.nome);
    if (!nome) throw new RegraError("Nome é obrigatório");
    updates.push("nome = ?");
    args.push(nome);
  }
  if (input.sigla !== undefined) {
    const sigla = normalizeSigla(input.sigla);
    if (!sigla) throw new RegraError("Sigla é obrigatória");
    const dup = db
      .prepare(
        `SELECT code FROM (
           SELECT code, sigla FROM setor_novo WHERE id != ?
           UNION SELECT code, sigla FROM orgao
         ) WHERE sigla = ?`
      )
      .get(id, sigla) as { code: string } | undefined;
    if (dup) throw new RegraError(`Sigla '${sigla}' já usada (em ${dup.code})`, 2);
    updates.push("sigla = ?");
    args.push(sigla);
  }
  if (input.orgaoLoa !== undefined || input.unidadeLoa !== undefined) {
    const orgaoLoa = (input.orgaoLoa ?? setor.orgao_loa)?.trim() || null;
    const unidadeLoa = (input.unidadeLoa ?? setor.unidade_loa)?.trim() || null;
    if ((orgaoLoa && !unidadeLoa) || (!orgaoLoa && unidadeLoa)) {
      throw new RegraError("orgao_loa e unidade_loa devem ser preenchidos juntos");
    }
    if (unidadeLoa) {
      const un = db.prepare("SELECT 1 FROM unidade_loa WHERE orgao_unidade = ?").get(unidadeLoa);
      if (!un) throw new RegraError(`Unidade LOA '${unidadeLoa}' não existe`);
    }
    updates.push("orgao_loa = ?", "unidade_loa = ?");
    args.push(orgaoLoa, unidadeLoa);
  }
  if (input.unidadeSei !== undefined) {
    updates.push("unidade_sei = ?");
    args.push(input.unidadeSei?.trim() || null);
  }
  if (input.justificativa !== undefined) {
    updates.push("justificativa = ?");
    args.push(input.justificativa?.trim() || null);
  }
  if (input.status !== undefined) {
    updates.push("status = ?");
    args.push(input.status);
  }
  if (input.habilitaPd !== undefined) {
    const querPd = input.habilitaPd;
    if (querPd) {
      // Regra 3: só folhas
      if (temFilhos(setor.code)) {
        throw new RegraError(
          `${setor.code} tem filhos: Processo Digital só pode ser habilitado em folhas.`,
          3
        );
      }
      // Regra 6
      if (ORGAOS_RUBRICA.includes(setor.orgao_code)) {
        throw new RegraError(
          `Órgão ${setor.orgao_code} é rubrica orçamentária: não habilitar Processo Digital.`,
          6
        );
      }
    } else {
      // desabilitar PD de folha que recebe mapeamentos → avisar
      const n = (db
        .prepare("SELECT COUNT(*) AS n FROM mapeamento WHERE setor_novo_id = ?")
        .get(id) as { n: number }).n;
      if (n > 0) avisos.push(`Este setor recebe ${n} mapeamento(s); sem PD eles ficarão inválidos.`);
    }
    updates.push("habilita_pd = ?");
    args.push(querPd ? 1 : 0);
  }

  if (updates.length > 0) {
    updates.push("atualizado_em = datetime('now')");
    db.prepare(`UPDATE setor_novo SET ${updates.join(", ")} WHERE id = ?`).run(...args, id);
    const campos = Object.entries(input)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => `${k}=${v === null || v === "" ? "(vazio)" : String(v)}`)
      .join(", ");
    registrarAuditoria(por ?? "sistema", "editou setor", `${setor.code} ${setor.sigla}`, campos);
  }
  return { setor: obterSetor(id)!, avisos };
}

export function excluirSetor(id: number, por?: string): void {
  const db = getDb();
  const setor = obterSetor(id);
  if (!setor) throw new RegraError("Setor não encontrado");
  if (temFilhos(setor.code)) {
    throw new RegraError(`${setor.code} tem filhos — exclua ou mova os filhos primeiro.`);
  }
  const nMap = (db
    .prepare("SELECT COUNT(*) AS n FROM mapeamento WHERE setor_novo_id = ?")
    .get(id) as { n: number }).n;
  if (nMap > 0) {
    throw new RegraError(
      `${setor.code} recebe ${nMap} mapeamento(s) DE/PARA — remova-os antes de excluir.`
    );
  }
  db.prepare("DELETE FROM setor_novo WHERE id = ?").run(id);
  registrarAuditoria(por ?? "sistema", "excluiu setor", `${setor.code} ${setor.sigla}`, setor.nome);

  // Se o pai (setor) ficou folha, ele volta a poder ser habilitado — não fazemos
  // automaticamente; o usuário decide na árvore.
}

// ---------- validação geral (Regra 9) ----------

export type Violacao = {
  regra: number;
  gravidade: "erro" | "aviso";
  contexto: string; // code/nome do item
  mensagem: string;
  orgao: string | null; // órgão relacionado (para filtrar por secretaria)
};

export function validacaoGeral(): Violacao[] {
  const db = getDb();
  const v: Violacao[] = [];

  const setores = db
    .prepare("SELECT * FROM setor_novo ORDER BY code")
    .all() as unknown as SetorNovo[];
  const codesComFilho = new Set(setores.map((s) => s.parent_code));

  // Regra 1: máscara (defensivo — geração automática deve garantir)
  for (const s of setores) {
    if (!codeValido(s.code) || nivelDoCode(s.code) > 4 || nivelDoCode(s.code) < 2) {
      v.push({
        regra: 1, gravidade: "erro", contexto: s.code, orgao: s.orgao_code,
        mensagem: `Código fora da máscara 00.00.00.00: '${s.code}'`,
      });
    }
  }

  // Regra 2: sigla única (defensivo — UNIQUE já garante entre setores; checa vs órgãos)
  const siglas = new Map<string, string[]>();
  for (const s of setores) siglas.set(s.sigla, [...(siglas.get(s.sigla) ?? []), s.code]);
  for (const o of listarOrgaos()) siglas.set(o.sigla, [...(siglas.get(o.sigla) ?? []), o.code]);
  for (const [sigla, codes] of siglas) {
    if (codes.length > 1) {
      v.push({
        regra: 2, gravidade: "erro", contexto: codes.join(", "), orgao: orgaoDoCode(codes[0]),
        mensagem: `Sigla '${sigla}' duplicada em: ${codes.join(", ")}`,
      });
    }
  }

  // Regra 3: PD apenas em folhas
  for (const s of setores) {
    if (s.habilita_pd === 1 && codesComFilho.has(s.code)) {
      v.push({
        regra: 3, gravidade: "erro", contexto: s.code, orgao: s.orgao_code,
        mensagem: `${s.code} (${s.sigla}) tem filhos mas está com Processo Digital habilitado.`,
      });
    }
  }

  // Regras 4/5: cobertura dos setores antigos
  const pendentes = db
    .prepare(`
      SELECT sa.id, sa.name, sa.usuarios, sa.doing, sa.todo, sa.stopped, sa.archived,
             COALESCE(ra.orgao_code, sa.orgao_sugerido) AS orgao_efetivo,
             m.setor_antigo_id AS mapeado, m.sem_destino, m.justificativa,
             sn.habilita_pd AS destino_pd, sn.code AS destino_code
      FROM setor_antigo sa
      LEFT JOIN responsavel_antigo ra ON ra.setor_antigo_id = sa.id
      LEFT JOIN mapeamento m ON m.setor_antigo_id = sa.id
      LEFT JOIN setor_novo sn ON sn.id = m.setor_novo_id
    `)
    .all() as unknown as Array<{
      id: string; name: string; usuarios: number; doing: number; todo: number;
      stopped: number; archived: number; orgao_efetivo: string | null;
      mapeado: string | null; sem_destino: number | null;
      justificativa: string | null; destino_pd: number | null; destino_code: string | null;
    }>;

  for (const p of pendentes) {
    const vivo = p.doing + p.todo + p.stopped > 0 || p.usuarios > 0;
    const orgao = p.orgao_efetivo;
    if (!p.mapeado) {
      if (vivo) {
        v.push({
          regra: 4, gravidade: "erro", contexto: p.name, orgao,
          mensagem: `Setor antigo com atividade (${p.doing}+${p.todo}+${p.stopped} processos, ${p.usuarios} usuários) sem destino definido.`,
        });
      }
      continue;
    }
    if (p.sem_destino === 1) {
      if (vivo && !p.justificativa) {
        v.push({
          regra: 4, gravidade: "erro", contexto: p.name, orgao,
          mensagem: `Marcado 'sem destino' mas tem atividade e não tem justificativa de admin.`,
        });
      }
      continue;
    }
    if (p.destino_code == null) {
      v.push({
        regra: 4, gravidade: "erro", contexto: p.name, orgao,
        mensagem: `Mapeamento aponta para setor novo inexistente (foi excluído?).`,
      });
    } else if (vivo) {
      if (p.destino_pd !== 1) {
        v.push({
          regra: 4, gravidade: "erro", contexto: p.name, orgao,
          mensagem: `Destino ${p.destino_code} não é folha habilitada para Processo Digital.`,
        });
      } else if (codesComFilho.has(p.destino_code)) {
        v.push({
          regra: 4, gravidade: "erro", contexto: p.name, orgao,
          mensagem: `Destino ${p.destino_code} tem filhos (não é folha).`,
        });
      }
    }
  }

  // Regra 6: rubricas com PD
  for (const s of setores) {
    if (ORGAOS_RUBRICA.includes(s.orgao_code) && s.habilita_pd === 1) {
      v.push({
        regra: 6, gravidade: "erro", contexto: s.code, orgao: s.orgao_code,
        mensagem: `${s.code} está sob rubrica orçamentária (órgão ${s.orgao_code}) com PD habilitado.`,
      });
    }
  }

  // Regra 7: setor novo sem mapeamento e sem justificativa
  const recebem = new Set(
    (db.prepare("SELECT DISTINCT setor_novo_id FROM mapeamento WHERE setor_novo_id IS NOT NULL")
      .all() as unknown as Array<{ setor_novo_id: number }>).map((r) => r.setor_novo_id)
  );
  for (const s of setores) {
    const folha = !codesComFilho.has(s.code);
    if (folha && !recebem.has(s.id) && !s.justificativa) {
      v.push({
        regra: 7, gravidade: "aviso", contexto: s.code, orgao: s.orgao_code,
        mensagem: `${s.code} (${s.sigla}) não recebe nenhum mapeamento — justifique por que deve existir.`,
      });
    }
  }

  // Regra 8: dimensionamento
  if (setores.length > META_MAX_SETORES) {
    v.push({
      regra: 8, gravidade: "aviso", contexto: "organograma", orgao: null,
      mensagem: `Total de setores novos (${setores.length}) acima da meta de ${META_MAX_SETORES}.`,
    });
  }

  return v;
}
