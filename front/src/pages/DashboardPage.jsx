import { Link } from "react-router-dom";
import {
  Fuel,
  AlertTriangle,
  Wallet,
  PlusCircle,
  ArrowRight,
  BarChart3,
  ShieldCheck,
  Truck,
  Clock,
  Sparkles,
} from "lucide-react";

const VIAJES_HOY = [
  {
    id: 1,
    unidad: "Camión #01",
    chofer: "Sin asignar",
    tramo: "Salida → Carga → Descarga",
    estado: "PROGRAMADO",
  },
  {
    id: 2,
    unidad: "Camión #02",
    chofer: "Sin asignar",
    tramo: "En ruta",
    estado: "EN_PROCESO",
  },
];

export default function DashboardPage() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 auto-rows-min">
      {/* Bento 1: Hero principal animado (3 cols en xl para reemplazar Viajes Activos) */}
      <div className="group relative overflow-hidden md:col-span-2 xl:col-span-3 rounded-3xl bg-gradient-to-br from-sky-600 via-blue-600 to-indigo-700 text-white p-6 sm:p-7 shadow-[0_14px_30px_rgba(2,132,199,0.28)] flex flex-col justify-between gap-6 transition-all duration-300 hover:shadow-[0_18px_36px_rgba(2,132,199,0.36)]">
        {/* Destellos animados de fondo */}
        <div className="pointer-events-none absolute -right-12 -top-12 w-56 h-56 rounded-full bg-white/15 blur-2xl transition-transform duration-700 group-hover:scale-125" />
        <div className="pointer-events-none absolute right-24 -bottom-16 w-44 h-44 rounded-full bg-cyan-300/20 blur-2xl animate-pulse" />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider bg-white/20 backdrop-blur-xs px-3 py-1 rounded-full">
              <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
              Ruta Uno MDQ
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold mt-3 tracking-tight">
              Control de flota y logística
            </h2>
          </div>

          <div className="hidden sm:flex items-center justify-center w-16 h-16 rounded-3xl bg-white/15 border border-white/25 backdrop-blur-xs shadow-inner group-hover:scale-105 group-hover:-rotate-3 transition-all duration-300">
            <Truck className="w-8 h-8 text-white" />
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-3">
          <Link
            to="/viajes?nuevo=1"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white text-sky-800 hover:bg-sky-50 font-bold text-sm shadow-lg shadow-sky-950/20 hover:-translate-y-0.5 active:scale-95 transition-all duration-200"
          >
            <PlusCircle className="w-4 h-4 text-sky-600" />
            Planificar viaje
          </Link>

          <Link
            to="/flota"
            className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 text-white font-semibold text-sm backdrop-blur-xs hover:-translate-y-0.5 transition-all duration-200"
          >
            <Fuel className="w-4 h-4" />
            Flota y consumos
          </Link>
        </div>
      </div>

      {/* Bento 2: Vencimientos y Alertas (tarjeta vertical alta con estilo vibrante) */}
      <div className="xl:row-span-2 rounded-3xl bg-gradient-to-b from-amber-50 via-white to-orange-50/70 border border-amber-200/80 shadow-xs p-5 flex flex-col justify-between gap-4 transition-all duration-300 hover:-translate-y-1 hover:shadow-md">
        <div>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shadow-sm">
                <AlertTriangle className="w-5 h-5 animate-pulse" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-800">
                  Vencimientos
                </h3>
                <span className="text-[11px] font-semibold text-amber-700">
                  Alertas activas
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="p-3 rounded-2xl bg-white/90 border border-amber-200/70 shadow-2xs flex items-center justify-between gap-2 hover:border-amber-400 transition">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0" />
                <span className="text-xs font-bold text-slate-800">
                  VTV y Seguros Flota
                </span>
              </div>
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
            </div>

            <div className="p-3 rounded-2xl bg-white/90 border border-amber-200/70 shadow-2xs flex items-center justify-between gap-2 hover:border-amber-400 transition">
              <div className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="text-xs font-bold text-slate-800">
                  Licencias Choferes
                </span>
              </div>
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
            </div>

            <div className="p-3 rounded-2xl bg-white/90 border border-amber-200/70 shadow-2xs flex items-center justify-between gap-2 hover:border-amber-400 transition">
              <div className="flex items-center gap-2.5">
                <Wallet className="w-4 h-4 text-indigo-600 shrink-0" />
                <span className="text-xs font-bold text-slate-800">
                  eCheqs y Quincenas
                </span>
              </div>
              <span className="w-2 h-2 rounded-full bg-sky-500" />
            </div>
          </div>
        </div>

        <Link
          to="/choferes"
          className="w-full py-2.5 px-4 rounded-2xl text-xs font-bold text-white bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 shadow-xs text-center transition-all duration-200 hover:shadow-md"
        >
          Ver choferes
        </Link>
      </div>

      {/* Bento 3: Métrica Combustible (con gradiente vibrante) */}
      <Link
        to="/datos"
        className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-cyan-500 via-sky-600 to-blue-700 text-white p-5 flex flex-col justify-between shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-sky-500/25"
      >
        <div className="flex items-center justify-between">
          <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
            <Fuel className="w-5 h-5 text-white" />
          </div>
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/20 text-white">
            Mes
          </span>
        </div>

        <div className="mt-6">
          <p className="text-xs font-bold uppercase tracking-wider text-sky-100">
            Litros Transportados
          </p>
          <div className="flex items-end justify-between mt-1">
            <p className="text-3xl font-extrabold tracking-tight">0 L</p>
            <ArrowRight className="w-5 h-5 text-white/90 group-hover:translate-x-1.5 transition-transform" />
          </div>
        </div>
      </Link>

      {/* Bento 4: Métrica Finanzas (con gradiente esmeralda/teal) */}
      <Link
        to="/finanzas"
        className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-500 via-teal-600 to-cyan-700 text-white p-5 flex flex-col justify-between shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-teal-500/25"
      >
        <div className="flex items-center justify-between">
          <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
            <Wallet className="w-5 h-5 text-white" />
          </div>
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/20 text-white">
            Caja
          </span>
        </div>

        <div className="mt-6">
          <p className="text-xs font-bold uppercase tracking-wider text-emerald-100">
            Facturación y Cobros
          </p>
          <div className="flex items-end justify-between mt-1">
            <p className="text-2xl font-extrabold tracking-tight">$ 0,00</p>
            <ArrowRight className="w-5 h-5 text-white/90 group-hover:translate-x-1.5 transition-transform" />
          </div>
        </div>
      </Link>

      {/* Bento 5: Acceso rápido a Datos (con gradiente índigo/violeta) */}
      <Link
        to="/datos"
        className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-500 via-indigo-600 to-violet-700 text-white p-5 flex flex-col justify-between shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-indigo-500/25"
      >
        <div className="flex items-center justify-between">
          <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
            <BarChart3 className="w-5 h-5 text-white" />
          </div>
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/20 text-white">
            Informes
          </span>
        </div>

        <div className="mt-6">
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-100">
            Datos y Contaduría
          </p>
          <div className="flex items-end justify-between mt-1">
            <p className="text-xl font-extrabold tracking-tight">
              Estadísticas
            </p>
            <ArrowRight className="w-5 h-5 text-white/90 group-hover:translate-x-1.5 transition-transform" />
          </div>
        </div>
      </Link>

      {/* Bento 6: Tabla de Viajes Programados y en Proceso (ancho completo en xl) */}
      <div className="neuro-surface md:col-span-2 xl:col-span-4 rounded-3xl p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500" />
            </span>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-800">
              Viajes Programados y en Proceso
            </h3>
          </div>

          <Link
            to="/viajes"
            className="group text-xs font-bold text-sky-700 hover:text-sky-900 inline-flex items-center gap-1 bg-white/80 px-3 py-1.5 rounded-xl border border-sky-200/80 transition"
          >
            Ver todos{" "}
            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-sky-200/70 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pr-3">Unidad</th>
                <th className="py-2.5 px-3">Chofer</th>
                <th className="py-2.5 px-3">Recorrido</th>
                <th className="py-2.5 pl-3 text-right">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sky-100 text-sm">
              {VIAJES_HOY.map((viaje) => {
                const enProceso = viaje.estado === "EN_PROCESO";
                return (
                  <tr
                    key={viaje.id}
                    className="hover:bg-white/70 transition-colors"
                  >
                    <td className="py-3 pr-3 font-bold text-slate-800">
                      {viaje.unidad}
                    </td>
                    <td className="py-3 px-3 text-slate-600">{viaje.chofer}</td>
                    <td className="py-3 px-3 text-slate-600">{viaje.tramo}</td>
                    <td className="py-3 pl-3 text-right">
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full ${
                          enProceso
                            ? "bg-amber-100 text-amber-800 border border-amber-300"
                            : "bg-sky-100 text-sky-800 border border-sky-300"
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            enProceso
                              ? "bg-amber-500 animate-pulse"
                              : "bg-sky-600"
                          }`}
                        />
                        {viaje.estado.replace("_", " ")}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
