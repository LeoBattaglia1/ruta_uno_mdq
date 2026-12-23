import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Calendar,
  ChevronDown,
  Fuel,
  Gauge,
  Infinity as InfinityIcon,
  PieChart,
  RefreshCw,
  Scale,
  TrendingUp,
  Truck,
  Users,
} from "lucide-react";
import { apiRequest } from "../api/client";

function mesActualISO() {
  return new Date().toISOString().slice(0, 7);
}

function fmtARS(n) {
  return Number(n || 0).toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  });
}

function fmtNum(n, dec = 1) {
  return Number(n || 0).toLocaleString("es-AR", {
    maximumFractionDigits: dec,
  });
}

function etiquetaCamion(c) {
  const nombre = (c.marca_modelo || c.nombre || "").trim();
  const patente = (c.patente || `Camión #${c.id}`).trim();
  return nombre ? `${nombre} (${patente})` : patente;
}

function DonutChart({ items, totalLabel, animKeyStr }) {
  const total = items.reduce((acc, i) => acc + Math.max(0, i.valor), 0);
  const r = 58;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative w-40 h-40 shrink-0">
        <svg
          key={animKeyStr}
          viewBox="0 0 180 180"
          className="w-full h-full -rotate-90 animate-[spin_0.9s_cubic-bezier(0.22,1,0.36,1)]"
        >
          <defs>
            <filter id="donutGlow" x="-25%" y="-25%" width="150%" height="150%">
              <feDropShadow
                dx="0"
                dy="3"
                stdDeviation="3.5"
                floodOpacity="0.16"
              />
            </filter>
          </defs>
          <circle
            cx="90"
            cy="90"
            r={r}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="22"
          />
          {total > 0 &&
            items.map((item, idx) => {
              const frac = Math.max(0, item.valor) / total;
              const len = frac * c;
              const dashOffset = -offset;
              offset += len;
              return (
                <circle
                  key={`${item.label}-${idx}`}
                  cx="90"
                  cy="90"
                  r={r}
                  fill="none"
                  stroke={item.color}
                  strokeWidth="22"
                  strokeDasharray={`${len} ${c}`}
                  strokeDashoffset={dashOffset}
                  filter="url(#donutGlow)"
                  className="transition-all duration-700 ease-out"
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Total
          </span>
          <span className="text-xs font-extrabold text-slate-900 px-2">
            {totalLabel}
          </span>
        </div>
      </div>

      <ul className="space-y-2 flex-1 w-full">
        {items.map((item) => {
          const pct = total > 0 ? Math.round((item.valor / total) * 100) : 0;
          return (
            <li
              key={item.label}
              className="flex items-center justify-between gap-3 text-xs sm:text-sm"
            >
              <span className="flex items-center gap-2 font-semibold text-slate-700">
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                {item.label}
              </span>
              <span className="font-mono font-bold text-slate-900">
                {fmtARS(item.valor)}{" "}
                <span className="text-slate-400 font-normal">({pct}%)</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function LineaDobleChart({ series, animKeyStr }) {
  if (!series.length) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-slate-400">
        Sin movimientos en el período
      </div>
    );
  }

  const maxVal = Math.max(...series.flatMap((s) => [s.ingresos, s.egresos]), 1);
  const w = 520;
  const h = 165;
  const padX = 28;
  const padY = 18;
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;

  const coords = (key) =>
    series.map((s, i) => {
      const x =
        series.length === 1 ? w / 2 : padX + (i / (series.length - 1)) * innerW;
      const y = padY + innerH - (Math.max(0, s[key]) / maxVal) * innerH;
      return `${x},${y}`;
    });

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-4 text-xs font-bold">
        <span className="inline-flex items-center gap-1.5 text-emerald-700">
          <span className="w-3 h-3 rounded-full bg-emerald-500" />
          Ingresos (viajes)
        </span>
        <span className="inline-flex items-center gap-1.5 text-rose-700">
          <span className="w-3 h-3 rounded-full bg-rose-500" />
          Egresos (combustible + taller + otros gastos)
        </span>
      </div>

      <svg
        key={animKeyStr}
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-44 overflow-visible"
      >
        {[0, 0.5, 1].map((t) => {
          const y = padY + innerH * (1 - t);
          return (
            <line
              key={t}
              x1={padX}
              y1={y}
              x2={w - padX}
              y2={y}
              stroke="#e2e8f0"
              strokeDasharray="4 4"
            />
          );
        })}

        <path
          d={`M ${coords("ingresos").join(" L ")}`}
          fill="none"
          stroke="#10b981"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength="100"
          strokeDasharray="100"
          className="animate-[dash_1s_ease-out_forwards]"
        />
        <path
          d={`M ${coords("egresos").join(" L ")}`}
          fill="none"
          stroke="#f43f5e"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength="100"
          strokeDasharray="100"
          className="animate-[dash_1.15s_ease-out_forwards]"
        />

        {series.map((s, i) => {
          const x =
            series.length === 1
              ? w / 2
              : padX + (i / (series.length - 1)) * innerW;
          const yIng =
            padY + innerH - (Math.max(0, s.ingresos) / maxVal) * innerH;
          const yEgr =
            padY + innerH - (Math.max(0, s.egresos) / maxVal) * innerH;
          return (
            <g key={s.periodo}>
              <circle cx={x} cy={yIng} r="4.5" fill="#10b981" />
              <circle cx={x} cy={yEgr} r="4.5" fill="#f43f5e" />
              <text
                x={x}
                y={h - 2}
                textAnchor="middle"
                className="fill-slate-500 text-[10px] font-bold"
              >
                {s.periodo}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function Acordeon({ titulo, badge, icon: Icon, open, onToggle, children }) {
  return (
    <section className="rounded-3xl bg-white border border-slate-200 shadow-xs overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition cursor-pointer"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-2xl bg-sky-50 text-sky-700 flex items-center justify-center">
            <Icon className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              {titulo}
            </h2>
            {badge && (
              <p className="text-[11px] font-semibold text-slate-400">
                {badge}
              </p>
            )}
          </div>
        </div>
        <ChevronDown
          className={`w-5 h-5 text-slate-500 transition-transform duration-300 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div className="p-5 pt-3 border-t border-slate-100 space-y-6">
          {children}
        </div>
      )}
    </section>
  );
}

export default function DatosPage() {
  const [periodo, setPeriodo] = useState(mesActualISO());
  const [modoTodo, setModoTodo] = useState(false);
  const [animTick, setAnimTick] = useState(0);
  const [loading, setLoading] = useState(false);

  // Acordeones cerrados por defecto
  const [openFlota, setOpenFlota] = useState(false);
  const [openChoferes, setOpenChoferes] = useState(false);

  const [raw, setRaw] = useState({
    camiones: [],
    choferes: [],
    clientes: [],
    viajes: [],
    consumos: [],
    services: [],
    ordenes: [],
    licencias: [],
    novedades: [],
  });

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const [
        camiones,
        choferes,
        clientes,
        viajes,
        consumos,
        services,
        ordenes,
        licencias,
        novedades,
      ] = await Promise.all([
        apiRequest("/flota/camiones").catch(() => []),
        apiRequest("/flota/choferes").catch(() => []),
        apiRequest("/catalogos/clientes").catch(() => []),
        apiRequest("/viajes").catch(() => []),
        apiRequest("/flota/consumos").catch(() => []),
        apiRequest("/flota/services").catch(() => []),
        apiRequest("/finanzas/ordenes-pago").catch(() => []),
        apiRequest("/flota/chofer-licencias").catch(() => []),
        apiRequest("/flota/choferes-novedades").catch(() => []),
      ]);
      setRaw({
        camiones: Array.isArray(camiones) ? camiones : [],
        choferes: Array.isArray(choferes) ? choferes : [],
        clientes: Array.isArray(clientes) ? clientes : [],
        viajes: Array.isArray(viajes) ? viajes : [],
        consumos: Array.isArray(consumos) ? consumos : [],
        services: Array.isArray(services) ? services : [],
        ordenes: Array.isArray(ordenes) ? ordenes : [],
        licencias: Array.isArray(licencias) ? licencias : [],
        novedades: Array.isArray(novedades) ? novedades : [],
      });
      setAnimTick((t) => t + 1);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const currentAnimKey = `${modoTodo ? "TODO" : periodo}-${animTick}`;

  const datos = useMemo(() => {
    const enPeriodo = (fecha) => {
      if (modoTodo) return true;
      return String(fecha || "").startsWith(periodo);
    };

    const viajesFil = raw.viajes.filter((v) =>
      enPeriodo(v.fecha_fin_viaje || v.fecha_inicio_viaje),
    );
    const combFil = raw.consumos.filter((c) => enPeriodo(c.fecha));
    const srvFil = raw.services.filter((s) => enPeriodo(s.fecha));
    const opFil = raw.ordenes.filter((o) => enPeriodo(o.fecha));
    const licFil = raw.licencias.filter((l) =>
      enPeriodo(l.fecha_inicio || l.fecha || l.desde),
    );
    const novFil = raw.novedades.filter((n) => enPeriodo(n.fecha));

    const ingresos = viajesFil.reduce(
      (a, v) => a + Number(v.importe_estimado ?? v.importe_total ?? 0),
      0,
    );
    const combTotal = combFil.reduce((a, c) => a + Number(c.importe || 0), 0);
    const combLitros = combFil.reduce((a, c) => a + Number(c.litros || 0), 0);
    const srvTotal = srvFil.reduce((a, s) => a + Number(s.costo || 0), 0);
    const otrosGastosTotal = opFil.reduce(
      (a, o) => a + Number(o.importe_total || 0),
      0,
    );

    const debito = ingresos - ingresos / 1.21;
    const baseCredito =
      combFil
        .filter((c) => c.computa_iva !== false && c.computa_iva !== 0)
        .reduce((a, c) => a + Number(c.importe || 0), 0) +
      srvFil
        .filter((s) => s.computa_iva !== false && s.computa_iva !== 0)
        .reduce((a, s) => a + Number(s.costo || 0), 0) +
      opFil
        .filter((o) => o.computa_iva !== false && o.computa_iva !== 0)
        .reduce((a, o) => a + Number(o.importe_total || 0), 0);
    const credito = baseCredito - baseCredito / 1.21;

    const gastosConIva = baseCredito;
    const gastosSinIva = Math.max(
      0,
      combTotal + srvTotal + otrosGastosTotal - baseCredito,
    );

    // Flota por camión
    const porCamion = new Map();
    for (const cm of raw.camiones) {
      porCamion.set(Number(cm.id), {
        id: Number(cm.id),
        etiqueta: etiquetaCamion(cm),
        ingresos: 0,
        combustible: 0,
        litros: 0,
        km: 0,
        services: 0,
        otrosGastos: 0,
      });
    }
    const ensureCamion = (id, patente = "") => {
      const k = Number(id || 0);
      if (!porCamion.has(k)) {
        porCamion.set(k, {
          id: k,
          etiqueta: patente || `Camión #${k}`,
          ingresos: 0,
          combustible: 0,
          litros: 0,
          km: 0,
          services: 0,
          otrosGastos: 0,
        });
      }
      return porCamion.get(k);
    };

    for (const v of viajesFil) {
      const c = ensureCamion(v.camion_id, v.camion_patente);
      c.ingresos += Number(v.importe_estimado ?? v.importe_total ?? 0);
      c.km += Number(v.kilometros ?? v.km_recorridos ?? v.km ?? 0);
    }
    for (const c of combFil) {
      const cam = ensureCamion(c.camion_id);
      cam.combustible += Number(c.importe || 0);
      cam.litros += Number(c.litros || 0);
    }
    for (const s of srvFil) {
      const cam = ensureCamion(s.camion_id);
      cam.services += Number(s.costo || 0);
    }
    for (const o of opFil) {
      if (o.camion_id != null) {
        const cam = ensureCamion(o.camion_id);
        cam.otrosGastos += Number(o.importe_total || 0);
      }
    }

    const flotaPorMargen = Array.from(porCamion.values())
      .map((c) => {
        const gastos = c.combustible + c.services + c.otrosGastos;
        const kmPorLitro = c.litros > 0 ? c.km / c.litros : 0;
        const litrosPor100Km = c.km > 0 ? (c.litros / c.km) * 100 : 0;
        return {
          ...c,
          gastos,
          margen: c.ingresos - gastos,
          kmPorLitro,
          litrosPor100Km,
        };
      })
      .sort((a, b) => b.margen - a.margen);

    // Ordenado de mejor a mayor rendimiento (más km por litro primero)
    const flotaPorRendimiento = [...flotaPorMargen].sort(
      (a, b) => b.kmPorLitro - a.kmPorLitro,
    );

    // Choferes
    const statsChofer = new Map();
    for (const ch of raw.choferes) {
      statsChofer.set(Number(ch.id), {
        id: Number(ch.id),
        nombre:
          `${ch.nombre || ""} ${ch.apellido || ""}`.trim() ||
          `Chofer #${ch.id}`,
        viajes: 0,
        kmTotal: 0,
        kmZonaFria: 0,
        kmNoFria: 0,
        adelantosCant: 0,
        adelantosMonto: 0,
        diasLicencia: 0,
        tipoLicencia: "Licencia",
      });
    }

    for (const v of viajesFil) {
      if (v.chofer_id == null) continue;
      const st = statsChofer.get(Number(v.chofer_id));
      if (!st) continue;
      st.viajes += 1;
      const km = Number(v.kilometros ?? v.km_recorridos ?? v.km ?? 0);
      const kmFria = Number(v.km_zona_fria ?? (v.zona_fria ? km : 0));
      st.kmTotal += km;
      st.kmZonaFria += kmFria;
      st.kmNoFria += Math.max(0, km - kmFria);
    }

    for (const n of novFil) {
      if (String(n.tipo || "").toUpperCase() !== "ADELANTO") continue;
      const st = statsChofer.get(Number(n.chofer_id));
      if (!st) continue;
      st.adelantosCant += 1;
      st.adelantosMonto += Number(n.monto || 0);
    }

    for (const l of licFil) {
      const st = statsChofer.get(Number(l.chofer_id));
      if (!st) continue;
      st.diasLicencia += Number(l.dias ?? l.cantidad_dias ?? 1);
      if (l.tipo) st.tipoLicencia = l.tipo;
    }

    const choferesStats = Array.from(statsChofer.values());
    const licenciasActivas = choferesStats
      .filter((x) => x.diasLicencia > 0)
      .sort((a, b) => b.diasLicencia - a.diasLicencia);

    // Evolución mensual
    const mesesMap = new Map();
    const addMes = (fecha, campo, val) => {
      const m = String(fecha || "").slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(m)) return;
      if (!modoTodo && m !== periodo) return;
      const obj = mesesMap.get(m) || { periodo: m, ingresos: 0, egresos: 0 };
      obj[campo] += Number(val || 0);
      mesesMap.set(m, obj);
    };
    for (const v of raw.viajes) {
      addMes(
        v.fecha_fin_viaje || v.fecha_inicio_viaje,
        "ingresos",
        v.importe_estimado ?? v.importe_total ?? 0,
      );
    }
    for (const c of raw.consumos) addMes(c.fecha, "egresos", c.importe || 0);
    for (const s of raw.services) addMes(s.fecha, "egresos", s.costo || 0);
    for (const o of raw.ordenes)
      addMes(o.fecha, "egresos", o.importe_total || 0);

    const serieMensual = Array.from(mesesMap.values()).sort((a, b) =>
      a.periodo.localeCompare(b.periodo),
    );

    // Top clientes
    const mapClientes = new Map();
    for (const cl of raw.clientes)
      mapClientes.set(Number(cl.id), cl.nombre || `Cliente #${cl.id}`);
    const acumClientes = new Map();
    for (const v of viajesFil) {
      const id = Number(v.cliente_id || 0);
      const nombre =
        v.cliente_nombre || mapClientes.get(id) || `Cliente #${id}`;
      const monto = Number(v.importe_estimado ?? v.importe_total ?? 0);
      acumClientes.set(nombre, (acumClientes.get(nombre) || 0) + monto);
    }
    const palette = ["#0ea5e9", "#6366f1", "#10b981", "#f59e0b", "#ec4899"];
    const topClientes = Array.from(acumClientes.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([label, valor], idx) => ({
        label,
        valor,
        color: palette[idx % palette.length],
      }));

    return {
      debito,
      credito,
      saldoIva: debito - credito,
      gastosConIva,
      gastosSinIva,
      combTotal,
      combLitros,
      srvTotal,
      otrosGastosTotal,
      flotaPorMargen,
      flotaPorRendimiento,
      choferesStats,
      licenciasActivas,
      serieMensual,
      topClientes,
    };
  }, [raw, periodo, modoTodo]);

  const maxIva = Math.max(datos.debito, datos.credito, 1);
  const maxFlotaEscala = Math.max(
    ...datos.flotaPorMargen.flatMap((c) => [c.ingresos, c.gastos]),
    1,
  );
  const maxLitros = Math.max(
    ...datos.flotaPorRendimiento.map((c) => c.litros),
    1,
  );
  const maxKmCamion = Math.max(
    ...datos.flotaPorRendimiento.map((c) => c.km),
    1,
  );
  const maxKmChofer = Math.max(...datos.choferesStats.map((c) => c.kmTotal), 1);

  return (
    <div className="space-y-6">
      <style>{`@keyframes dash { to { stroke-dashoffset: 0; } }`}</style>

      {/* Header */}
      <section className="rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-900 to-sky-800 text-white p-5 sm:p-6 shadow-lg flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-white/15">
            <BarChart3 className="w-3.5 h-3.5 text-amber-300" />
            Datos reales · Estimación orientativa
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold mt-2">
            Datos y Estadísticas
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-semibold transition ${
              modoTodo ? "bg-white/10 opacity-60" : "bg-white/20"
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            <input
              type="month"
              value={periodo}
              disabled={modoTodo}
              onChange={(e) => {
                setModoTodo(false);
                setPeriodo(e.target.value);
                setAnimTick((t) => t + 1);
              }}
              className="bg-transparent text-white font-bold focus:outline-none"
            />
          </label>

          <button
            type="button"
            onClick={() => {
              setModoTodo((v) => !v);
              setAnimTick((t) => t + 1);
            }}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-xs font-extrabold transition cursor-pointer ${
              modoTodo
                ? "bg-amber-400 text-slate-950 shadow-md"
                : "bg-white/15 hover:bg-white/25 text-white"
            }`}
          >
            <InfinityIcon className="w-4 h-4" />
            Todo
          </button>

          <button
            type="button"
            onClick={cargar}
            className="p-2.5 rounded-2xl bg-white/15 hover:bg-white/25 cursor-pointer"
            title="Actualizar"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </section>

      {/* IVA */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-2">
              <Scale className="w-4 h-4 text-indigo-600" />
              IVA Débito vs. Crédito
            </h2>
            <span
              className={`px-3 py-1 rounded-full text-xs font-extrabold ${
                datos.saldoIva >= 0
                  ? "bg-rose-100 text-rose-800"
                  : "bg-emerald-100 text-emerald-800"
              }`}
            >
              {datos.saldoIva >= 0 ? "IVA a pagar: " : "IVA a favor: "}
              {fmtARS(Math.abs(datos.saldoIva))}
            </span>
          </div>

          <div key={currentAnimKey} className="space-y-4">
            {[
              {
                label: "Débito fiscal (cobrado en viajes)",
                valor: datos.debito,
                grad: "from-sky-500 to-indigo-600",
              },
              {
                label: "Crédito fiscal (gastos computables)",
                valor: datos.credito,
                grad: "from-amber-400 to-orange-500",
              },
            ].map((b) => (
              <div key={b.label} className="space-y-1.5">
                <div className="flex justify-between text-xs font-bold text-slate-700">
                  <span>{b.label}</span>
                  <span className="font-mono">{fmtARS(b.valor)}</span>
                </div>
                <div className="h-7 rounded-2xl bg-slate-100 overflow-hidden p-1">
                  <div
                    className={`h-full rounded-xl bg-gradient-to-r ${b.grad} transition-all duration-700 ease-out`}
                    style={{
                      width: `${
                        b.valor > 0
                          ? Math.max(5, Math.round((b.valor / maxIva) * 100))
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-2">
            <PieChart className="w-4 h-4 text-violet-600" />
            Gastos con IVA vs. Sin IVA
          </h2>
          <DonutChart
            animKeyStr={currentAnimKey}
            totalLabel={fmtARS(datos.gastosConIva + datos.gastosSinIva)}
            items={[
              {
                label: "Computa IVA",
                valor: datos.gastosConIva,
                color: "#10b981",
              },
              {
                label: "Sin IVA / No computable",
                valor: datos.gastosSinIva,
                color: "#94a3b8",
              },
            ]}
          />
        </div>
      </div>

      {/* Distribución de gastos vs Top clientes */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-800">
            Distribución de gastos
          </h2>
          <DonutChart
            animKeyStr={currentAnimKey}
            totalLabel={fmtARS(
              datos.combTotal + datos.srvTotal + datos.otrosGastosTotal,
            )}
            items={[
              {
                label: "Combustible",
                valor: datos.combTotal,
                color: "#0ea5e9",
              },
              {
                label: "Service / Taller",
                valor: datos.srvTotal,
                color: "#f59e0b",
              },
              {
                label: "Otros gastos",
                valor: datos.otrosGastosTotal,
                color: "#6366f1",
              },
            ]}
          />
        </div>

        <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-800">
            Top clientes (facturación)
          </h2>
          {datos.topClientes.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">
              Sin viajes facturados en el período.
            </p>
          ) : (
            <DonutChart
              animKeyStr={currentAnimKey}
              totalLabel={fmtARS(
                datos.topClientes.reduce((a, c) => a + c.valor, 0),
              )}
              items={datos.topClientes}
            />
          )}
        </div>
      </div>

      {/* Evolución Ingresos vs Egresos */}
      <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-xs space-y-4">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-emerald-600" />
          Evolución: Ingresos vs. Egresos
        </h2>
        <LineaDobleChart
          series={datos.serieMensual}
          animKeyStr={currentAnimKey}
        />
      </div>

      {/* Desplegable 1: Estadística de flota */}
      <Acordeon
        titulo="Estadística de flota"
        badge="Ordenado por margen · Barras verticales de ingresos/gastos y rendimiento"
        icon={Truck}
        open={openFlota}
        onToggle={() => setOpenFlota((v) => !v)}
      >
        {/* 1. Barras verticales Ingresos vs Gastos (mayor a menor margen) */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Ingresos vs. Gastos por camión (mayor a menor margen)
            </h3>
            <div className="flex items-center gap-3 text-[11px] font-bold">
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                Ingresos
              </span>
              <span className="inline-flex items-center gap-1 text-rose-700">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" />
                Gastos
              </span>
            </div>
          </div>

          <div
            key={`margen-${currentAnimKey}`}
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 items-end bg-slate-50 rounded-2xl p-4 border border-slate-200/80 min-h-[240px]"
          >
            {datos.flotaPorMargen.map((c) => {
              const hIng = Math.max(
                4,
                Math.round((c.ingresos / maxFlotaEscala) * 140),
              );
              const hGas = Math.max(
                4,
                Math.round((c.gastos / maxFlotaEscala) * 140),
              );
              return (
                <div key={c.id} className="flex flex-col items-center gap-2">
                  <span
                    className={`text-[11px] font-mono font-extrabold px-2 py-0.5 rounded-full ${
                      c.margen >= 0
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-rose-100 text-rose-800"
                    }`}
                  >
                    {fmtARS(c.margen)}
                  </span>
                  <div className="h-36 flex items-end gap-2">
                    <div
                      className="w-6 rounded-t-xl bg-gradient-to-t from-emerald-600 to-teal-400 transition-all duration-700 ease-out"
                      style={{ height: `${c.ingresos > 0 ? hIng : 2}px` }}
                      title={`Ingresos: ${fmtARS(c.ingresos)}`}
                    />
                    <div
                      className="w-6 rounded-t-xl bg-gradient-to-t from-rose-600 to-amber-400 transition-all duration-700 ease-out"
                      style={{ height: `${c.gastos > 0 ? hGas : 2}px` }}
                      title={`Gastos: ${fmtARS(c.gastos)}`}
                    />
                  </div>
                  <p className="text-[11px] font-bold text-slate-800 text-center leading-tight">
                    {c.etiqueta}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* 2. Combustible vs Km (barras paralelas) + 3. Columna de Rendimiento */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          <div className="xl:col-span-2 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                <Fuel className="w-4 h-4 text-sky-600" />
                Litros cargados vs. Kilómetros realizados
              </h3>
              <div className="flex items-center gap-3 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1 text-sky-700">
                  <span className="w-2.5 h-2.5 rounded-sm bg-sky-500" />
                  Litros
                </span>
                <span className="inline-flex items-center gap-1 text-indigo-700">
                  <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500" />
                  Km
                </span>
              </div>
            </div>

            <div
              key={`comb-${currentAnimKey}`}
              className="grid grid-cols-2 sm:grid-cols-3 gap-4 items-end bg-slate-50 rounded-2xl p-4 border border-slate-200/80 min-h-[230px]"
            >
              {datos.flotaPorRendimiento.map((c) => {
                const hLit = Math.max(
                  4,
                  Math.round((c.litros / maxLitros) * 130),
                );
                const hKm = Math.max(4, Math.round((c.km / maxKmCamion) * 130));
                return (
                  <div
                    key={`lk-${c.id}`}
                    className="flex flex-col items-center gap-2"
                  >
                    <div className="text-[10px] font-mono font-bold text-slate-600 text-center">
                      {fmtNum(c.litros, 0)} L · {fmtNum(c.km, 0)} km
                    </div>
                    <div className="h-32 flex items-end gap-2">
                      <div
                        className="w-6 rounded-t-xl bg-gradient-to-t from-sky-600 to-cyan-400 transition-all duration-700 ease-out"
                        style={{ height: `${c.litros > 0 ? hLit : 2}px` }}
                      />
                      <div
                        className="w-6 rounded-t-xl bg-gradient-to-t from-indigo-600 to-violet-400 transition-all duration-700 ease-out"
                        style={{ height: `${c.km > 0 ? hKm : 2}px` }}
                      />
                    </div>
                    <p className="text-[11px] font-bold text-slate-800 text-center leading-tight">
                      {c.etiqueta}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-2">
              <Gauge className="w-4 h-4 text-emerald-600" />
              Rendimiento (mejor a mayor)
            </h3>
            <div className="space-y-2.5 bg-slate-50 rounded-2xl p-4 border border-slate-200/80">
              {datos.flotaPorRendimiento.map((c, idx) => (
                <div
                  key={`rend-${c.id}`}
                  className="p-2.5 rounded-xl bg-white border border-slate-200/70 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-slate-900 truncate">
                      #{idx + 1} {c.etiqueta}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {fmtNum(c.litrosPor100Km, 1)} L / 100 km
                    </p>
                  </div>
                  <span className="text-xs font-mono font-extrabold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full shrink-0">
                    {fmtNum(c.kmPorLitro, 2)} km/L
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Acordeon>

      {/* Desplegable 2: Estadística de choferes */}
      <Acordeon
        titulo="Estadística de choferes"
        badge="Barras verticales de kilómetros (zona fría / no fría), adelantos y licencias"
        icon={Users}
        open={openChoferes}
        onToggle={() => setOpenChoferes((v) => !v)}
      >
        {/* Barras verticales compactas por chofer */}
        <div
          key={`ch-${currentAnimKey}`}
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 items-end bg-slate-50 rounded-2xl p-4 border border-slate-200/80 min-h-[240px]"
        >
          {datos.choferesStats.map((ch) => {
            const hTotal = Math.max(
              4,
              Math.round((ch.kmTotal / maxKmChofer) * 135),
            );
            const pctFria =
              ch.kmTotal > 0
                ? Math.round((ch.kmZonaFria / ch.kmTotal) * 100)
                : 0;
            return (
              <div key={ch.id} className="flex flex-col items-center gap-2">
                <span className="text-[11px] font-mono font-extrabold text-slate-900">
                  {fmtNum(ch.kmTotal, 0)} km
                </span>
                <div className="h-36 w-12 rounded-t-xl bg-slate-200/80 overflow-hidden flex flex-col justify-end">
                  <div
                    className="w-full bg-gradient-to-t from-sky-600 to-indigo-500 transition-all duration-700 ease-out flex flex-col justify-end"
                    style={{ height: `${ch.kmTotal > 0 ? hTotal : 2}px` }}
                  >
                    <div
                      className="w-full bg-cyan-300"
                      style={{ height: `${pctFria}%` }}
                      title={`Zona fría: ${fmtNum(ch.kmZonaFria, 0)} km`}
                    />
                  </div>
                </div>
                <p className="text-xs font-extrabold text-slate-800 text-center">
                  {ch.nombre}
                </p>
                <div className="text-[10px] text-slate-500 text-center leading-snug">
                  <div>
                    {ch.viajes} {ch.viajes === 1 ? "viaje" : "viajes"} · Fría:{" "}
                    {fmtNum(ch.kmZonaFria, 0)} km · No fría:{" "}
                    {fmtNum(ch.kmNoFria, 0)} km
                  </div>
                  <div>
                    Adelantos: {ch.adelantosCant} ({fmtARS(ch.adelantosMonto)})
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Licencias solo si días > 0 */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
            Días de licencia (solo choferes con días &gt; 0)
          </h3>
          {datos.licenciasActivas.length === 0 ? (
            <p className="text-xs text-slate-400 py-3 text-center">
              No hay choferes con días de licencia en el período.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {datos.licenciasActivas.map((l) => (
                <div
                  key={`lic-${l.id}`}
                  className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 flex items-center justify-between"
                >
                  <div>
                    <p className="text-xs font-extrabold text-slate-900">
                      {l.nombre}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {l.tipoLicencia}
                    </p>
                  </div>
                  <span className="text-xs font-mono font-extrabold text-emerald-800">
                    {l.diasLicencia} {l.diasLicencia === 1 ? "día" : "días"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </Acordeon>
    </div>
  );
}
