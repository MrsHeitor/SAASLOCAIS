import { NextResponse } from "next/server";
import { exigirUsuario } from "@/lib/auth";
import { comErros } from "@/lib/api";
import { RegraError } from "@/lib/organograma";
import { atribuirDestino, marcarSemDestino, removerMapeamento } from "@/lib/mapeamento";

/**
 * POST { acao: 'atribuir', ids: string[], setorNovoId: number }
 * POST { acao: 'sem_destino', ids: string[], justificativa?: string }
 * POST { acao: 'remover', ids: string[] }
 */
export async function POST(request: Request) {
  return comErros(async () => {
    const u = await exigirUsuario();
    const b = await request.json();
    const ids: string[] = Array.isArray(b.ids) ? b.ids.map(String) : [];
    if (ids.length === 0) throw new RegraError("Nenhum setor antigo selecionado");

    switch (b.acao) {
      case "atribuir": {
        const r = atribuirDestino(u, ids, Number(b.setorNovoId));
        return NextResponse.json(r);
      }
      case "sem_destino": {
        const r = marcarSemDestino(u, ids, b.justificativa);
        return NextResponse.json(r);
      }
      case "remover": {
        const r = removerMapeamento(u, ids);
        return NextResponse.json(r);
      }
      default:
        throw new RegraError("Ação inválida");
    }
  });
}
