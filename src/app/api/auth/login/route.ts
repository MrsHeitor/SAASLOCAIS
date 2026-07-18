import { NextResponse } from "next/server";
import { login } from "@/lib/auth";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email : "";
  const senha = typeof body?.senha === "string" ? body.senha : "";
  if (!email || !senha) {
    return NextResponse.json({ erro: "Informe email e senha" }, { status: 400 });
  }
  const u = await login(email, senha);
  if (!u) {
    return NextResponse.json({ erro: "Email ou senha inválidos" }, { status: 401 });
  }
  return NextResponse.json({ usuario: u });
}
