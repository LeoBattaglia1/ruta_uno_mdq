import { useEffect, useState } from "react";
import { Clock, LogOut, Truck, PanelLeft } from "lucide-react";

export default function Header({ usuario, onLogout, onToggleSidebar }) {
  const [ahora, setAhora] = useState(new Date());
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setAhora(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const horaFormateada = ahora.toLocaleTimeString("es-AR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  const fechaFormateada = ahora.toLocaleDateString("es-AR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });

  return (
    <header className="h-16 bg-gradient-to-r from-sky-50 via-white to-sky-100/80 border-b border-sky-200/80 px-4 lg:px-6 flex items-center justify-between sticky top-0 z-30 shadow-xs">
      {/* Izquierda: botón sidebar + logo */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          title="Expandir o contraer menú"
          className="p-2 rounded-xl text-sky-700 hover:bg-sky-100/80 active:scale-95 transition cursor-pointer"
        >
          <PanelLeft className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2.5">
          {!logoError ? (
            <img
              src="/logo-ruta-uno.png"
              alt="Logística Ruta Uno MDQ"
              onError={() => setLogoError(true)}
              className="h-9 w-auto object-contain"
            />
          ) : (
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 to-blue-700 text-white flex items-center justify-center shadow-sm">
              <Truck className="w-5 h-5" />
            </div>
          )}
          <div className="hidden sm:block leading-tight">
            <p className="text-xs font-bold tracking-wide text-sky-900 uppercase">
              Ruta Uno MDQ
            </p>
          </div>
        </div>
      </div>

      {/* Derecha: Hora + Usuario conectado + Cerrar sesión */}
      <div className="flex items-center gap-2.5">
        <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/90 border border-sky-100 text-slate-600 shadow-2xs">
          <Clock className="w-4 h-4 text-sky-600" />
          <span className="text-xs capitalize text-slate-500">
            {fechaFormateada}
          </span>
          <span className="text-sm font-semibold tabular-nums text-slate-800">
            {horaFormateada}
          </span>
        </div>

        <div className="flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-white border border-sky-200/90 shadow-2xs">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-500 to-blue-600 text-white font-bold text-xs flex items-center justify-center shadow-xs">
            {usuario?.nombre?.charAt(0)?.toUpperCase() || "U"}
          </div>
          <div className="text-left leading-tight hidden sm:block">
            <p className="text-xs font-semibold text-slate-800">
              {usuario?.nombre || "Usuario"}
            </p>
            <p className="text-[10px] text-emerald-600 font-medium flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" />
              Conectado{usuario?.usuario ? ` · ${usuario.usuario}` : ""}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          title="Cerrar sesión"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-600 hover:text-rose-600 text-xs font-semibold transition cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span className="hidden lg:inline">Salir</span>
        </button>
      </div>
    </header>
  );
}
