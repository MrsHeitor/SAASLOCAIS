/**
 * DE/PARA: atribuição de destino (individual e em lote) e "sem destino".
 * Regras 4 e 5 aplicadas na escrita; revalidadas na validação geral.
 */
import { getDb, type SetorAntigo } from "./db";
import { obterSetor, RegraError } from "./organograma";
import type { SessaoUsuario } from "./auth";
import { podeEditarOrgao } from "./auth";
import { registrarAuditoria, resumirNomes } from "./auditoria";

function obterAntigo(id: string): SetorAntigo | undefined {
  return getDb().prepare("SELECT * FROM setor_antigo WHERE id = ?").get(id) as
    | SetorAntigo
    | undefined;
}

function setorTemFilhos(code: string): boolean {
  const r = getDb()
    .prepare("SELECT COUNT(*) AS n FROM setor_novo WHERE parent_code = ?")
    .get(code) as { n: number };
  return r.n > 0;
}

export function setorAntigoVivo(sa: SetorAntigo): boolean {
  return sa.doing + sa.todo + sa.stopped > 0 || sa.usuarios > 0;
}

/** Atribui (ou reatribui) destino a um conjunto de setores antigos. */
export function atribuirDestino(
  u: SessaoUsuario,
  setorAntigoIds: string[],
  setorNovoId: number
): { atribuidos: number } {
  const db = getDb();
  const destino = obterSetor(setorNovoId);
  if (!destino) throw new RegraError("Setor novo de destino não encontrado");

  // ACL: mapeamento pertence ao órgão do destino
  if (!podeEditarOrgao(u, destino.orgao_code)) {
    throw new RegraError(`Você não tem permissão para o órgão ${destino.orgao_code}`);
  }

  // Regra 4: destino deve ser folha habilitada para PD
  if (destino.habilita_pd !== 1) {
    throw new RegraError(
      `Destino ${destino.code} não está habilitado para Processo Digital.`, 4
    );
  }
  if (setorTemFilhos(destino.code)) {
    throw new RegraError(`Destino ${destino.code} tem filhos (não é folha).`, 4);
  }

  const upsert = db.prepare(`
    INSERT INTO mapeamento (setor_antigo_id, setor_novo_id, sem_destino, justificativa, mapeado_por, mapeado_em)
    VALUES (?, ?, 0, NULL, ?, datetime('now'))
    ON CONFLICT(setor_antigo_id) DO UPDATE SET
      setor_novo_id = excluded.setor_novo_id,
      sem_destino = 0,
      justificativa = NULL,
      mapeado_por = excluded.mapeado_por,
      mapeado_em = excluded.mapeado_em
  `);

  let n = 0;
  const nomes: string[] = [];
  db.exec("BEGIN");
  try {
    for (const id of setorAntigoIds) {
      const sa = obterAntigo(id);
      if (!sa) throw new RegraError(`Setor antigo '${id}' não existe`);
      upsert.run(id, setorNovoId, u.email);
      nomes.push(sa.name.trim() || "(sem nome)");
      n++;
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  registrarAuditoria(
    u.email,
    "mapeou DE/PARA",
    `${destino.code} ${destino.sigla}`,
    `${n} setor(es): ${resumirNomes(nomes)}`
  );
  return { atribuidos: n };
}

/** Marca setores antigos como "sem destino" (Regra 5 + exceção com justificativa de admin). */
export function marcarSemDestino(
  u: SessaoUsuario,
  setorAntigoIds: string[],
  justificativa?: string
): { marcados: number } {
  const db = getDb();
  const just = justificativa?.trim() || null;

  const upsert = db.prepare(`
    INSERT INTO mapeamento (setor_antigo_id, setor_novo_id, sem_destino, justificativa, mapeado_por, mapeado_em)
    VALUES (?, NULL, 1, ?, ?, datetime('now'))
    ON CONFLICT(setor_antigo_id) DO UPDATE SET
      setor_novo_id = NULL,
      sem_destino = 1,
      justificativa = excluded.justificativa,
      mapeado_por = excluded.mapeado_por,
      mapeado_em = excluded.mapeado_em
  `);

  let n = 0;
  const nomes: string[] = [];
  db.exec("BEGIN");
  try {
    for (const id of setorAntigoIds) {
      const sa = obterAntigo(id);
      if (!sa) throw new RegraError(`Setor antigo '${id}' não existe`);
      const semAtividade =
        sa.doing === 0 && sa.todo === 0 && sa.stopped === 0 && sa.usuarios === 0;
      if (!semAtividade) {
        // Regra 4/5: com atividade, só admin com justificativa
        if (u.papel !== "admin") {
          throw new RegraError(
            `'${sa.name}' tem processos/usuários ativos — só admin pode marcar sem destino (com justificativa).`, 4
          );
        }
        if (!just) {
          throw new RegraError(
            `'${sa.name}' tem processos/usuários ativos — justificativa é obrigatória.`, 4
          );
        }
      }
      upsert.run(id, just, u.email);
      nomes.push(sa.name.trim() || "(sem nome)");
      n++;
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  registrarAuditoria(
    u.email,
    "marcou sem destino",
    null,
    `${n} setor(es): ${resumirNomes(nomes)}${just ? ` — justificativa: ${just}` : ""}`
  );
  return { marcados: n };
}

/** Remove o mapeamento (volta a pendente). */
export function removerMapeamento(u: SessaoUsuario, setorAntigoIds: string[]): { removidos: number } {
  const db = getDb();
  let n = 0;
  const nomes: string[] = [];
  db.exec("BEGIN");
  try {
    for (const id of setorAntigoIds) {
      // ACL: se havia destino, precisa poder editar o órgão do destino
      const atual = db
        .prepare(`
          SELECT m.setor_antigo_id, sn.orgao_code, sa.name
          FROM mapeamento m
          LEFT JOIN setor_novo sn ON sn.id = m.setor_novo_id
          LEFT JOIN setor_antigo sa ON sa.id = m.setor_antigo_id
          WHERE m.setor_antigo_id = ?
        `)
        .get(id) as
        | { setor_antigo_id: string; orgao_code: string | null; name: string | null }
        | undefined;
      if (!atual) continue;
      if (atual.orgao_code && !podeEditarOrgao(u, atual.orgao_code)) {
        throw new RegraError(`Sem permissão para o órgão ${atual.orgao_code}`);
      }
      db.prepare("DELETE FROM mapeamento WHERE setor_antigo_id = ?").run(id);
      nomes.push(atual.name?.trim() || "(sem nome)");
      n++;
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  if (n > 0) {
    registrarAuditoria(u.email, "desfez mapeamento", null, `${n} setor(es): ${resumirNomes(nomes)}`);
  }
  return { removidos: n };
}
