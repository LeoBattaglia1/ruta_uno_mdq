import { useState } from "react";
import { X, Trash2, AlertTriangle } from "lucide-react";
import { apiRequest } from "../api/client";

export default function ConfirmarEliminarModal({
  open,
  onClose,
  ubicacion,
  onDeleted,
}) {
  const [eliminando, setEliminando] = useState(false);
  const [error, setError] = useState("");

  if (!open || !ubicacion) return null;

  const handleConfirmar = async () => {
    setError("");
    setEliminando(true);

    try {
      await apiRequest(`/catalogos/ubicaciones/${ubicacion.id}`, {
        method: "DELETE",
      });
      onDeleted?.(ubicacion.id);
      onClose();
    } catch (err) {
      setError(err.message || "No se pudo eliminar la ubicación.");
    } finally {
      setEliminando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="neuro-surface w-full max-w-md rounded-3xl border border-rose-200/80 overflow-hidden">
        <div className="px-5 py-4 border-b border-rose-100 flex items-center justify-between bg-white/80">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h2 className="text-base font-bold text-slate-800">
              Eliminar ubicación
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm text-slate-600">
            ¿Estás seguro de que querés eliminar por completo{" "}
            <strong className="text-slate-800">{ubicacion.nombre}</strong>?
          </p>

          {error && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <div className="pt-1 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-2xl text-sm font-medium text-slate-600 hover:bg-white/70 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirmar}
              disabled={eliminando}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold text-white bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-600 hover:to-red-700 shadow-sm disabled:opacity-60 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              {eliminando ? "Eliminando..." : "Sí, eliminar"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
