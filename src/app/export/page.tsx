"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, FileSpreadsheet, UserPlus, AlertTriangle } from "lucide-react";
import AppShell from "@/components/AppShell";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import { Card, CardHeader } from "@/components/ui/Card";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { TableShell, Th, Td } from "@/components/ui/TableShell";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/cliente";

type UsuarioRow = {
  id: number;
  nome: string;
  email: string;
  papel: string;
  orgaos_atribuidos: string;
};
type Orgao = { code: string; sigla: string };

export default function ExportPage() {
  const toast = useToast();
  const [carregado, setCarregado] = useState(false);
  const [erros, setErros] = useState<number | null>(null);
  const [usuarios, setUsuarios] = useState<UsuarioRow[]>([]);
  const [orgaos, setOrgaos] = useState<Orgao[]>([]);
  const [novo, setNovo] = useState({
    nome: "",
    email: "",
    senha: "",
    papel: "secretaria",
    orgaosAtribuidos: [] as string[],
  });
  const [criando, setCriando] = useState(false);

  const carregar = useCallback(async () => {
    const [v, u, a] = await Promise.all([
      api<{ violacoes: Array<{ gravidade: string }> }>("/api/validacao"),
      api<{ usuarios: UsuarioRow[] }>("/api/usuarios"),
      api<{ orgaos: Orgao[] }>("/api/arvore"),
    ]);
    setErros(v.violacoes.filter((x) => x.gravidade === "erro").length);
    setUsuarios(u.usuarios);
    setOrgaos(a.orgaos);
    setCarregado(true);
  }, []);

  useEffect(() => {
    carregar().catch((e) => toast("erro", e.message));
  }, [carregar, toast]);

  async function baixar(tipo: "organograma" | "depara", forcar = false) {
    const r = await fetch(`/api/export?tipo=${tipo}${forcar ? "&forcar=1" : ""}`);
    if (!r.ok) {
      const j = await r.json().catch(() => null);
      toast("erro", j?.erro ?? `Erro ${r.status}`);
      return;
    }
    const blob = await r.blob();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = tipo === "organograma" ? "organograma_novo.csv" : "depara.csv";
    a.click();
    URL.revokeObjectURL(a.href);
    toast("sucesso", `${a.download} gerado.`);
  }

  async function criarUsuario(e: React.FormEvent) {
    e.preventDefault();
    setCriando(true);
    try {
      await api("/api/usuarios", { method: "POST", body: JSON.stringify(novo) });
      setNovo({ nome: "", email: "", senha: "", papel: "secretaria", orgaosAtribuidos: [] });
      await carregar();
      toast("sucesso", "Usuário criado.");
    } catch (err) {
      toast("erro", (err as Error).message);
    } finally {
      setCriando(false);
    }
  }

  const inputCls =
    "mt-1 w-full h-9 rounded-lg border border-border px-3 text-sm transition-colors duration-150 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

  return (
    <AppShell
      titulo="Export & Administração"
      subtitulo="Artefatos finais para a implantação real e gestão de usuários"
    >
      {!carregado && <PageSkeleton />}
      {carregado && (
        <div className="space-y-4 animate-fade-in">
          <Card>
            <CardHeader titulo="Exportar artefatos finais (UTF-8)" />
            <div className="p-4 space-y-3">
              {erros !== null && erros > 0 && (
                <div
                  role="alert"
                  className="bg-red-50 border border-red-200 text-red-800 rounded-lg px-3.5 py-2.5 text-sm flex items-center gap-2.5"
                >
                  <AlertTriangle className="w-4.5 h-4.5 shrink-0" aria-hidden />
                  {erros} erro(s) de validação pendentes — o export normal está bloqueado (Regra 9).
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => baixar("organograma")}>
                  <Download className="w-4 h-4" aria-hidden /> organograma_novo.csv
                </Button>
                <Button onClick={() => baixar("depara")}>
                  <Download className="w-4 h-4" aria-hidden /> depara.csv
                </Button>
                {erros !== null && erros > 0 && (
                  <>
                    <Button variant="warning" onClick={() => baixar("organograma", true)}>
                      forçar organograma
                    </Button>
                    <Button variant="warning" onClick={() => baixar("depara", true)}>
                      forçar depara
                    </Button>
                  </>
                )}
              </div>
              <p className="text-xs text-muted flex items-start gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden />
                <span>
                  <code>code;sigla;nome;code_do_pai;orgao_loa;unidade_loa;unidade_sei;habilita_pd</code>
                  {" e "}
                  <code>
                    setor_antigo_id;setor_antigo_nome;setor_novo_code;setor_novo_nome;sem_destino;justificativa
                  </code>
                </span>
              </p>
            </div>
          </Card>

          <Card>
            <CardHeader titulo="Usuários" />
            <TableShell
              maxAltura="max-h-[360px]"
              className="border-0 shadow-none rounded-none"
              head={
                <tr>
                  <Th>Nome</Th>
                  <Th>Email</Th>
                  <Th>Papel</Th>
                  <Th>Órgãos</Th>
                </tr>
              }
            >
              {usuarios.map((u) => (
                <tr key={u.id}>
                  <Td className="font-medium">{u.nome}</Td>
                  <Td className="text-muted">{u.email}</Td>
                  <Td>
                    <Badge tom={u.papel === "admin" ? "primario" : "neutro"}>{u.papel}</Badge>
                  </Td>
                  <Td className="text-xs text-muted">
                    {u.papel === "admin" ? "todos" : u.orgaos_atribuidos || "—"}
                  </Td>
                </tr>
              ))}
            </TableShell>

            <form
              onSubmit={criarUsuario}
              className="border-t border-border p-4 grid grid-cols-2 md:grid-cols-4 gap-3 text-sm items-end"
            >
              <label className="block">
                <span className="text-xs text-muted font-medium">Nome</span>
                <input
                  required
                  value={novo.nome}
                  onChange={(e) => setNovo({ ...novo, nome: e.target.value })}
                  className={inputCls}
                />
              </label>
              <label className="block">
                <span className="text-xs text-muted font-medium">Email</span>
                <input
                  type="email"
                  required
                  value={novo.email}
                  onChange={(e) => setNovo({ ...novo, email: e.target.value })}
                  className={inputCls}
                />
              </label>
              <label className="block">
                <span className="text-xs text-muted font-medium">Senha (mín. 6)</span>
                <input
                  type="text"
                  required
                  minLength={6}
                  value={novo.senha}
                  onChange={(e) => setNovo({ ...novo, senha: e.target.value })}
                  className={inputCls}
                />
              </label>
              <label className="block">
                <span className="text-xs text-muted font-medium">Papel</span>
                <select
                  value={novo.papel}
                  onChange={(e) => setNovo({ ...novo, papel: e.target.value })}
                  className={inputCls}
                >
                  <option value="secretaria">secretaria</option>
                  <option value="admin">admin</option>
                </select>
              </label>
              {novo.papel === "secretaria" && (
                <fieldset className="col-span-2 md:col-span-4">
                  <legend className="text-xs text-muted font-medium">Órgãos atribuídos</legend>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {orgaos.map((o) => {
                      const on = novo.orgaosAtribuidos.includes(o.code);
                      return (
                        <button
                          type="button"
                          key={o.code}
                          aria-pressed={on}
                          onClick={() =>
                            setNovo({
                              ...novo,
                              orgaosAtribuidos: on
                                ? novo.orgaosAtribuidos.filter((c) => c !== o.code)
                                : [...novo.orgaosAtribuidos, o.code],
                            })
                          }
                          className={`px-2.5 h-7 rounded-lg text-xs border transition-colors duration-150 ${
                            on
                              ? "bg-primary text-white border-primary"
                              : "bg-surface border-border text-muted hover:text-foreground hover:bg-slate-50"
                          }`}
                        >
                          {o.code} {o.sigla}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              )}
              <Button type="submit" loading={criando} className="col-span-2 md:col-span-1">
                <UserPlus className="w-4 h-4" aria-hidden /> Criar usuário
              </Button>
            </form>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
