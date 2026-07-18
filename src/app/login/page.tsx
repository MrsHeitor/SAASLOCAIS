"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Building2 } from "lucide-react";
import Button from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setCarregando(true);
    try {
      const r = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, senha }),
      });
      if (!r.ok) {
        const j = await r.json().catch(() => null);
        setErro(j?.erro ?? "Falha no login");
        return;
      }
      router.push("/");
      router.refresh();
    } finally {
      setCarregando(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-sm animate-fade-in-up">
        <div className="flex flex-col items-center mb-6">
          <div className="w-12 h-12 rounded-[12px] bg-primary flex items-center justify-center shadow-[var(--shadow-card)]">
            <Building2 className="w-6 h-6 text-white" aria-hidden />
          </div>
          <h1 className="text-xl font-bold mt-3 tracking-tight">Novo Organograma</h1>
          <p className="text-sm text-muted">Prefeitura de Guaratuba — DE/PARA</p>
        </div>
        <Card className="p-6">
          <form onSubmit={entrar} className="space-y-4">
            <label className="block">
              <span className="text-sm font-medium">Usuário</span>
              <input
                type="text"
                required
                autoComplete="username"
                placeholder="nome da secretaria (ex.: saude)"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 w-full h-9 rounded-lg border border-border px-3 text-sm
                  transition-colors duration-150 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium">Senha</span>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                className="mt-1.5 w-full h-9 rounded-lg border border-border px-3 text-sm
                  transition-colors duration-150 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </label>
            {erro && (
              <p role="alert" className="text-sm text-danger bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                {erro}
              </p>
            )}
            <Button type="submit" loading={carregando} className="w-full">
              Entrar
            </Button>
          </form>
        </Card>
      </div>
    </main>
  );
}
