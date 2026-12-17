import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Pencil,
  Plus,
  Receipt,
  Search,
  Wallet,
  Wrench,
  X,
} from "lucide-react";
import { apiRequest } from "../api/client";

const RUBROS_PRESTACION_SERVICIOS = new Set([
  "GOMERIA",
  "TALLER",
  "REPUESTOS",
  "SEGUROS",
  "OTRO",
]);

const SOLAPAS_PROVEEDORES = [
  { value: "PRESTACION_SERVICIOS", label: "Prestación de servicios" },
  { value: "GOMERIA", label: "Gomería" },
  { value: "TALLER", label: "Taller" },
  { value: "REPUESTOS", label: "Repuestos" },
  { value: "SEGUROS", label: "Seguros" },
  { value: "ESTACION_SERVICIO", label: "Estación de servicio" },
  { value: "OTRO", label: "Otro" },
];

const RUBROS_FORM = [
  { value: "GOMERIA", label: "Gomería" },
  { value: "TALLER", label: "Taller" },
  { value: "REPUESTOS", label: "Repuestos" },
  { value: "SEGUROS", label: "Seguros" },
  { value: "ESTACION_SERVICIO", label: "Estación de servicio" },
  { value: "OTRO", label: "Otro" },
];

const EMPTY_PROV = {
  nombre: "",
  razon_social: "",
  cuit: "",
  rubro: "GOMERIA",
  telefono: "",
  mail: "",
  direccion: "",
};

function hoyISO() {
  const ahora = new Date();
  return `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, "0")}-${String(ahora.getDate()).padStart(2, "0")}`;
}

function formatearMoneda(valor) {
  return Number(valor || 0).toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 2,
  });
}

