import { NextResponse } from "next/server";
import { exigirUsuario, podeEditarOrgao } from "@/lib/auth";
import { comErros } from "@/lib/api";
import { criarSetor, orgaoDoCode, RegraError } from "@/lib/organograma";

export async function POST(request: Request) {
  return comErros(async () => {
    const u = await exigirUsuario();
    const b = await request.json();
    const parentCode = String(b.parentCode ?? "");
    if (!parentCode) throw new RegraError("parentCode é obrigatório");
    if (!podeEditarOrgao(u, orgaoDoCode(parentCode))) {
      throw new RegraError(`Sem permissão para o órgão ${orgaoDoCode(parentCode)}`);
    }
    const r = criarSetor({
      nome: String(b.nome ?? ""),
      sigla: String(b.sigla ?? ""),
      parentCode,
      orgaoLoa: b.orgaoLoa ?? null,
      unidadeLoa: b.unidadeLoa ?? null,
      unidadeSei: b.unidadeSei ?? null,
      habilitaPd: b.habilitaPd === undefined ? undefined : Boolean(b.habilitaPd),
      justificativa: b.justificativa ?? null,
      criadoPor: u.email,
    });
    return NextResponse.json(r, { status: 201 });
  });
}
