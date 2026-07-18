import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { exigirUsuario, exigirAdmin } from "@/lib/auth";
import { comErros } from "@/lib/api";
import { RegraError } from "@/lib/organograma";
import { registrarAuditoria } from "@/lib/auditoria";

/**
 * Lista completa dos setores antigos com o estado do mapeamento.
 * (1.312 linhas — filtragem no cliente para busca/UX instantânea.)
 * `orgao_efetivo` = responsável definido pelo admin, ou a sugestão heurística.
 */
export async function GET() {
  return comErros(async () => {
    await exigirUsuario();
    const db = getDb();
    const rows = db
      .prepare(`
        SELECT sa.id, sa.code, sa.acronym, sa.name, sa.parent_name,
               sa.usuarios, sa.doing, sa.todo, sa.stopped, sa.archived,
               sa.cluster_dup, sa.sob_pai_nao_usar, sa.orgao_sugerido,
               ra.orgao_code AS orgao_responsavel,
               COALESCE(ra.orgao_code, sa.orgao_sugerido) AS orgao_efetivo,
               m.setor_novo_id, m.sem_destino, m.justificativa, m.mapeado_por, m.mapeado_em,
               sn.code AS destino_code, sn.sigla AS destino_sigla, sn.nome AS destino_nome,
               sn.orgao_code AS destino_orgao
        FROM setor_antigo sa
        LEFT JOIN responsavel_antigo ra ON ra.setor_antigo_id = sa.id
        LEFT JOIN mapeamento m ON m.setor_antigo_id = sa.id
        LEFT JOIN setor_novo sn ON sn.id = m.setor_novo_id
        ORDER BY sa.name
      `)
      .all();
    return NextResponse.json({ antigos: rows });
  });
}

/**
 * POST { ids: string[], orgao: string | null } — (admin) define qual órgão é
 * responsável por triar/mapear os setores antigos selecionados.
 * `orgao: null` remove a atribuição manual (volta a valer a sugestão).
 */
export async function POST(request: Request) {
  return comErros(async () => {
    const u = await exigirAdmin();
    const b = await request.json();
    const ids: string[] = Array.isArray(b.ids) ? b.ids.map(String) : [];
    if (ids.length === 0) throw new RegraError("Nenhum setor antigo selecionado");
    const orgao: string | null = b.orgao ? String(b.orgao) : null;

    const db = getDb();
    if (orgao) {
      const existe = db.prepare("SELECT 1 FROM orgao WHERE code = ?").get(orgao);
      if (!existe) throw new RegraError(`Órgão '${orgao}' não existe`);
    }

    const upsert = db.prepare(`
      INSERT INTO responsavel_antigo (setor_antigo_id, orgao_code, definido_por, definido_em)
      VALUES (?, ?, ?, datetime('now'))
      ON CONFLICT(setor_antigo_id) DO UPDATE SET
        orgao_code = excluded.orgao_code,
        definido_por = excluded.definido_por,
        definido_em = excluded.definido_em
    `);
    const remover = db.prepare("DELETE FROM responsavel_antigo WHERE setor_antigo_id = ?");

    let n = 0;
    db.exec("BEGIN");
    try {
      for (const id of ids) {
        const sa = db.prepare("SELECT id FROM setor_antigo WHERE id = ?").get(id);
        if (!sa) throw new RegraError(`Setor antigo '${id}' não existe`);
        if (orgao) upsert.run(id, orgao, u.email);
        else remover.run(id);
        n++;
      }
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }

    registrarAuditoria(
      u.email,
      orgao ? "definiu responsável" : "removeu responsável",
      orgao ? `órgão ${orgao}` : null,
      `${n} setor(es) antigos`
    );
    return NextResponse.json({ atualizados: n });
  });
}
