import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Clock, UserCog, Truck, PanelLeft } from "lucide-react";
import { MENU_ITEMS } from "../utils/menuConfig";

export default function Header({ usuario, onOpenUserModal, onToggleSidebar }) {
  const { pathname } = useLocation();
  const [ahora, setAhora] = useState(new Date());
  const [logoError, setLogoError] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setAhora(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const paginaActual =
    MENU_ITEMS.find((item) => item.to === pathname) || MENU_ITEMS[0];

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
      {/* Izquierda: botón sidebar + logo + título de página */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onToggleSidebar}
          title="Expandir o contraer menú"
          className="p-2 rounded-xl text-sky-700 hover:bg-sky-100/80 active:scale-95 transition cursor-pointer"
        >
          <PanelLeft className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2.5 pr-3 border-r border-sky-200">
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
            <p className="text-[11px] text-sky-600 font-medium">
              Logística de Combustibles
            </p>
          </div>
        </div>

        <div className="pl-1 truncate">
          <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold hidden md:block">
            Sección activa
          </p>
          <h1 className="text-base sm:text-lg font-bold text-slate-800 truncate">
            {paginaActual.label}
          </h1>
        </div>
      </div>

      {/* Derecha: Hora + Botón de usuario */}
      <div className="flex items-center gap-3">
        <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/90 border border-sky-100 text-slate-600 shadow-2xs">
          <Clock className="w-4 h-4 text-sky-600" />
          <span className="text-xs capitalize text-slate-500">
            {fechaFormateada}
          </span>
          <span className="text-sm font-semibold tabular-nums text-slate-800">
            {horaFormateada}
          </span>
        </div>

        <button
          onClick={onOpenUserModal}
          title="Editar datos del usuario"
          className="group flex items-center gap-2.5 pl-2.5 pr-3.5 py-1.5 rounded-xl bg-white hover:bg-sky-50 border border-sky-200/90 shadow-2xs hover:shadow transition-all duration-200 cursor-pointer"
        >
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-sky-500 to-blue-600 text-white font-bold text-xs flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform">
            {usuario.nombre?.charAt(0)?.toUpperCase() || "U"}
          </div>
          <div className="text-left leading-tight hidden sm:block">
            <p className="text-xs font-semibold text-slate-800 group-hover:text-sky-700 transition-colors">
              {usuario.nombre}
            </p>
            <p className="text-[10px] text-slate-400">{usuario.rol}</p>
          </div>
          <UserCog className="w-4 h-4 text-slate-400 group-hover:text-sky-600 transition-colors" />
        </button>
      </div>
    </header>
  );
}
