import { NextResponse } from "next/server";
import { exigirUsuario, podeEditarOrgao } from "@/lib/auth";
import { comErros } from "@/lib/api";
import { editarSetor, excluirSetor, obterSetor, RegraError } from "@/lib/organograma";

type Ctx = { params: Promise<{ id: string }> };

async function checarAcesso(id: number) {
  const u = await exigirUsuario();
  const setor = obterSetor(id);
  if (!setor) throw new RegraError("Setor não encontrado");
  if (!podeEditarOrgao(u, setor.orgao_code)) {
    throw new RegraError(`Sem permissão para o órgão ${setor.orgao_code}`);
  }
  return { u, setor };
}

export async function PATCH(request: Request, ctx: Ctx) {
  return comErros(async () => {
    const { id } = await ctx.params;
    const { u } = await checarAcesso(Number(id));
    const b = await request.json();
    const r = editarSetor(Number(id), {
      nome: b.nome,
      sigla: b.sigla,
      orgaoLoa: b.orgaoLoa,
      unidadeLoa: b.unidadeLoa,
      unidadeSei: b.unidadeSei,
      habilitaPd: b.habilitaPd === undefined ? undefined : Boolean(b.habilitaPd),
      justificativa: b.justificativa,
      status: b.status,
    }, u.email);
    return NextResponse.json(r);
  });
}

export async function DELETE(_request: Request, ctx: Ctx) {
  return comErros(async () => {
    const { id } = await ctx.params;
    const { u } = await checarAcesso(Number(id));
    excluirSetor(Number(id), u.email);
    return NextResponse.json({ ok: true });
  });
}
