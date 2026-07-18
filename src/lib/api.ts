import { NextResponse } from "next/server";
import { AuthError } from "./auth";
import { RegraError } from "./organograma";

/** Converte erros de negócio/auth em respostas JSON padronizadas. */
export async function comErros(fn: () => Promise<Response> | Response): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AuthError) {
      return NextResponse.json({ erro: e.message }, { status: e.status });
    }
    if (e instanceof RegraError) {
      return NextResponse.json({ erro: e.message, regra: e.regra }, { status: 422 });
    }
    console.error(e);
    return NextResponse.json({ erro: "Erro interno" }, { status: 500 });
  }
}
