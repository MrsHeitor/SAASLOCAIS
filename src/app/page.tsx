"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Network,
  ArrowLeftRight,
  Activity,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react";
import AppShell from "@/components/AppShell";
import IndicadorCard from "@/components/ui/IndicadorCard";
import ProgressBar from "@/components/ui/ProgressBar";
import { Card, CardHeader } from "@/components/ui/Card";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { TableShell, Th, Td } from "@/components/ui/TableShell";
import BarChart from "@/components/ui/charts/BarChart";
import DonutChart from "@/components/ui/charts/DonutChart";
import { api, fmtNum } from "@/lib/cliente";

type Dash = {
  totalNovos: number;
  metaMax: number;
  totalAntigos: number;
  mapeados: number;
  totalVivos: number;
  vivosCobertos: number;
  porOrgao: Array<{
    code: string;
    sigla: string;
    nome: string;
    setores_novos: number;
    antigos_sugeridos: number;
    antigos_resolvidos: number;
  }>;
  semSugestao: { n: number; resolvidos: number };
  erros: number;
  avisos: number;
  eu: { papel: "admin" | "secretaria"; orgaos: string[] };
};

export default function DashboardPage() {
  const router = useRouter();
  const [d, setD] = useState<Dash | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    api<Dash>("/api/dashboard").then(setD).catch((e) => setErro(e.message));
  }, []);

  const pctMapeados = d && d.totalAntigos ? Math.round((d.mapeados / d.totalAntigos) * 100) : 0;
  const pctVivos = d && d.totalVivos ? Math.round((d.vivosCobertos / d.totalVivos) * 100) : 0;
  const acima = d ? d.totalNovos > d.metaMax : false;

  // resumo dos órgãos do usuário logado (perfil secretaria)
  const meusOrgaos = d?.eu.papel === "secretaria" ? d.eu.orgaos : [];
  const meuResumo = d
    ? d.porOrgao
        .filter((o) => meusOrgaos.includes(o.code))
        .reduce(
          (acc, o) => ({
            siglas: [...acc.siglas, o.sigla],
            total: acc.total + o.antigos_sugeridos,
            resolvidos: acc.resolvidos + o.antigos_resolvidos,
            setoresNovos: acc.setoresNovos + o.setores_novos,
          }),
          { siglas: [] as string[], total: 0, resolvidos: 0, setoresNovos: 0 }
        )
    : null;

  return (
    <AppShell
      titulo="Dashboard"
      subtitulo="Visão geral do progresso da reestruturação do organograma"
    >
      {erro && (
        <Card className="p-4 text-sm text-danger" role="alert">
          {erro}
        </Card>
      )}
      {!d && !erro && <PageSkeleton />}
      {d && (
        <div className="space-y-4 animate-fade-in">
          {meuResumo && meusOrgaos.length > 0 && (
            <div className="bg-blue-50 border border-blue-200 rounded-[12px] px-4 py-3 text-sm flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-semibold text-blue-900">
                Seu trabalho ({meuResumo.siglas.join(", ")}):
              </span>
              <span className="text-blue-800">
                <b>{fmtNum(meuResumo.total - meuResumo.resolvidos)}</b> setor(es) antigos pendentes
                de {fmtNum(meuResumo.total)} · {fmtNum(meuResumo.setoresNovos)} setor(es) novos
                criados
              </span>
              <Link href="/depara" className="text-primary font-medium hover:underline">
                resolver pendências →
              </Link>
            </div>
          )}
          {acima && (
            <div
              role="alert"
              className="bg-amber-50 border border-amber-200 text-amber-800 rounded-[12px] px-4 py-3 text-sm flex items-center gap-2.5"
            >
              <AlertTriangle className="w-4.5 h-4.5 shrink-0" aria-hidden />
              <span>
                O organograma novo tem <b>{fmtNum(d.totalNovos)}</b> setores — acima da meta de{" "}
                {d.metaMax}. Reveja o dimensionamento.
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            <IndicadorCard
              icone={Network}
              titulo="Setores novos criados"
              valor={fmtNum(d.totalNovos)}
              sub={`meta 100–${d.metaMax}`}
              tom={acima ? "aviso" : d.totalNovos >= 100 ? "sucesso" : "primario"}
              onClick={() => router.push("/arvore")}
            />
            <IndicadorCard
              icone={ArrowLeftRight}
              titulo="Setores antigos resolvidos"
              valor={`${pctMapeados}%`}
              sub={`${fmtNum(d.mapeados)} de ${fmtNum(d.totalAntigos)}`}
              tom={pctMapeados === 100 ? "sucesso" : "primario"}
              onClick={() => router.push("/depara")}
            />
            <IndicadorCard
              icone={Activity}
              titulo="Processos vivos cobertos"
              valor={`${pctVivos}%`}
              sub={`${fmtNum(d.vivosCobertos)} de ${fmtNum(d.totalVivos)} (doing+todo)`}
              tom={pctVivos === 100 ? "sucesso" : "neutro"}
            />
            <IndicadorCard
              icone={ShieldCheck}
              titulo="Validação"
              valor={`${fmtNum(d.erros)} erro(s)`}
              sub={`${fmtNum(d.avisos)} aviso(s)`}
              tom={d.erros > 0 ? "erro" : d.avisos > 0 ? "aviso" : "sucesso"}
              onClick={() => router.push("/validacao")}
            />
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader titulo="Resolução do DE/PARA" />
              <div className="p-4">
                <DonutChart
                  centro={`${pctMapeados}%`}
                  centroSub="resolvidos"
                  fatias={[
                    { rotulo: "Mapeados / sem destino", valor: d.mapeados, cor: "var(--success)" },
                    { rotulo: "Pendentes", valor: d.totalAntigos - d.mapeados, cor: "#e2e8f0" },
                  ]}
                />
              </div>
            </Card>
            <Card>
              <CardHeader titulo="Resolvidos por órgão (top 8)" />
              <div className="p-4">
                <BarChart
                  dados={[...d.porOrgao]
                    .filter((o) => o.antigos_sugeridos > 0)
                    .sort((a, b) => b.antigos_sugeridos - a.antigos_sugeridos)
                    .slice(0, 8)
                    .map((o) => ({
                      rotulo: o.sigla,
                      valor: o.antigos_resolvidos,
                      valorSec: o.antigos_sugeridos,
                    }))}
                />
              </div>
            </Card>
          </div>

          <Card>
            <CardHeader
              titulo="Pendências por órgão (responsável definido pelo admin ou sugestão automática)"
              acao={
                <Link href="/depara" className="text-xs text-primary hover:underline font-medium">
                  ir para o DE/PARA →
                </Link>
              }
            />
            <TableShell
              maxAltura="max-h-[480px]"
              className="border-0 shadow-none rounded-t-none"
              head={
                <tr>
                  <Th>Órgão</Th>
                  <Th className="text-right">Setores novos</Th>
                  <Th className="text-right">Antigos sugeridos</Th>
                  <Th className="text-right">Resolvidos</Th>
                  <Th className="text-right">Pendentes</Th>
                  <Th className="w-44">Progresso</Th>
                </tr>
              }
            >
              {d.porOrgao.map((o) => {
                const pend = o.antigos_sugeridos - o.antigos_resolvidos;
                const pct = o.antigos_sugeridos
                  ? Math.round((o.antigos_resolvidos / o.antigos_sugeridos) * 100)
                  : 100;
                const meu = meusOrgaos.includes(o.code);
                return (
                  <tr key={o.code} className={meu ? "!bg-blue-50/70" : ""}>
                    <Td>
                      <span className="font-mono text-xs text-muted mr-2">{o.code}</span>
                      <span className="font-medium">{o.sigla}</span>
                      {meu && (
                        <span className="ml-2 text-[11px] font-semibold text-primary">seu órgão</span>
                      )}
                    </Td>
                    <Td className="text-right tabular-nums">{fmtNum(o.setores_novos)}</Td>
                    <Td className="text-right tabular-nums">{fmtNum(o.antigos_sugeridos)}</Td>
                    <Td className="text-right tabular-nums text-green-600">
                      {fmtNum(o.antigos_resolvidos)}
                    </Td>
                    <Td
                      className={`text-right tabular-nums ${
                        pend > 0 ? "text-amber-600 font-medium" : "text-muted"
                      }`}
                    >
                      {fmtNum(pend)}
                    </Td>
                    <Td>
                      <ProgressBar pct={pct} />
                    </Td>
                  </tr>
                );
              })}
              <tr className="bg-slate-50/80">
                <Td className="text-muted italic">
                  Sem responsável definido (admin: use “definir responsável” no DE/PARA)
                </Td>
                <Td className="text-right">—</Td>
                <Td className="text-right tabular-nums">{fmtNum(d.semSugestao.n)}</Td>
                <Td className="text-right tabular-nums text-green-600">
                  {fmtNum(d.semSugestao.resolvidos)}
                </Td>
                <Td className="text-right tabular-nums text-amber-600 font-medium">
                  {fmtNum(d.semSugestao.n - d.semSugestao.resolvidos)}
                </Td>
                <Td>
                  <ProgressBar
                    pct={
                      d.semSugestao.n
                        ? Math.round((d.semSugestao.resolvidos / d.semSugestao.n) * 100)
                        : 100
                    }
                  />
                </Td>
              </tr>
            </TableShell>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
