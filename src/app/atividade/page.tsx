"use client";

import { useEffect, useMemo, useState } from "react";
import { History } from "lucide-react";
import AppShell from "@/components/AppShell";
import Badge from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { PageSkeleton } from "@/components/ui/Skeleton";
import EmptyState from "@/components/ui/EmptyState";
import SearchBar from "@/components/ui/SearchBar";
import { TableShell, Th, Td } from "@/components/ui/TableShell";
import { api, fmtDataHora, fmtNum } from "@/lib/cliente";

type Evento = {
  id: number;
  quando: string;
  usuario: string;
  acao: string;
  alvo: string | null;
  detalhe: string | null;
};

const TOM_ACAO: Record<string, "sucesso" | "erro" | "aviso" | "primario" | "neutro"> = {
  "criou setor": "sucesso",
  "editou setor": "primario",
  "excluiu setor": "erro",
  "mapeou DE/PARA": "sucesso",
  "desfez mapeamento": "aviso",
  "marcou sem destino": "aviso",
  "definiu responsável": "primario",
  "removeu responsável": "neutro",
  "criou usuário": "primario",
};

export default function AtividadePage() {
  const [eventos, setEventos] = useState<Evento[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState("");

  useEffect(() => {
    api<{ eventos: Evento[] }>("/api/auditoria")
      .then((j) => setEventos(j.eventos))
      .catch((e) => setErro(e.message));
  }, []);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return eventos ?? [];
    return (eventos ?? []).filter((e) =>
      `${e.usuario} ${e.acao} ${e.alvo ?? ""} ${e.detalhe ?? ""}`.toLowerCase().includes(q)
    );
  }, [eventos, busca]);

  return (
    <AppShell
      titulo="Atividade"
      subtitulo="Quem fez o quê e quando — setores criados/editados/excluídos, mapeamentos, responsáveis e usuários"
    >
      {erro && (
        <Card className="p-4 text-sm text-danger" role="alert">
          {erro}
        </Card>
      )}
      {eventos === null && !erro && <PageSkeleton />}
      {eventos !== null && (
        <div className="space-y-3 animate-fade-in">
          <div className="flex flex-wrap items-center gap-2">
            <SearchBar
              valor={busca}
              onMudar={setBusca}
              placeholder="Buscar por pessoa, ação ou setor…"
              className="w-72"
            />
            <span className="text-sm text-muted">
              {fmtNum(filtrados.length)} evento(s) — mostrando os últimos 400
            </span>
          </div>
          <TableShell
            maxAltura="max-h-[calc(100vh-280px)]"
            head={
              <tr>
                <Th className="w-32">Quando</Th>
                <Th>Quem</Th>
                <Th>Ação</Th>
                <Th>Alvo</Th>
                <Th>Detalhe</Th>
              </tr>
            }
            vazio={
              filtrados.length === 0 ? (
                <EmptyState
                  icone={History}
                  titulo="Nenhuma atividade registrada"
                  descricao="As ações aparecerão aqui conforme a equipe for trabalhando."
                />
              ) : undefined
            }
          >
            {filtrados.map((e) => (
              <tr key={e.id}>
                <Td className="text-xs text-muted whitespace-nowrap tabular-nums">
                  {fmtDataHora(e.quando)}
                </Td>
                <Td className="text-xs font-medium">{e.usuario}</Td>
                <Td>
                  <Badge tom={TOM_ACAO[e.acao] ?? "neutro"}>{e.acao}</Badge>
                </Td>
                <Td className="text-xs">{e.alvo ?? "—"}</Td>
                <Td className="text-xs text-muted max-w-md truncate" title={e.detalhe ?? undefined}>
                  {e.detalhe ?? "—"}
                </Td>
              </tr>
            ))}
          </TableShell>
        </div>
      )}
    </AppShell>
  );
}
