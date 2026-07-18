"use client";

export type Ponto = { rotulo: string; valor: number };

/**
 * Linha SVG pura com área preenchida.
 * Estrutura pronta para série temporal (ex.: evolução do mapeamento) — recebe
 * qualquer array de pontos; se vazio, renderiza estado "sem dados".
 */
export default function LineChart({
  pontos,
  altura = 120,
  cor = "var(--primary)",
}: {
  pontos: Ponto[];
  altura?: number;
  cor?: string;
}) {
  if (pontos.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-xs text-muted rounded-lg bg-slate-50 border border-dashed border-border"
        style={{ height: altura }}
      >
        Sem dados suficientes — série será exibida conforme o trabalho evolui.
      </div>
    );
  }

  const W = 300;
  const H = 100;
  const max = Math.max(1, ...pontos.map((p) => p.valor));
  const passo = pontos.length > 1 ? W / (pontos.length - 1) : W;
  const xy = pontos.map((p, i) => [i * passo, H - (p.valor / max) * (H - 10) - 4]);
  const linha = xy.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x},${y}`).join(" ");
  const area = `${linha} L${W},${H} L0,${H} Z`;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full"
      style={{ height: altura }}
      preserveAspectRatio="none"
      role="img"
      aria-label="Gráfico de linha"
    >
      <path d={area} fill={cor} opacity="0.08" />
      <path d={linha} fill="none" stroke={cor} strokeWidth="2" vectorEffect="non-scaling-stroke" />
      {xy.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="2.5" fill={cor} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}
