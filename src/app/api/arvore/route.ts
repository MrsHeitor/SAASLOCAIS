import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { exigirUsuario } from "@/lib/auth";
import { comErros } from "@/lib/api";

/**
 * Árvore completa: órgãos + setores novos + contagem de mapeamentos recebidos
 * e a carga que cada setor herda do DE/PARA (processos vivos e usuários dos
 * setores antigos apontados para ele). O acumulado dos descendentes é somado
 * no cliente, a partir destes totais próprios.
 */
export async function GET() {
  return comErros(async () => {
    await exigirUsuario();
    const db = getDb();
    const orgaos = db.prepare("SELECT * FROM orgao ORDER BY code").all();
    const setores = db
      .prepare(`
        SELECT sn.*,
          (SELECT COUNT(*) FROM setor_novo f WHERE f.parent_code = sn.code) AS n_filhos,
          (SELECT COUNT(*) FROM mapeamento m WHERE m.setor_novo_id = sn.id) AS n_mapeamentos,
          COALESCE((
            SELECT SUM(sa.doing + sa.todo + sa.stopped)
            FROM mapeamento m JOIN setor_antigo sa ON sa.id = m.setor_antigo_id
            WHERE m.setor_novo_id = sn.id
          ), 0) AS proc_proprios,
          COALESCE((
            SELECT SUM(sa.usuarios)
            FROM mapeamento m JOIN setor_antigo sa ON sa.id = m.setor_antigo_id
            WHERE m.setor_novo_id = sn.id
          ), 0) AS usuarios_proprios,
          COALESCE((
            SELECT SUM(sa.archived)
            FROM mapeamento m JOIN setor_antigo sa ON sa.id = m.setor_antigo_id
            WHERE m.setor_novo_id = sn.id
          ), 0) AS arquivados_proprios
        FROM setor_novo sn ORDER BY sn.code
      `)
      .all();
    const unidadesLoa = db.prepare("SELECT * FROM unidade_loa ORDER BY orgao_unidade").all();
    return NextResponse.json({ orgaos, setores, unidadesLoa });
  });
}
