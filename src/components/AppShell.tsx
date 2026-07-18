"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  LayoutDashboard,
  Network,
  ArrowLeftRight,
  ShieldCheck,
  Download,
  History,
  Users,
  KeyRound,
  LogOut,
  ChevronRight,
  Building2,
  Menu,
  X,
  type LucideIcon,
} from "lucide-react";
import Modal from "@/components/ui/Modal";
import Button from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/cliente";

type Eu = {
  nome: string;
  email: string;
  papel: "admin" | "secretaria";
};

const LINKS: Array<{ href: string; rotulo: string; icone: LucideIcon; soAdmin?: boolean }> = [
  { href: "/", rotulo: "Dashboard", icone: LayoutDashboard },
  { href: "/arvore", rotulo: "Árvore", icone: Network },
  { href: "/depara", rotulo: "DE/PARA", icone: ArrowLeftRight },
  { href: "/validacao", rotulo: "Validação", icone: ShieldCheck },
  { href: "/atividade", rotulo: "Atividade", icone: History, soAdmin: true },
  { href: "/usuarios", rotulo: "Usuários", icone: Users, soAdmin: true },
  { href: "/export", rotulo: "Export", icone: Download, soAdmin: true },
];

/**
 * Shell da aplicação: sidebar fixa (colapsa em telas menores) + topbar com
 * breadcrumb e usuário. Substitui a Nav horizontal antiga.
 */
export default function AppShell({
  titulo,
  subtitulo,
  acoes,
  children,
}: {
  titulo: string;
  subtitulo?: string;
  acoes?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const toast = useToast();
  const [eu, setEu] = useState<Eu | null>(null);
  const [menuAberto, setMenuAberto] = useState(false);
  const [modalSenha, setModalSenha] = useState(false);
  const [senhaAtual, setSenhaAtual] = useState("");
  const [senhaNova, setSenhaNova] = useState("");
  const [senhaConfirma, setSenhaConfirma] = useState("");
  const [trocando, setTrocando] = useState(false);

  useEffect(() => {
    fetch("/api/usuarios")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setEu(j?.eu ?? null))
      .catch(() => {});
  }, []);

  async function sair() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  async function trocarSenha(e: React.FormEvent) {
    e.preventDefault();
    if (senhaNova !== senhaConfirma) {
      toast("erro", "A confirmação não confere com a nova senha.");
      return;
    }
    setTrocando(true);
    try {
      await api("/api/usuarios/senha", {
        method: "POST",
        body: JSON.stringify({ senhaAtual, senhaNova }),
      });
      setModalSenha(false);
      setSenhaAtual("");
      setSenhaNova("");
      setSenhaConfirma("");
      toast("sucesso", "Senha alterada.");
    } catch (err) {
      toast("erro", (err as Error).message);
    } finally {
      setTrocando(false);
    }
  }

  const inputSenhaCls =
    "mt-1 w-full h-9 rounded-lg border border-border px-3 text-sm transition-colors duration-150 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

  const navItens = LINKS.filter((l) => !l.soAdmin || eu?.papel === "admin");

  const sidebar = (
    <div className="flex flex-col h-full">
      <div className="h-14 flex items-center gap-2.5 px-4 border-b border-slate-800 shrink-0">
        <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center shrink-0">
          <Building2 className="w-4 h-4 text-white" aria-hidden />
        </div>
        <div className="leading-tight">
          <div className="text-[13px] font-semibold text-white">Organograma</div>
          <div className="text-[11px] text-slate-400">Guaratuba</div>
        </div>
      </div>
      <nav className="flex-1 py-3 px-2 space-y-0.5" aria-label="Navegação principal">
        {navItens.map(({ href, rotulo, icone: Icone }) => {
          const ativo = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              onClick={() => setMenuAberto(false)}
              aria-current={ativo ? "page" : undefined}
              className={`flex items-center gap-2.5 px-3 h-9 rounded-lg text-[13px] font-medium
                transition-colors duration-150 ${
                  ativo
                    ? "bg-primary/15 text-blue-300"
                    : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                }`}
            >
              <Icone className="w-4 h-4 shrink-0" aria-hidden />
              {rotulo}
            </Link>
          );
        })}
      </nav>
      {eu && (
        <div className="p-3 border-t border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5 px-1">
            <div
              className="w-7 h-7 rounded-full bg-slate-700 text-slate-200 flex items-center justify-center text-[11px] font-semibold shrink-0"
              aria-hidden
            >
              {eu.nome.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="text-[12px] font-medium text-slate-200 truncate">{eu.nome}</div>
              <div className="text-[11px] text-slate-500">{eu.papel}</div>
            </div>
            <button
              onClick={() => setModalSenha(true)}
              title="Trocar senha"
              aria-label="Trocar senha"
              className="text-slate-500 hover:text-slate-200 transition-colors duration-150 p-1 rounded"
            >
              <KeyRound className="w-4 h-4" aria-hidden />
            </button>
            <button
              onClick={sair}
              title="Sair"
              aria-label="Sair"
              className="text-slate-500 hover:text-slate-200 transition-colors duration-150 p-1 rounded"
            >
              <LogOut className="w-4 h-4" aria-hidden />
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen">
      {/* Sidebar desktop */}
      <aside className="hidden md:block w-56 bg-slate-900 shrink-0 sticky top-0 h-screen">
        {sidebar}
      </aside>

      {/* Sidebar mobile (drawer) */}
      {menuAberto && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setMenuAberto(false)} />
          <aside className="absolute left-0 top-0 bottom-0 w-64 bg-slate-900 animate-fade-in">
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="h-14 bg-surface border-b border-border sticky top-0 z-40 flex items-center gap-3 px-4 md:px-6">
          <button
            onClick={() => setMenuAberto((v) => !v)}
            className="md:hidden text-muted hover:text-foreground"
            aria-label={menuAberto ? "Fechar menu" : "Abrir menu"}
          >
            {menuAberto ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[13px] min-w-0">
            <Link href="/" className="text-muted hover:text-foreground transition-colors duration-150">
              Organograma
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" aria-hidden />
            <span className="font-medium text-foreground truncate">{titulo}</span>
          </nav>
          <div className="ml-auto flex items-center gap-2">{acoes}</div>
        </header>

        <main className="flex-1 px-4 md:px-6 py-6 w-full max-w-[1500px] mx-auto">
          <div className="mb-5">
            <h1 className="text-2xl font-bold tracking-tight">{titulo}</h1>
            {subtitulo && <p className="text-sm text-muted mt-0.5">{subtitulo}</p>}
          </div>
          {children}
        </main>
      </div>

      {/* Trocar a própria senha (qualquer usuário) */}
      <Modal aberto={modalSenha} onFechar={() => setModalSenha(false)} titulo="Trocar minha senha">
        <form onSubmit={trocarSenha} className="space-y-3">
          <label className="block text-sm">
            <span className="font-medium">Senha atual</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={senhaAtual}
              onChange={(e) => setSenhaAtual(e.target.value)}
              className={inputSenhaCls}
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Nova senha (mín. 6 caracteres)</span>
            <input
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={senhaNova}
              onChange={(e) => setSenhaNova(e.target.value)}
              className={inputSenhaCls}
            />
          </label>
          <label className="block text-sm">
            <span className="font-medium">Confirmar nova senha</span>
            <input
              type="password"
              required
              autoComplete="new-password"
              value={senhaConfirma}
              onChange={(e) => setSenhaConfirma(e.target.value)}
              className={inputSenhaCls}
            />
          </label>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" onClick={() => setModalSenha(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={trocando}>
              Salvar nova senha
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