function formatearFecha(fecha) {
  if (!fecha) return "-";
  const d = new Date(`${String(fecha).slice(0, 10)}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? String(fecha)
    : d.toLocaleDateString("es-AR");
}

export default function ProveedoresPage() {
  const [proveedores, setProveedores] = useState([]);
  const [comprasGastos, setComprasGastos] = useState([]);
  const [ordenesPago, setOrdenesPago] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [avisoOk, setAvisoOk] = useState("");

  const [busqueda, setBusqueda] = useState("");
  const [solapaActiva, setSolapaActiva] = useState("PRESTACION_SERVICIOS");
  const [proveedorSelId, setProveedorSelId] = useState(null);

  const [modalProvOpen, setModalProvOpen] = useState(false);
  const [provEditando, setProvEditando] = useState(null);
  const [formProv, setFormProv] = useState(EMPTY_PROV);
  const [guardandoProv, setGuardandoProv] = useState(false);

  const [modalPagoOpen, setModalPagoOpen] = useState(false);
  const [pagoData, setPagoData] = useState({
    fecha: hoyISO(),
    metodo_pago: "TRANSFERENCIA",
    importe_total: "",
    numero_referencia: "",
    banco: "",
    fecha_vencimiento: "",
    compra_gasto_id: "",
  });
  const [guardandoPago, setGuardandoPago] = useState(false);

  const cargarDatos = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [provs, compras, ordenes] = await Promise.all([
        apiRequest("/catalogos/proveedores").catch(() => []),
        apiRequest("/finanzas/compras-gastos").catch(() => []),
        apiRequest("/finanzas/ordenes-pago").catch(() => []),
      ]);
      setProveedores(Array.isArray(provs) ? provs : []);
      setComprasGastos(Array.isArray(compras) ? compras : []);
      setOrdenesPago(Array.isArray(ordenes) ? ordenes : []);
    } catch (err) {
      setError(err.message || "No se pudieron cargar los proveedores");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  const proveedoresFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return proveedores.filter((p) => {
      if (Number(p.activo ?? 1) === 0) return false;
      const rubro = String(p.rubro || "OTRO").toUpperCase();

      if (solapaActiva === "PRESTACION_SERVICIOS") {
        if (!RUBROS_PRESTACION_SERVICIOS.has(rubro)) return false;
      } else if (rubro !== solapaActiva) {
        return false;
      }

      if (!q) return true;
      return (
        (p.nombre || "").toLowerCase().includes(q) ||
        (p.razon_social || "").toLowerCase().includes(q) ||
        (p.cuit || "").toLowerCase().includes(q) ||
        (p.direccion || "").toLowerCase().includes(q) ||
        rubro.toLowerCase().includes(q)
      );
    });
  }, [proveedores, busqueda, solapaActiva]);

  const gruposPorRubro = useMemo(() => {
    const mapa = new Map();
    for (const p of proveedoresFiltrados) {
      const r = String(p.rubro || "OTRO").toUpperCase();
      if (!mapa.has(r)) mapa.set(r, []);
      mapa.get(r).push(p);
    }
    return Array.from(mapa.entries());
  }, [proveedoresFiltrados]);

  const proveedorActivo = useMemo(
    () =>
      proveedores.find((p) => Number(p.id) === Number(proveedorSelId)) || null,
    [proveedores, proveedorSelId],
  );

  const gastosProveedor = useMemo(() => {
    if (!proveedorActivo) return [];
    return comprasGastos.filter(
      (cg) => Number(cg.proveedor_id) === Number(proveedorActivo.id),
    );
  }, [comprasGastos, proveedorActivo]);

  const ordenesProveedor = useMemo(() => {
    if (!proveedorActivo) return [];
    return ordenesPago.filter(
      (op) => Number(op.proveedor_id) === Number(proveedorActivo.id),
    );
  }, [ordenesPago, proveedorActivo]);

  const pendienteProveedor = useMemo(() => {
    return gastosProveedor
      .filter((cg) => String(cg.estado_pago || "").toUpperCase() !== "PAGADA")
      .reduce((acc, cg) => acc + Number(cg.importe_total || 0), 0);
  }, [gastosProveedor]);

  const totalPagadoProveedor = useMemo(() => {
    return ordenesProveedor.reduce(
      (acc, op) => acc + Number(op.importe_total || 0),
      0,
    );
  }, [ordenesProveedor]);

  const abrirNuevoProv = () => {
    setProvEditando(null);
    const rubroDefecto =
      solapaActiva === "PRESTACION_SERVICIOS" ? "GOMERIA" : solapaActiva;
    setFormProv({
      ...EMPTY_PROV,
      rubro: rubroDefecto,
    });
    setModalProvOpen(true);
  };

  const abrirEditarProv = (p) => {
    setProvEditando(p);
    setFormProv({
      nombre: p.nombre || "",
      razon_social: p.razon_social || "",
      cuit: p.cuit || "",
      rubro: p.rubro || "OTRO",
      telefono: p.telefono || "",
      mail: p.mail || "",
      direccion: p.direccion || "",
    });
    setModalProvOpen(true);
  };

  const handleGuardarProv = async (e) => {
    e.preventDefault();
    setGuardandoProv(true);
    setError("");
    try {
      const payload = {
        nombre: formProv.nombre.trim(),
        razon_social: formProv.razon_social.trim() || null,
        cuit: formProv.cuit.trim() || null,
        rubro: formProv.rubro,
        telefono: formProv.telefono.trim() || null,
        mail: formProv.mail.trim() || null,
        direccion: formProv.direccion.trim() || null,
      };

      if (provEditando?.id) {
        await apiRequest(`/catalogos/proveedores/${provEditando.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest("/catalogos/proveedores", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      setModalProvOpen(false);
      await cargarDatos();
    } catch (err) {
      setError(err.message || "No se pudo guardar el proveedor");
    } finally {
      setGuardandoProv(false);
    }
  };

  const handlePagarProveedor = async (e) => {
    e.preventDefault();
    if (!proveedorActivo) return;
    setGuardandoPago(true);
    setError("");
    try {
      const items =
        pagoData.compra_gasto_id && Number(pagoData.importe_total) > 0
          ? [
              {
                compra_gasto_id: Number(pagoData.compra_gasto_id),
                importe_abonado: Number(pagoData.importe_total),
              },
            ]
          : [];

      const detalleCheque = [
        pagoData.banco ? `Banco: ${pagoData.banco}` : null,
        pagoData.fecha_vencimiento
          ? `Vto: ${formatearFecha(pagoData.fecha_vencimiento)}`
          : null,
      ]
        .filter(Boolean)
        .join(" · ");

      await apiRequest("/finanzas/ordenes-pago/completa", {
        method: "POST",
        body: JSON.stringify({
          proveedor_id: Number(proveedorActivo.id),
          fecha: pagoData.fecha,
          metodo_pago: pagoData.metodo_pago,
          numero_referencia: pagoData.numero_referencia || null,
          importe_total: Number(pagoData.importe_total),
          observaciones: detalleCheque || null,
          items,
        }),
      });
      setModalPagoOpen(false);
      setAvisoOk(`Orden de pago registrada para ${proveedorActivo.nombre}.`);
      await cargarDatos();
    } catch (err) {
      setError(err.message || "No se pudo registrar el pago");
    } finally {
      setGuardandoPago(false);
    }
  };

  const esChequePago = ["CHEQUE", "ECHEQ"].includes(
    String(pagoData.metodo_pago || "").toUpperCase(),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {proveedorActivo && (
            <button
              type="button"
              onClick={() => setProveedorSelId(null)}
              className="neuro-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Proveedores
            </button>
          )}
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-800">
            {proveedorActivo ? proveedorActivo.nombre : "Proveedores"}
          </h1>
        </div>

        {!proveedorActivo ? (
          <button
            type="button"
            onClick={abrirNuevoProv}
            className="neuro-btn-add inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-semibold text-white cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Nuevo proveedor
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => abrirEditarProv(proveedorActivo)}
              className="neuro-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <Pencil className="w-4 h-4" />
              Editar
            </button>
            <button
              type="button"
              onClick={() => {
                setPagoData({
                  fecha: hoyISO(),
                  metodo_pago: "TRANSFERENCIA",
                  importe_total:
                    pendienteProveedor > 0 ? String(pendienteProveedor) : "",
                  numero_referencia: "",
                  banco: "",
                  fecha_vencimiento: "",
                  compra_gasto_id: "",
                });
                setModalPagoOpen(true);
              }}
              className="neuro-btn-add inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-xs font-semibold text-white cursor-pointer"
            >
              <Wallet className="w-4 h-4" />
              Nueva orden de pago
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {avisoOk && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-sm font-semibold text-emerald-800 flex items-center justify-between">
          <span>{avisoOk}</span>
          <button
            type="button"
            onClick={() => setAvisoOk("")}
            className="text-emerald-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {!proveedorActivo ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {SOLAPAS_PROVEEDORES.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setSolapaActiva(s.value)}
                  className={`px-3 py-1.5 rounded-2xl text-xs font-semibold border transition cursor-pointer ${
                    solapaActiva === s.value
                      ? "bg-sky-600 text-white border-sky-700"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Buscar proveedor o CUIT..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-2xl bg-white border border-slate-200 text-sm"
              />
            </div>
          </div>

          {loading ? (
            <p className="text-sm text-slate-500 py-6">
              Cargando proveedores...
            </p>
          ) : gruposPorRubro.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              No hay proveedores para esta solapa.
            </div>
          ) : (
            <div className="space-y-6">
              {gruposPorRubro.map(([rubro, lista]) => (
                <div key={rubro} className="space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    <Wrench className="w-3.5 h-3.5 text-sky-700" />
                    <span>
                      {rubro.replace("_", " ")} ({lista.length})
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {lista.map((p) => {
                      const pend = comprasGastos
                        .filter(
                          (cg) =>
                            Number(cg.proveedor_id) === Number(p.id) &&
                            String(cg.estado_pago || "").toUpperCase() !==
                              "PAGADA",
                        )
                        .reduce(
                          (acc, cg) => acc + Number(cg.importe_total || 0),
                          0,
                        );

                      return (
                        <div
                          key={p.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => setProveedorSelId(p.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setProveedorSelId(p.id);
                            }
                          }}
                          className="bg-white p-4 rounded-3xl border border-slate-200 hover:border-sky-400 shadow-xs hover:shadow-md transition cursor-pointer flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                {p.rubro || "OTRO"}
                              </span>
                              {p.cliente_id && (
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200">
                                  Cliente/Prov.
                                </span>
                              )}
                            </div>
                            <h3 className="text-base font-extrabold text-slate-900 pt-0.5">
                              {p.nombre}
                            </h3>
                            {p.cuit && (
                              <p className="text-xs font-mono text-slate-500">
                                CUIT: {p.cuit}
                              </p>
                            )}
                            {p.direccion && (
                              <p className="text-xs text-slate-600 truncate">
                                {p.direccion}
                              </p>
                            )}
                          </div>

                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                            <span className="text-slate-500">Pendiente:</span>
                            <span
                              className={`font-extrabold font-mono ${
                                pend > 0 ? "text-rose-700" : "text-emerald-700"
                              }`}
                            >
                              {formatearMoneda(pend)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="space-y-5">
          {/* Ficha y resumen del proveedor */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200">
                    {proveedorActivo.rubro || "OTRO"}
                  </span>
                  {proveedorActivo.razon_social && (
                    <span className="text-xs font-semibold text-slate-600">
                      Razón social: {proveedorActivo.razon_social}
                    </span>
                  )}
                  {proveedorActivo.cuit && (
                    <span className="text-xs font-mono text-slate-500">
                      CUIT: {proveedorActivo.cuit}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 pt-1">
                  <span>
                    <strong>Dirección:</strong>{" "}
                    {proveedorActivo.direccion || "Sin cargar"}
                  </span>
                  <span>
                    <strong>Teléfono:</strong>{" "}
                    {proveedorActivo.telefono || "Sin cargar"}
                  </span>
                  <span>
                    <strong>Mail:</strong>{" "}
                    {proveedorActivo.mail || "Sin cargar"}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="px-3.5 py-2 rounded-2xl bg-rose-50 border border-rose-200 text-right">
                  <p className="text-[10px] font-bold uppercase text-rose-700">
                    Pendiente de pago
                  </p>
                  <p className="text-base font-black font-mono text-rose-900">
                    {formatearMoneda(pendienteProveedor)}
                  </p>
                </div>
                <div className="px-3.5 py-2 rounded-2xl bg-emerald-50 border border-emerald-200 text-right">
                  <p className="text-[10px] font-bold uppercase text-emerald-700">
                    Total abonado
                  </p>
                  <p className="text-base font-black font-mono text-emerald-900">
                    {formatearMoneda(totalPagadoProveedor)}
                  </p>
                </div>
              </div>
            </div>

            {/* Trabajos / servicios / gastos con este proveedor */}
            <div className="space-y-2.5">
              <h2 className="text-sm font-extrabold text-slate-800 flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-sky-700" />
                Servicios, trabajos y comprobantes ({gastosProveedor.length})
              </h2>

              {gastosProveedor.length === 0 ? (
                <p className="text-sm text-slate-500 py-3">
                  Sin servicios ni comprobantes registrados para este proveedor.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {gastosProveedor.map((cg) => {
                    const pagada =
                      String(cg.estado_pago || "").toUpperCase() === "PAGADA";
                    return (
                      <div
                        key={cg.id}
                        className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm"
                      >
                        <div>
                          <p className="font-bold text-slate-900">
                            {cg.concepto}
                          </p>
                          <p className="text-xs text-slate-500">
                            {formatearFecha(cg.fecha)}
                            {cg.camion_patente
                              ? ` · Camión ${cg.camion_patente}`
                              : ""}
                            {cg.numero_comprobante
                              ? ` · Comp. ${cg.numero_comprobante}`
                              : ""}
                          </p>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                              pagada
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : "bg-amber-50 text-amber-800 border-amber-200"
                            }`}
                          >
                            {cg.estado_pago || "PENDIENTE"}
                          </span>
                          <span className="font-extrabold font-mono text-slate-900">
                            {formatearMoneda(cg.importe_total)}
                          </span>
                          {!pagada && (
                            <button
                              type="button"
                              onClick={() => {
                                setPagoData({
                                  fecha: hoyISO(),
                                  metodo_pago: "TRANSFERENCIA",
                                  importe_total: String(cg.importe_total || ""),
                                  numero_referencia: "",
                                  banco: "",
                                  fecha_vencimiento: "",
                                  compra_gasto_id: String(cg.id),
                                });
                                setModalPagoOpen(true);
                              }}
                              className="px-3 py-1 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white cursor-pointer"
                            >
                              Pagar
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Historial de órdenes de pago del proveedor */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-2.5">
            <h2 className="text-sm font-extrabold text-slate-800 flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-emerald-700" />
              Órdenes de pago emitidas ({ordenesProveedor.length})
            </h2>

            {ordenesProveedor.length === 0 ? (
              <p className="text-sm text-slate-500 py-3">
                Todavía no se emitieron órdenes de pago a este proveedor.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {ordenesProveedor.map((op) => (
                  <div
                    key={op.id}
                    className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm"
                  >
                    <div>
                      <p className="font-bold text-slate-800">
                        {op.numero_orden || `OP #${op.id}`} · {op.metodo_pago}
                        {op.numero_referencia
                          ? ` #${op.numero_referencia}`
                          : ""}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatearFecha(op.fecha)}
                        {op.observaciones ? ` · ${op.observaciones}` : ""}
                      </p>
                    </div>
                    <span className="font-extrabold font-mono text-emerald-800">
                      {formatearMoneda(op.importe_total)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {modalProvOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-800">
                {provEditando ? "Editar proveedor" : "Nuevo proveedor"}
              </h2>
              <button
                type="button"
                onClick={() => setModalProvOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={handleGuardarProv}
              className="p-5 space-y-3 text-sm"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nombre *
                  </label>
                  <input
                    type="text"
                    required
                    value={formProv.nombre}
                    onChange={(e) =>
                      setFormProv({ ...formProv, nombre: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Rubro *
                  </label>
                  <select
                    value={formProv.rubro}
                    onChange={(e) =>
                      setFormProv({ ...formProv, rubro: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 bg-white"
                  >
                    {RUBROS_FORM.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Razón social
                  </label>
                  <input
                    type="text"
                    value={formProv.razon_social}
                    onChange={(e) =>
                      setFormProv({ ...formProv, razon_social: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    CUIT
                  </label>
                  <input
                    type="text"
                    value={formProv.cuit}
                    onChange={(e) =>
                      setFormProv({ ...formProv, cuit: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Dirección
                </label>
                <input
                  type="text"
                  placeholder="Opcional"
                  value={formProv.direccion}
                  onChange={(e) =>
                    setFormProv({ ...formProv, direccion: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-2xl border border-slate-200"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Teléfono
                  </label>
                  <input
                    type="text"
                    placeholder="Opcional"
                    value={formProv.telefono}
                    onChange={(e) =>
                      setFormProv({ ...formProv, telefono: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Mail
                  </label>
                  <input
                    type="email"
                    placeholder="Opcional"
                    value={formProv.mail}
                    onChange={(e) =>
                      setFormProv({ ...formProv, mail: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalProvOpen(false)}
                  className="px-4 py-2 rounded-2xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoProv}
                  className="neuro-btn-add px-4 py-2 rounded-2xl font-semibold text-white cursor-pointer"
                >
                  {guardandoProv ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalPagoOpen && proveedorActivo && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-md rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-800">
                Orden de pago — {proveedorActivo.nombre}
              </h2>
              <button
                type="button"
                onClick={() => setModalPagoOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={handlePagarProveedor}
              className="p-5 space-y-3 text-sm"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Fecha *
                  </label>
                  <input
                    type="date"
                    required
                    value={pagoData.fecha}
                    onChange={(e) =>
                      setPagoData({ ...pagoData, fecha: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Medio de pago *
                  </label>
                  <select
                    value={pagoData.metodo_pago}
                    onChange={(e) =>
                      setPagoData({ ...pagoData, metodo_pago: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 bg-white"
                  >
                    <option value="TRANSFERENCIA">TRANSFERENCIA</option>
                    <option value="ECHEQ">ECHEQ</option>
                    <option value="CHEQUE">CHEQUE</option>
                    <option value="EFECTIVO">EFECTIVO</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Importe *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={pagoData.importe_total}
                  onChange={(e) =>
                    setPagoData({
                      ...pagoData,
                      importe_total: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-2xl border border-slate-200"
                />
              </div>

              {esChequePago ? (
                <div className="space-y-3 p-3 rounded-2xl bg-sky-50/50 border border-sky-200/80">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Número de{" "}
                        {pagoData.metodo_pago === "ECHEQ" ? "ECHEQ" : "cheque"}
                      </label>
                      <input
                        type="text"
                        value={pagoData.numero_referencia}
                        onChange={(e) =>
                          setPagoData({
                            ...pagoData,
                            numero_referencia: e.target.value,
                          })
                        }
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Banco
                      </label>
                      <input
                        type="text"
                        value={pagoData.banco}
                        onChange={(e) =>
                          setPagoData({ ...pagoData, banco: e.target.value })
                        }
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Fecha de vencimiento
                    </label>
                    <input
                      type="date"
                      value={pagoData.fecha_vencimiento}
                      onChange={(e) =>
                        setPagoData({
                          ...pagoData,
                          fecha_vencimiento: e.target.value,
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nro. referencia / comprobante
                  </label>
                  <input
                    type="text"
                    value={pagoData.numero_referencia}
                    onChange={(e) =>
                      setPagoData({
                        ...pagoData,
                        numero_referencia: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalPagoOpen(false)}
                  className="px-4 py-2 rounded-2xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoPago}
                  className="neuro-btn-add px-4 py-2 rounded-2xl font-semibold text-white cursor-pointer"
                >
                  {guardandoPago ? "Guardando..." : "Confirmar orden de pago"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
