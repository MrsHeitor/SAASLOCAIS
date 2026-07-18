"use client";

import type { ReactNode, ThHTMLAttributes, TdHTMLAttributes } from "react";
import { Card } from "./Card";

/**
 * Tabela moderna: cabeçalho fixo, zebra stripes, hover, linhas espaçosas.
 * Uso: <TableShell head={<tr><Th>…</Th></tr>}> <tr>…</tr> </TableShell>
 */
export function TableShell({
  head,
  children,
  maxAltura = "max-h-[calc(100vh-320px)]",
  vazio,
  className = "",
}: {
  head: ReactNode;
  children: ReactNode;
  maxAltura?: string;
  vazio?: ReactNode;
  className?: string;
}) {
  return (
    <Card className={`overflow-hidden ${className}`}>
      <div className={`overflow-auto ${maxAltura}`}>
        <table className="w-full text-sm border-separate border-spacing-0">
          <thead className="sticky top-0 z-10">{head}</thead>
          <tbody className="[&>tr:nth-child(even)]:bg-slate-50/60 [&>tr:hover]:bg-blue-50/50">
            {children}
          </tbody>
        </table>
        {vazio}
      </div>
    </Card>
  );
}

export function Th({
  className = "",
  children,
  ...rest
}: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className={`bg-slate-50 text-muted text-xs font-medium text-left px-3 py-2.5
        border-b border-border whitespace-nowrap ${className}`}
      {...rest}
    >
      {children}
    </th>
  );
}

export function Td({
  className = "",
  children,
  ...rest
}: TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td className={`px-3 py-2.5 border-b border-slate-100 align-middle ${className}`} {...rest}>
      {children}
    </td>
  );
}
