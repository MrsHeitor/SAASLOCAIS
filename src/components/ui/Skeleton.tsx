"use client";

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton rounded-lg ${className}`} aria-hidden />;
}

/** Skeleton de página com cards + tabela (usado enquanto os dados carregam). */
export function PageSkeleton() {
  return (
    <div className="space-y-4 animate-fade-in" role="status" aria-label="Carregando">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-10" />
      <Skeleton className="h-72" />
    </div>
  );
}
