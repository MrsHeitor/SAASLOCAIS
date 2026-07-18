import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { exigirAdmin } from "@/lib/auth";
import { comErros } from "@/lib/api";
import { validacaoGeral, RegraError } from "@/lib/organograma";

function csvEscape(v: string | number | null | undefined): string {
  const s = v == null ? "" : String(v);
  if (s.includes(";") || s.includes('"') || s.includes("\n")) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

function gerarCsv(linhas: Array<Array<string | number | null>>): string {
  // BOM (U+FEFF) para o Excel abrir UTF-8 corretamente
  const bom = String.fromCharCode(0xfeff);
  return bom + linhas.map((l) => l.map(csvEscape).join(";")).join("\r\n") + "\r\n";
}

/** GET /api/export?tipo=organograma|depara&forcar=1 */
export async function GET(request: Request) {
  return comErros(async () => {
    await exigirAdmin();
    const url = new URL(request.url);
    const tipo = url.searchParams.get("tipo");
    const forcar = url.searchParams.get("forcar") === "1";

    // Regra 9: gate de validação geral (erros bloqueiam; pode forçar conscientemente)
    const erros = validacaoGeral().filter((v) => v.gravidade === "erro");
    if (erros.length > 0 && !forcar) {
      throw new RegraError(
        `Existem ${erros.length} erro(s) de validação pendentes. Resolva-os ou use "forçar export".`, 9
      );
    }

    const db = getDb();

    if (tipo === "organograma") {
      const rows = db
        .prepare(`
          SELECT code, sigla, nome, parent_code, orgao_loa, unidade_loa, unidade_sei, habilita_pd
          FROM setor_novo ORDER BY code
        `)
        .all() as unknown as Array<{
          code: string; sigla: string; nome: string; parent_code: string;
          orgao_loa: string | null; unidade_loa: string | null; unidade_sei: string | null;
          habilita_pd: number;
        }>;
      const linhas: Array<Array<string | number | null>> = [
        ["code", "sigla", "nome", "code_do_pai", "orgao_loa", "unidade_loa", "unidade_sei", "habilita_pd"],
        ...rows.map((r) => [
          r.code, r.sigla, r.nome, r.parent_code, r.orgao_loa, r.unidade_loa,
          r.unidade_sei, r.habilita_pd === 1 ? "true" : "false",
        ]),
      ];
      return new NextResponse(gerarCsv(linhas), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="organograma_novo.csv"',
        },
      });
    }

    if (tipo === "depara") {
      const rows = db
        .prepare(`
          SELECT sa.id, sa.name, m.sem_destino, m.justificativa,
                 sn.code AS novo_code, sn.nome AS novo_nome
          FROM setor_antigo sa
          LEFT JOIN mapeamento m ON m.setor_antigo_id = sa.id
          LEFT JOIN setor_novo sn ON sn.id = m.setor_novo_id
          ORDER BY sa.name
        `)
        .all() as unknown as Array<{
          id: string; name: string; sem_destino: number | null;
          justificativa: string | null; novo_code: string | null; novo_nome: string | null;
        }>;
      const linhas: Array<Array<string | number | null>> = [
        ["setor_antigo_id", "setor_antigo_nome", "setor_novo_code", "setor_novo_nome", "sem_destino", "justificativa"],
        ...rows.map((r) => [
          r.id, r.name, r.novo_code, r.novo_nome,
          r.sem_destino === 1 ? "true" : "false", r.justificativa,
        ]),
      ];
      return new NextResponse(gerarCsv(linhas), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="depara.csv"',
        },
      });
    }

    throw new RegraError("tipo deve ser 'organograma' ou 'depara'");
  });
}
