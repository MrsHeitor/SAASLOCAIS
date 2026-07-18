"use client";

export type BarItem = { rotulo: string; valor: number; valorSec?: number };

/**
 * Barras horizontais em HTML/CSS puro (par valor/valorSec = realizado/total).
 * Preparado para receber dados de qualquer fonte.
 */
export default function BarChart({
  dados,
  formatar = (n) => n.toLocaleString("pt-BR"),
  altura = "auto",
}: {
  dados: BarItem[];
  formatar?: (n: number) => string;
  altura?: string;
}) {
  const max = Math.max(1, ...dados.map((d) => d.valorSec ?? d.valor));
  return (
    <div className="space-y-2" style={{ height: altura }} role="img" aria-label="Gráfico de barras">
      {dados.map((d) => {
        const pctTotal = ((d.valorSec ?? d.valor) / max) * 100;
        const pctValor = (d.valor / max) * 100;
        return (
          <div key={d.rotulo} className="grid grid-cols-[110px_1fr_auto] items-center gap-2 text-xs">
            <span className="text-muted truncate" title={d.rotulo}>{d.rotulo}</span>
            <div className="relative h-4 rounded bg-slate-100 overflow-hidden">
              {d.valorSec !== undefined && (
                <div
                  className="absolute inset-y-0 left-0 bg-blue-100 rounded transition-[width] duration-300"
                  style={{ width: `${pctTotal}%` }}
                />
              )}
              <div
                className="absolute inset-y-0 left-0 bg-primary rounded transition-[width] duration-300"
                style={{ width: `${pctValor}%` }}
              />
            </div>
            <span className="tabular-nums text-muted whitespace-nowrap">
              {formatar(d.valor)}
              {d.valorSec !== undefined && <span className="text-slate-400"> / {formatar(d.valorSec)}</span>}
            </span>
          </div>
        );
      })}
    </div>
  );
}
