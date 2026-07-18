"use client";

import type { ReactNode } from "react";
import Modal from "./Modal";
import Button from "./Button";

/** Diálogo de confirmação — substitui window.confirm. */
export default function ConfirmDialog({
  aberto,
  titulo,
  mensagem,
  rotuloConfirmar = "Confirmar",
  perigoso = false,
  carregando = false,
  onConfirmar,
  onCancelar,
}: {
  aberto: boolean;
  titulo: string;
  mensagem: ReactNode;
  rotuloConfirmar?: string;
  perigoso?: boolean;
  carregando?: boolean;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  return (
    <Modal aberto={aberto} onFechar={onCancelar} titulo={titulo}>
      <div className="text-sm text-muted">{mensagem}</div>
      <div className="flex justify-end gap-2 mt-5">
        <Button variant="secondary" onClick={onCancelar}>
          Cancelar
        </Button>
        <Button
          variant={perigoso ? "danger" : "primary"}
          onClick={onConfirmar}
          loading={carregando}
        >
          {rotuloConfirmar}
        </Button>
      </div>
    </Modal>
  );
}
