"use client";

/** Barra de progresso com transição suave e cor contextual. */
export default function ProgressBar({
  pct,
  tom = "auto",
  className = "",
}: {
  pct: number;
  tom?: "auto" | "primario" | "sucesso" | "aviso";
  className?: string;
}) {
  const p = Math.max(0, Math.min(100, pct));
  const cor =
    tom === "sucesso" || (tom === "auto" && p === 100)
      ? "bg-success"
      : tom === "aviso"
      ? "bg-warning"
      : "bg-primary";
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(p)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`h-2 bg-slate-100 rounded-full overflow-hidden ${className}`}
    >
      <div
        className={`h-full rounded-full ${cor} transition-[width] duration-300 ease-out`}
        style={{ width: `${p}%` }}
      />
    </div>
  );
}
