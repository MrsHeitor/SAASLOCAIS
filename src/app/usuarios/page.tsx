"use client";

import { useCallback, useEffect, useState } from "react";
import { UserPlus, KeyRound, Trash2 } from "lucide-react";
import AppShell from "@/components/AppShell";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import Modal from "@/components/ui/Modal";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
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
type Eu = { id: number; papel: string };

const NOVO_VAZIO = {
  nome: "",
  email: "",
  senha: "",
  papel: "secretaria",
  orgaosAtribuidos: [] as string[],
};

export default function UsuariosPage() {
  const toast = useToast();
  const [carregado, setCarregado] = useState(false);
  const [usuarios, setUsuarios] = useState<UsuarioRow[]>([]);
  const [orgaos, setOrgaos] = useState<Orgao[]>([]);
  const [eu, setEu] = useState<Eu | null>(null);
  const [novo, setNovo] = useState(NOVO_VAZIO);
  const [criando, setCriando] = useState(false);

  // redefinir senha
  const [alvoSenha, setAlvoSenha] = useState<UsuarioRow | null>(null);
  const [novaSenha, setNovaSenha] = useState("");
  const [redefinindo, setRedefinindo] = useState(false);

  // excluir
  const [alvoExcluir, setAlvoExcluir] = useState<UsuarioRow | null>(null);
  const [excluindo, setExcluindo] = useState(false);

  const carregar = useCallback(async () => {
    const [u, a] = await Promise.all([
      api<{ usuarios: UsuarioRow[]; eu: Eu }>("/api/usuarios"),
      api<{ orgaos: Orgao[] }>("/api/arvore"),
    ]);
    setUsuarios(u.usuarios);
    setEu(u.eu);
    setOrgaos(a.orgaos);
    setCarregado(true);
  }, []);

  useEffect(() => {
    carregar().catch((e) => toast("erro", e.message));
  }, [carregar, toast]);

  async function criarUsuario(e: React.FormEvent) {
    e.preventDefault();
    setCriando(true);
    try {
      await api("/api/usuarios", { method: "POST", body: JSON.stringify(novo) });
      setNovo(NOVO_VAZIO);
      await carregar();
      toast("sucesso", "Usuário criado.");
    } catch (err) {
      toast("erro", (err as Error).message);
    } finally {
      setCriando(false);
    }
  }

  async function redefinirSenha(e: React.FormEvent) {
    e.preventDefault();
    if (!alvoSenha) return;
    setRedefinindo(true);
    try {
      await api(`/api/usuarios/${alvoSenha.id}`, {
        method: "PATCH",
        body: JSON.stringify({ senha: novaSenha }),
      });
      toast("sucesso", `Senha de ${alvoSenha.email} redefinida.`);
      setAlvoSenha(null);
      setNovaSenha("");
    } catch (err) {
      toast("erro", (err as Error).message);
    } finally {
      setRedefinindo(false);
    }
  }

  async function excluirUsuario() {
    if (!alvoExcluir) return;
    setExcluindo(true);
    try {
      await api(`/api/usuarios/${alvoExcluir.id}`, { method: "DELETE" });
      toast("sucesso", `Usuário ${alvoExcluir.email} excluído.`);
      setAlvoExcluir(null);
      await carregar();
    } catch (err) {
      toast("erro", (err as Error).message);
    } finally {
      setExcluindo(false);
    }
  }

  const inputCls =
    "mt-1 w-full h-9 rounded-lg border border-border px-3 text-sm transition-colors duration-150 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

  return (
    <AppShell
      titulo="Usuários"
      subtitulo="Criar logins, redefinir senhas e remover acessos (cada um também pode trocar a própria senha pelo ícone de chave na barra lateral)"
    >
      {!carregado && <PageSkeleton />}
      {carregado && (
        <div className="space-y-4 animate-fade-in">
          <Card>
            <CardHeader titulo={`Usuários cadastrados (${usuarios.length})`} />
            <TableShell
              maxAltura="max-h-[420px]"
              className="border-0 shadow-none rounded-none"
              head={
                <tr>
                  <Th>Nome</Th>
                  <Th>Login</Th>
                  <Th>Papel</Th>
                  <Th>Órgãos</Th>
                  <Th className="w-40">Ações</Th>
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
                  <Td>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setAlvoSenha(u)}
                        title="Redefinir senha"
                        aria-label={`Redefinir senha de ${u.email}`}
                        className="p-1.5 rounded text-muted hover:text-primary hover:bg-blue-50 transition-colors duration-150"
                      >
                        <KeyRound className="w-4 h-4" aria-hidden />
                      </button>
                      {eu?.id !== u.id && (
                        <button
                          onClick={() => setAlvoExcluir(u)}
                          title="Excluir usuário"
                          aria-label={`Excluir ${u.email}`}
                          className="p-1.5 rounded text-muted hover:text-danger hover:bg-red-50 transition-colors duration-150"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden />
                        </button>
                      )}
                    </div>
                  </Td>
                </tr>
              ))}
            </TableShell>
          </Card>

          <Card>
            <CardHeader titulo="Criar novo usuário" />
            <form
              onSubmit={criarUsuario}
              className="p-4 grid grid-cols-2 md:grid-cols-4 gap-3 text-sm items-end"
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
                <span className="text-xs text-muted font-medium">Login (nome simples ou email)</span>
                <input
                  type="text"
                  required
                  placeholder="ex.: saude"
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

      {/* Redefinir senha (admin) */}
      <Modal
        aberto={alvoSenha !== null}
        onFechar={() => setAlvoSenha(null)}
        titulo={alvoSenha ? `Redefinir senha de ${alvoSenha.email}` : ""}
      >
        <form onSubmit={redefinirSenha} className="space-y-3">
          <label className="block text-sm">
            <span className="font-medium">Nova senha (mín. 6 caracteres)</span>
            <input
              type="text"
              required
              minLength={6}
              value={novaSenha}
              onChange={(e) => setNovaSenha(e.target.value)}
              className={inputCls}
            />
          </label>
          <p className="text-xs text-muted">
            Anote e repasse a nova senha para a pessoa — ela pode trocá-la depois pelo ícone de
            chave na barra lateral.
          </p>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" onClick={() => setAlvoSenha(null)}>
              Cancelar
            </Button>
            <Button type="submit" loading={redefinindo}>
              Redefinir
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        aberto={alvoExcluir !== null}
        titulo="Excluir usuário"
        mensagem={
          alvoExcluir ? (
            <>
              Excluir o acesso de <b>{alvoExcluir.nome}</b> ({alvoExcluir.email})? O trabalho já
              feito por essa pessoa (setores e mapeamentos) é mantido.
            </>
          ) : null
        }
        rotuloConfirmar="Excluir"
        perigoso
        carregando={excluindo}
        onConfirmar={excluirUsuario}
        onCancelar={() => setAlvoExcluir(null)}
      />
    </AppShell>
  );
}
