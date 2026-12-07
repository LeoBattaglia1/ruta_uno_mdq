import { Link } from "react-router-dom";
import {
  Route,
  Fuel,
  AlertTriangle,
  Wallet,
  PlusCircle,
  ArrowRight,
  BarChart3,
  ShieldCheck,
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
      {/* Bento 1: Hero ancho (2 cols) */}
      <div className="md:col-span-2 rounded-3xl bg-gradient-to-br from-sky-600 via-sky-500 to-blue-700 text-white p-6 shadow-[8px_8px_20px_rgba(2,132,199,0.22)] flex flex-col justify-between gap-5">
        <div>
          <span className="inline-block text-[11px] font-bold uppercase tracking-wider bg-white/20 px-3 py-1 rounded-full">
            Logística Ruta Uno MDQ · Mar del Plata
          </span>
          <h2 className="text-2xl font-bold mt-3 leading-snug">
            Operación diaria y control de flota
          </h2>
          <p className="text-sm text-sky-100 mt-1.5 max-w-xl">
            Organizá viajes multi-parada, mantenimientos, consumos de gasoil,
            cuentas corrientes y resúmenes para contaduría desde un solo lugar.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            to="/viajes"
            className="neuro-btn inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sky-800 hover:text-white font-semibold text-sm transition"
          >
            <PlusCircle className="w-4 h-4" />
            Planificar viaje
          </Link>
          <Link
            to="/flota"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-sky-900/35 hover:bg-sky-900/50 border border-white/25 text-white font-semibold text-sm transition"
          >
            <Fuel className="w-4 h-4" />
            Flota y consumos
          </Link>
        </div>
      </div>

      {/* Bento 2: Métrica Viajes */}
      <Link
        to="/viajes"
        className="neuro-surface group rounded-3xl p-5 flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5"
      >
        <div className="flex items-center justify-between">
          <div className="neuro-btn w-11 h-11 rounded-2xl flex items-center justify-center text-sky-600">
            <Route className="w-5 h-5" />
          </div>
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-sky-100 text-sky-700">
            Hoy
          </span>
        </div>
        <div className="mt-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Viajes Activos
          </p>
          <p className="text-3xl font-extrabold text-slate-800 mt-1">0</p>
          <p className="text-xs text-slate-500 mt-1 flex items-center justify-between">
            <span>Programados y en proceso</span>
            <ArrowRight className="w-4 h-4 text-sky-600 group-hover:translate-x-1 transition-transform" />
          </p>
        </div>
      </Link>

      {/* Bento 3: Tarjeta vertical alta (1 col x 2 filas en desktop) */}
      <div className="neuro-surface xl:row-span-2 rounded-3xl p-5 flex flex-col justify-between gap-4">
        <div>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <div className="neuro-btn w-10 h-10 rounded-2xl flex items-center justify-center text-amber-600">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-800">
                  Vencimientos y Alertas
                </h3>
                <p className="text-[11px] text-slate-500">Control preventivo</p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="p-3.5 rounded-2xl bg-white/80 border border-sky-100 shadow-2xs">
              <div className="flex items-center gap-2 text-xs font-bold text-sky-900">
                <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0" />
                <span>Documentación de Flota</span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                VTV, seguros y habilitaciones de cada camión registrado.
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-white/80 border border-sky-100 shadow-2xs">
              <p className="text-xs font-bold text-sky-900">
                Licencias de Choferes
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Seguimiento de vencimientos y novedades del mes.
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-white/80 border border-sky-100 shadow-2xs">
              <p className="text-xs font-bold text-sky-900">
                eCheqs y Cruces Quincenales
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Vencimientos de valores y compensaciones de gasoil.
              </p>
            </div>
          </div>
        </div>

        <Link
          to="/choferes"
          className="neuro-btn w-full py-2.5 px-4 rounded-2xl text-xs font-bold text-sky-700 hover:text-white hover:bg-gradient-to-r hover:from-sky-500 hover:to-blue-600 text-center transition"
        >
          Ver choferes y vencimientos
        </Link>
      </div>

      {/* Bento 4: Métrica Combustible */}
      <Link
        to="/datos"
        className="neuro-surface group rounded-3xl p-5 flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5"
      >
        <div className="flex items-center justify-between">
          <div className="neuro-btn w-11 h-11 rounded-2xl flex items-center justify-center text-blue-600">
            <Fuel className="w-5 h-5" />
          </div>
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-blue-100 text-blue-700">
            Mes
          </span>
        </div>
        <div className="mt-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Litros Transportados
          </p>
          <p className="text-3xl font-extrabold text-slate-800 mt-1">0 L</p>
          <p className="text-xs text-slate-500 mt-1 flex items-center justify-between">
            <span>Consolidado de cargas</span>
            <ArrowRight className="w-4 h-4 text-blue-600 group-hover:translate-x-1 transition-transform" />
          </p>
        </div>
      </Link>

      {/* Bento 5: Métrica Finanzas */}
      <Link
        to="/finanzas"
        className="neuro-surface group rounded-3xl p-5 flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5"
      >
        <div className="flex items-center justify-between">
          <div className="neuro-btn w-11 h-11 rounded-2xl flex items-center justify-center text-teal-600">
            <Wallet className="w-5 h-5" />
          </div>
          <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-teal-100 text-teal-700">
            Caja
          </span>
        </div>
        <div className="mt-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Facturación y Cobros
          </p>
          <p className="text-2xl font-extrabold text-slate-800 mt-1">$ 0,00</p>
          <p className="text-xs text-slate-500 mt-1 flex items-center justify-between">
            <span>Prefacturas y pagos</span>
            <ArrowRight className="w-4 h-4 text-teal-600 group-hover:translate-x-1 transition-transform" />
          </p>
        </div>
      </Link>

      {/* Bento 6: Tabla de viajes ancha (2 cols) */}
      <div className="neuro-surface md:col-span-2 rounded-3xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-bold text-slate-800">
              Viajes Programados y en Proceso
            </h3>
            <p className="text-xs text-slate-500">
              Unidades en movimiento o próximas a salir
            </p>
          </div>
          <Link
            to="/viajes"
            className="text-xs font-bold text-sky-700 hover:text-sky-900 flex items-center gap-1"
          >
            Ir a Viajes <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-sky-200/70 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2 pr-3">Unidad</th>
                <th className="py-2 px-3">Chofer</th>
                <th className="py-2 px-3">Recorrido</th>
                <th className="py-2 pl-3">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sky-100 text-sm">
              {VIAJES_HOY.map((viaje) => (
                <tr key={viaje.id} className="hover:bg-white/60 transition">
                  <td className="py-3 pr-3 font-bold text-slate-800">
                    {viaje.unidad}
                  </td>
                  <td className="py-3 px-3 text-slate-600">{viaje.chofer}</td>
                  <td className="py-3 px-3 text-slate-600">{viaje.tramo}</td>
                  <td className="py-3 pl-3">
                    <span
                      className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                        viaje.estado === "EN_PROCESO"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-sky-100 text-sky-800"
                      }`}
                    >
                      {viaje.estado}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bento 7: Acceso a Datos e Informes (1 col) */}
      <Link
        to="/datos"
        className="neuro-surface group rounded-3xl p-5 flex flex-col justify-between transition-all duration-200 hover:-translate-y-0.5"
      >
        <div className="neuro-btn w-11 h-11 rounded-2xl flex items-center justify-center text-indigo-600">
          <BarChart3 className="w-5 h-5" />
        </div>
        <div className="mt-4">
          <h3 className="text-sm font-bold text-slate-800">
            Datos y Contaduría
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Estadísticas, IVA ventas vs. compras y resúmenes mensuales.
          </p>
          <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-indigo-600 group-hover:translate-x-1 transition-transform">
            Abrir informes <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </Link>
    </div>
  );
}
