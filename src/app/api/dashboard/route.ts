import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { exigirUsuario } from "@/lib/auth";
import { comErros } from "@/lib/api";
import { META_MAX_SETORES, validacaoGeral } from "@/lib/organograma";

export async function GET() {
  return comErros(async () => {
    const u = await exigirUsuario();
    const db = getDb();

    const totalNovos = (db.prepare("SELECT COUNT(*) n FROM setor_novo").get() as { n: number }).n;
    const totalAntigos = (db.prepare("SELECT COUNT(*) n FROM setor_antigo").get() as { n: number }).n;
    const mapeados = (db.prepare("SELECT COUNT(*) n FROM mapeamento").get() as { n: number }).n;

    const vivos = db
      .prepare(`
        SELECT
          SUM(doing + todo) AS total_vivos,
          SUM(CASE WHEN m.setor_antigo_id IS NOT NULL AND m.sem_destino = 0 THEN doing + todo ELSE 0 END) AS vivos_cobertos
        FROM setor_antigo sa
        LEFT JOIN mapeamento m ON m.setor_antigo_id = sa.id
      `)
      .get() as { total_vivos: number; vivos_cobertos: number };

    // órgão efetivo de um setor antigo = responsável definido pelo admin > sugestão heurística
    const porOrgao = db
      .prepare(`
        SELECT o.code, o.sigla, o.nome,
          (SELECT COUNT(*) FROM setor_novo sn WHERE sn.orgao_code = o.code) AS setores_novos,
          (SELECT COUNT(*) FROM setor_antigo sa
             LEFT JOIN responsavel_antigo ra ON ra.setor_antigo_id = sa.id
           WHERE COALESCE(ra.orgao_code, sa.orgao_sugerido) = o.code) AS antigos_sugeridos,
          (SELECT COUNT(*) FROM setor_antigo sa
             LEFT JOIN responsavel_antigo ra ON ra.setor_antigo_id = sa.id
             JOIN mapeamento m ON m.setor_antigo_id = sa.id
           WHERE COALESCE(ra.orgao_code, sa.orgao_sugerido) = o.code) AS antigos_resolvidos
        FROM orgao o ORDER BY o.code
      `)
      .all();

    const semSugestao = db
      .prepare(`
        SELECT COUNT(*) n,
          SUM(CASE WHEN m.setor_antigo_id IS NOT NULL THEN 1 ELSE 0 END) resolvidos
        FROM setor_antigo sa
        LEFT JOIN responsavel_antigo ra ON ra.setor_antigo_id = sa.id
        LEFT JOIN mapeamento m ON m.setor_antigo_id = sa.id
        WHERE COALESCE(ra.orgao_code, sa.orgao_sugerido) IS NULL
      `)
      .get() as { n: number; resolvidos: number };

    const violacoes = validacaoGeral();

    return NextResponse.json({
      totalNovos,
      metaMax: META_MAX_SETORES,
      totalAntigos,
      mapeados,
      totalVivos: vivos.total_vivos ?? 0,
      vivosCobertos: vivos.vivos_cobertos ?? 0,
      porOrgao,
      semSugestao,
      erros: violacoes.filter((v) => v.gravidade === "erro").length,
      avisos: violacoes.filter((v) => v.gravidade === "aviso").length,
      eu: { papel: u.papel, orgaos: u.orgaosAtribuidos },
    });
  });
}
