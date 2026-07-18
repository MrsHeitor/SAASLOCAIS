import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { exigirUsuario } from "@/lib/auth";
import { comErros } from "@/lib/api";

/** Árvore completa: órgãos + setores novos + contagem de mapeamentos recebidos. */
export async function GET() {
  return comErros(async () => {
    await exigirUsuario();
    const db = getDb();
    const orgaos = db.prepare("SELECT * FROM orgao ORDER BY code").all();
    const setores = db
      .prepare(`
        SELECT sn.*,
          (SELECT COUNT(*) FROM setor_novo f WHERE f.parent_code = sn.code) AS n_filhos,
          (SELECT COUNT(*) FROM mapeamento m WHERE m.setor_novo_id = sn.id) AS n_mapeamentos
        FROM setor_novo sn ORDER BY sn.code
      `)
      .all();
    const unidadesLoa = db.prepare("SELECT * FROM unidade_loa ORDER BY orgao_unidade").all();
    return NextResponse.json({ orgaos, setores, unidadesLoa });
  });
}
