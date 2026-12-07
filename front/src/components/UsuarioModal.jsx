import { useState } from "react";
import { X, Save, User } from "lucide-react";

export default function UsuarioModal({ open, onClose, usuario, onSave }) {
  const [form, setForm] = useState({
    nombre: usuario?.nombre || "",
    mail: usuario?.mail || "",
    rol: usuario?.rol || "",
  });

  if (!open) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(form);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-gradient-to-b from-sky-50 to-white border border-sky-200 shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-sky-100 flex items-center justify-between bg-white/70">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800">
                Datos del Usuario
              </h2>
              <p className="text-xs text-slate-500">
                Perfil activo en la sesión
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Nombre y Apellido
            </label>
            <input
              type="text"
              required
              value={form.nombre}
              onChange={(e) => setForm({ ...form, nombre: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl bg-white border border-sky-200 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Correo electrónico
            </label>
            <input
              type="email"
              value={form.mail}
              onChange={(e) => setForm({ ...form, mail: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl bg-white border border-sky-200 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Rol / Cargo
            </label>
            <input
              type="text"
              value={form.rol}
              onChange={(e) => setForm({ ...form, rol: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl bg-white border border-sky-200 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
            />
          </div>

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-600 hover:to-blue-700 shadow-sm cursor-pointer"
            >
              <Save className="w-4 h-4" />
              Guardar cambios
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
