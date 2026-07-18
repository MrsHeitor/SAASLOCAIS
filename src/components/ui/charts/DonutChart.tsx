"use client";

export type Fatia = { rotulo: string; valor: number; cor: string };

/** Donut SVG puro com legenda. */
export default function DonutChart({
  fatias,
  centro,
  centroSub,
  tamanho = 140,
}: {
  fatias: Fatia[];
  centro?: string;
  centroSub?: string;
  tamanho?: number;
}) {
  const total = Math.max(1, fatias.reduce((s, f) => s + f.valor, 0));
  const r = 45;
  const circ = 2 * Math.PI * r;
  let acumulado = 0;

  return (
    <div className="flex items-center gap-5 flex-wrap">
      <svg
        width={tamanho}
        height={tamanho}
        viewBox="0 0 120 120"
        role="img"
        aria-label={`Gráfico de pizza: ${fatias.map((f) => `${f.rotulo} ${f.valor}`).join(", ")}`}
      >
        <circle cx="60" cy="60" r={r} fill="none" stroke="#eef1f6" strokeWidth="14" />
        {fatias.map((f) => {
          const frac = f.valor / total;
          const offset = circ * (1 - acumulado);
          acumulado += frac;
          return (
            <circle
              key={f.rotulo}
              cx="60"
              cy="60"
              r={r}
              fill="none"
              stroke={f.cor}
              strokeWidth="14"
              strokeDasharray={`${circ * frac} ${circ * (1 - frac)}`}
              strokeDashoffset={offset}
              transform="rotate(-90 60 60)"
              className="transition-all duration-300"
            />
          );
        })}
        {centro && (
          <text x="60" y="58" textAnchor="middle" className="fill-[var(--foreground)]" fontSize="18" fontWeight="700">
            {centro}
          </text>
        )}
        {centroSub && (
          <text x="60" y="74" textAnchor="middle" className="fill-[var(--muted)]" fontSize="9">
            {centroSub}
          </text>
        )}
      </svg>
      <ul className="space-y-1.5 text-xs">
        {fatias.map((f) => (
          <li key={f.rotulo} className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: f.cor }} aria-hidden />
            <span className="text-muted">{f.rotulo}</span>
            <span className="font-medium tabular-nums ml-auto">{f.valor.toLocaleString("pt-BR")}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
