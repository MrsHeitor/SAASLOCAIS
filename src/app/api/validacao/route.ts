import { NextResponse } from "next/server";
import { exigirUsuario } from "@/lib/auth";
import { comErros } from "@/lib/api";
import { validacaoGeral } from "@/lib/organograma";

export async function GET() {
  return comErros(async () => {
    await exigirUsuario();
    return NextResponse.json({ violacoes: validacaoGeral() });
  });
}
