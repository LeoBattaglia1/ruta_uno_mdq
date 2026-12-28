import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ChevronDown,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Wallet,
  Wrench,
  X,
} from "lucide-react";
import { apiRequest } from "../api/client";

const RUBROS_FORM = [
  { value: "GOMERIA", label: "Gomería" },
  { value: "TALLER", label: "Taller" },
  { value: "REPUESTOS", label: "Repuestos" },
  { value: "SEGUROS", label: "Seguros" },
  { value: "ESTACION_SERVICIO", label: "Estación de servicio" },
  { value: "OTRO", label: "Otro" },
];

const ESTILOS_TARJETA_PROVEEDOR = [
  "bg-gradient-to-br from-sky-50 to-white border-sky-200/90 hover:border-sky-400",
  "bg-gradient-to-br from-indigo-50/80 to-white border-indigo-200/90 hover:border-indigo-400",
  "bg-gradient-to-br from-emerald-50/75 to-white border-emerald-200/90 hover:border-emerald-400",
  "bg-gradient-to-br from-amber-50/80 to-white border-amber-200/90 hover:border-amber-400",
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

const EMPTY_PAGO = {
  fecha: "",
  metodo_pago: "TRANSFERENCIA",
  importe_total: "",
  numero_referencia: "",
  banco: "",
  fecha_vencimiento: "",
  tipo_item: "", // "SERVICE" | "COMPRA"
  service_id: "",
  compra_gasto_id: "",
  descripcion_item: "",
  saldo_pendiente_item: 0,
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

function calcularEstado(total, pagado) {
  const t = Number(total || 0);
  const p = Number(pagado || 0);
  if (p <= 0.01) return "PENDIENTE";
  if (p + 0.01 >= t) return "PAGADO";
  return "PARCIAL";
}

export default function ProveedoresPage() {
  const [proveedores, setProveedores] = useState([]);
  const [services, setServices] = useState([]);
  const [comprasGastos, setComprasGastos] = useState([]);
  const [ordenesPago, setOrdenesPago] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [avisoOk, setAvisoOk] = useState("");

  const [busqueda, setBusqueda] = useState("");
  const [proveedorSelId, setProveedorSelId] = useState(null);
  const [ordenesDesplegadas, setOrdenesDesplegadas] = useState(false);

  const [modalProvOpen, setModalProvOpen] = useState(false);
  const [provEditando, setProvEditando] = useState(null);
  const [formProv, setFormProv] = useState(EMPTY_PROV);
  const [guardandoProv, setGuardandoProv] = useState(false);

  const [modalPagoOpen, setModalPagoOpen] = useState(false);
  const [pagoData, setPagoData] = useState({ ...EMPTY_PAGO, fecha: hoyISO() });
  const [guardandoPago, setGuardandoPago] = useState(false);

  const cargarDatos = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [provs, srvs, compras, ordenes] = await Promise.all([
        apiRequest("/catalogos/proveedores").catch(() => []),
        apiRequest("/flota/services").catch(() => []),
        apiRequest("/finanzas/compras-gastos").catch(() => []),
        apiRequest("/finanzas/ordenes-pago").catch(() => []),
      ]);
      setProveedores(Array.isArray(provs) ? provs : []);
      setServices(Array.isArray(srvs) ? srvs : []);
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

  // Suma real de lo abonado por service_id y compra_gasto_id desde orden_pago_items
  const pagosPorItem = useMemo(() => {
    const porService = new Map();
    const porCompra = new Map();

    for (const op of ordenesPago) {
      const items = Array.isArray(op.items) ? op.items : [];
      for (const it of items) {
        const abonado = Number(it.importe_abonado || 0);
        if (it.service_id != null) {
          const k = Number(it.service_id);
          porService.set(k, (porService.get(k) || 0) + abonado);
        }
        if (it.compra_gasto_id != null) {
          const k = Number(it.compra_gasto_id);
          porCompra.set(k, (porCompra.get(k) || 0) + abonado);
        }
      }
    }

    return { porService, porCompra };
  }, [ordenesPago]);

  const calcularPendientePorProveedor = useCallback(
    (provId) => {
      const idNum = Number(provId);
      const pendServices = services
        .filter((s) => Number(s.proveedor_id) === idNum)
        .reduce((acc, s) => {
          const costo = Number(s.costo || 0);
          const pagado =
            pagosPorItem.porService.get(Number(s.id)) ??
            Number(s.monto_pagado || 0);
          return acc + Math.max(0, costo - pagado);
        }, 0);

      const pendCompras = comprasGastos
        .filter((cg) => Number(cg.proveedor_id) === idNum)
        .reduce((acc, cg) => {
          const total = Number(cg.importe_total || 0);
          const pagado = pagosPorItem.porCompra.get(Number(cg.id)) || 0;
          if (
            pagado <= 0.01 &&
            String(cg.estado_pago || "").toUpperCase() === "PAGADA"
          ) {
            return acc;
          }
          return acc + Math.max(0, total - pagado);
        }, 0);

      return Number((pendServices + pendCompras).toFixed(2));
    },
    [services, comprasGastos, pagosPorItem],
  );

  // Se excluyen proveedores vinculados a clientes para evitar duplicación con Clientes
  const proveedoresFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return proveedores
      .filter((p) => {
        if (Number(p.activo ?? 1) === 0) return false;
        if (p.cliente_id != null) return false;
        if (!q) return true;
        const rubro = String(p.rubro || "OTRO").toLowerCase();
        return (
          (p.nombre || "").toLowerCase().includes(q) ||
          (p.razon_social || "").toLowerCase().includes(q) ||
          (p.cuit || "").toLowerCase().includes(q) ||
          (p.direccion || "").toLowerCase().includes(q) ||
          rubro.includes(q)
        );
      })
      .sort((a, b) =>
        String(a.nombre || "").localeCompare(String(b.nombre || ""), "es", {
          sensitivity: "base",
        }),
      );
  }, [proveedores, busqueda]);
  const proveedorActivo = useMemo(
    () =>
      proveedores.find((p) => Number(p.id) === Number(proveedorSelId)) || null,
    [proveedores, proveedorSelId],
  );

  // Vista unificada: servicios, reparaciones, compras y gastos del proveedor
  const movimientosProveedor = useMemo(() => {
    if (!proveedorActivo) return [];

    const itemsService = services
      .filter((s) => Number(s.proveedor_id) === Number(proveedorActivo.id))
      .map((s) => {
        const total = Number(s.costo || 0);
        const pagado =
          pagosPorItem.porService.get(Number(s.id)) ??
          Number(s.monto_pagado || 0);
        const pendiente = Math.max(0, Number((total - pagado).toFixed(2)));
        const estado = calcularEstado(total, pagado);
        return {
          key: `srv-${s.id}`,
          origen: "SERVICE",
          id: s.id,
          fecha: s.fecha,
          titulo: s.detalle || s.tipo || "Servicio / reparación",
          subtitulo: [
            s.tipo || "SERVICE",
            s.camion_patente ? `Camión ${s.camion_patente}` : null,
          ]
            .filter(Boolean)
            .join(" · "),
          total,
          pagado,
          pendiente,
          estado,
          raw: s,
        };
      });

    const itemsCompra = comprasGastos
      .filter((cg) => Number(cg.proveedor_id) === Number(proveedorActivo.id))
      .map((cg) => {
        const total = Number(cg.importe_total || 0);
        const pagadoItem = pagosPorItem.porCompra.get(Number(cg.id)) || 0;
        const marcadaPagada =
          String(cg.estado_pago || "").toUpperCase() === "PAGADA";
        const pagado =
          pagadoItem > 0.01 ? pagadoItem : marcadaPagada ? total : 0;
        const pendiente = Math.max(0, Number((total - pagado).toFixed(2)));
        const estado =
          marcadaPagada && pagadoItem <= 0.01
            ? "PAGADO"
            : calcularEstado(total, pagado);
        return {
          key: `cg-${cg.id}`,
          origen: "COMPRA",
          id: cg.id,
          fecha: cg.fecha,
          titulo: cg.concepto || "Compra / gasto",
          subtitulo: [
            cg.tipo_comprobante || "COMPRA / GASTO",
            cg.numero_comprobante ? `Comp. ${cg.numero_comprobante}` : null,
          ]
            .filter(Boolean)
            .join(" · "),
          total,
          pagado,
          pendiente,
          estado,
          raw: cg,
        };
      });

    return [...itemsService, ...itemsCompra].sort((a, b) => {
      const fa = String(a.fecha || "");
      const fb = String(b.fecha || "");
      if (fa !== fb) return fb.localeCompare(fa);
      return Number(b.id) - Number(a.id);
    });
  }, [services, comprasGastos, proveedorActivo, pagosPorItem]);

  const ordenesProveedor = useMemo(() => {
    if (!proveedorActivo) return [];
    return ordenesPago.filter(
      (op) => Number(op.proveedor_id) === Number(proveedorActivo.id),
    );
  }, [ordenesPago, proveedorActivo]);

  const pendienteProveedor = useMemo(
    () =>
      Number(
        movimientosProveedor
          .reduce((acc, m) => acc + m.pendiente, 0)
          .toFixed(2),
      ),
    [movimientosProveedor],
  );

  const totalPagadoProveedor = useMemo(
    () =>
      ordenesProveedor.reduce(
        (acc, op) => acc + Number(op.importe_total || 0),
        0,
      ),
    [ordenesProveedor],
  );

  const abrirNuevoProv = () => {
    setProvEditando(null);
    setFormProv(EMPTY_PROV);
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

  const abrirPagoMovimiento = (mov) => {
    if (mov.origen === "SERVICE") {
      setPagoData({
        fecha: hoyISO(),
        metodo_pago: "TRANSFERENCIA",
        importe_total: String(mov.pendiente),
        numero_referencia: "",
        banco: "",
        fecha_vencimiento: "",
        tipo_item: "SERVICE",
        service_id: String(mov.id),
        compra_gasto_id: "",
        descripcion_item: mov.titulo,
        saldo_pendiente_item: mov.pendiente,
      });
    } else {
      setPagoData({
        fecha: hoyISO(),
        metodo_pago: "TRANSFERENCIA",
        importe_total: String(mov.pendiente),
        numero_referencia: "",
        banco: "",
        fecha_vencimiento: "",
        tipo_item: "COMPRA",
        service_id: "",
        compra_gasto_id: String(mov.id),
        descripcion_item: mov.titulo,
        saldo_pendiente_item: mov.pendiente,
      });
    }
    setModalPagoOpen(true);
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

    const importeNum = Number(pagoData.importe_total || 0);
    if (Number.isNaN(importeNum) || importeNum <= 0) {
      setError("El importe a pagar debe ser mayor a 0.");
      return;
    }
    if (
      pagoData.saldo_pendiente_item > 0 &&
      importeNum > pagoData.saldo_pendiente_item + 0.01
    ) {
      setError(
        `El importe no puede superar el saldo pendiente (${formatearMoneda(pagoData.saldo_pendiente_item)}).`,
      );
      return;
    }

    setGuardandoPago(true);
    setError("");
    try {
      const items =
        pagoData.tipo_item === "SERVICE" && pagoData.service_id
          ? [
              {
                service_id: Number(pagoData.service_id),
                importe_abonado: importeNum,
              },
            ]
          : pagoData.tipo_item === "COMPRA" && pagoData.compra_gasto_id
            ? [
                {
                  compra_gasto_id: Number(pagoData.compra_gasto_id),
                  importe_abonado: importeNum,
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
          importe_total: importeNum,
          observaciones: detalleCheque || null,
          items,
        }),
      });
      setModalPagoOpen(false);
      setAvisoOk(
        `Pago registrado y orden de pago emitida para ${proveedorActivo.nombre}.`,
      );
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
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-amber-800 via-orange-700 to-amber-600 text-white p-5 sm:p-6 shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
            {proveedorActivo && (
              <button
                type="button"
                onClick={() => {
                  setProveedorSelId(null);
                  setOrdenesDesplegadas(false);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-bold bg-white/15 hover:bg-white/25 text-white border border-white/25 transition cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                Proveedores
              </button>
            )}

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight truncate">
              {proveedorActivo ? proveedorActivo.nombre : "Proveedores"}
            </h1>

            {!proveedorActivo && (
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-4 h-4 text-amber-200 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Buscar proveedor, CUIT o rubro..."
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 rounded-2xl bg-white/95 text-slate-900 placeholder:text-slate-400 border border-white/40 text-sm shadow-2xs focus:outline-none focus:ring-2 focus:ring-amber-200"
                />
              </div>
            )}
          </div>

          {!proveedorActivo && (
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={abrirNuevoProv}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold bg-white hover:bg-amber-50 text-amber-950 shadow-sm transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Nuevo proveedor
              </button>
            </div>
          )}
        </div>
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
        loading ? (
          <p className="text-sm text-slate-500 py-6">Cargando proveedores...</p>
        ) : proveedoresFiltrados.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-3">
            <p className="text-sm text-slate-500">
              No hay proveedores para mostrar.
            </p>
            <button
              type="button"
              onClick={abrirNuevoProv}
              className="neuro-btn-add inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Agregar proveedor
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {proveedoresFiltrados.map((p, idx) => {
              const pend = calcularPendientePorProveedor(p.id);
              const estiloColor =
                ESTILOS_TARJETA_PROVEEDOR[
                  idx % ESTILOS_TARJETA_PROVEEDOR.length
                ];

              return (
                <div
                  key={p.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setProveedorSelId(p.id);
                    setOrdenesDesplegadas(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setProveedorSelId(p.id);
                      setOrdenesDesplegadas(false);
                    }
                  }}
                  className={`text-left p-5 rounded-3xl border shadow-xs hover:shadow-md transform hover:scale-[1.02] transition-all duration-200 flex flex-col justify-between gap-4 cursor-pointer ${estiloColor}`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/90 text-slate-700 border border-slate-200">
                        <Wrench className="w-3.5 h-3.5 text-amber-700" />
                        {String(p.rubro || "OTRO").replace("_", " ")}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h2 className="text-lg sm:text-xl font-extrabold text-slate-800 leading-snug">
                        {p.nombre}
                      </h2>
                      {p.razon_social && p.razon_social !== p.nombre && (
                        <p className="text-xs font-medium text-slate-600 truncate">
                          {p.razon_social}
                        </p>
                      )}
                      {p.cuit && (
                        <p className="text-xs text-slate-500 font-mono">
                          CUIT: {p.cuit}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-900/5 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-white/85 border border-slate-200/80 text-slate-700 truncate max-w-[180px]">
                      <MapPin className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      <span className="truncate">
                        {p.direccion || "Sin dirección"}
                      </span>
                    </span>

                    <span
                      className={`text-xs font-extrabold font-mono px-2.5 py-1 rounded-full bg-white/90 border ${
                        pend > 0
                          ? "text-rose-800 border-rose-200"
                          : "text-emerald-800 border-emerald-200"
                      }`}
                    >
                      {formatearMoneda(pend)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 space-y-5">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full">
                    Proveedor
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 border border-slate-200">
                    <Wrench className="w-3.5 h-3.5 text-amber-700" />
                    {String(proveedorActivo.rubro || "OTRO").replace("_", " ")}
                  </span>
                </div>

                <h2 className="text-lg font-bold text-slate-800 mt-1.5 truncate">
                  {proveedorActivo.nombre}
                </h2>
                {proveedorActivo.razon_social && (
                  <p className="text-xs text-slate-500 truncate">
                    Razón social: {proveedorActivo.razon_social}
                  </p>
                )}
                {proveedorActivo.cuit && (
                  <p className="text-xs font-mono text-slate-600 mt-0.5">
                    CUIT: {proveedorActivo.cuit}
                  </p>
                )}
              </div>

              <div className="space-y-1.5 pt-2 border-t border-slate-100 text-xs text-slate-600">
                <p className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span className="truncate">
                    {proveedorActivo.direccion || "Sin dirección"}
                  </span>
                </p>
                <p className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>{proveedorActivo.telefono || "Sin teléfono"}</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span className="truncate">
                    {proveedorActivo.mail || "Sin mail"}
                  </span>
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
                <div className="px-3 py-2.5 rounded-2xl bg-rose-50 border border-rose-200">
                  <p className="text-[10px] font-bold uppercase text-rose-700">
                    Pendiente
                  </p>
                  <p className="text-sm font-black font-mono text-rose-900 mt-0.5">
                    {formatearMoneda(pendienteProveedor)}
                  </p>
                </div>
                <div className="px-3 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200">
                  <p className="text-[10px] font-bold uppercase text-emerald-700">
                    Abonado
                  </p>
                  <p className="text-sm font-black font-mono text-emerald-900 mt-0.5">
                    {formatearMoneda(totalPagadoProveedor)}
                  </p>
                </div>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => abrirEditarProv(proveedorActivo)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 transition cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Editar proveedor
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-8 space-y-5">
            {/* Vista unificada: servicios, reparaciones, compras y gastos */}
            <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h2 className="text-sm font-extrabold text-slate-800 flex items-center gap-1.5">
                  <Wrench className="w-4 h-4 text-amber-700" />
                  Servicios, reparaciones y compras (
                  {movimientosProveedor.length})
                </h2>
                <span className="text-xs font-bold font-mono text-rose-800 bg-rose-50 border border-rose-200 px-2.5 py-0.5 rounded-full">
                  Pendiente: {formatearMoneda(pendienteProveedor)}
                </span>
              </div>

              {movimientosProveedor.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">
                  Sin servicios, reparaciones ni compras registradas para este
                  proveedor.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {movimientosProveedor.map((mov) => {
                    const pagadoTotal = mov.estado === "PAGADO";
                    const esParcial = mov.estado === "PARCIAL";
                    const etiquetaEstado = pagadoTotal
                      ? "PAGADO"
                      : esParcial
                        ? "ENTREGA / PARCIAL"
                        : "FALTA PAGAR";

                    return (
                      <div
                        key={mov.key}
                        className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900">
                            {mov.titulo}
                          </p>
                          <p className="text-xs text-slate-500">
                            {formatearFecha(mov.fecha)}
                            {mov.subtitulo ? ` · ${mov.subtitulo}` : ""}
                            {esParcial
                              ? ` · Total: ${formatearMoneda(mov.total)} · Entregado: ${formatearMoneda(mov.pagado)} · Resta: ${formatearMoneda(mov.pendiente)}`
                              : ""}
                          </p>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                              pagadoTotal
                                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                                : esParcial
                                  ? "bg-sky-50 text-sky-800 border-sky-200"
                                  : "bg-amber-50 text-amber-800 border-amber-200"
                            }`}
                          >
                            {etiquetaEstado}
                          </span>
                          <span className="font-extrabold font-mono text-slate-900">
                            {formatearMoneda(
                              pagadoTotal ? mov.total : mov.pendiente,
                            )}
                          </span>
                          {!pagadoTotal && mov.pendiente > 0 && (
                            <button
                              type="button"
                              onClick={() => abrirPagoMovimiento(mov)}
                              className="px-3 py-1 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer"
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

            {/* Desplegable de órdenes de pago emitidas */}
            <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
              <button
                type="button"
                onClick={() => setOrdenesDesplegadas((prev) => !prev)}
                className="w-full p-5 flex items-center justify-between gap-2 text-left hover:bg-slate-50/70 transition cursor-pointer"
              >
                <div className="flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-emerald-700" />
                  <h2 className="text-sm font-extrabold text-slate-800">
                    Órdenes de pago emitidas ({ordenesProveedor.length})
                  </h2>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-bold font-mono text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                    Abonado: {formatearMoneda(totalPagadoProveedor)}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-500 transition-transform ${
                      ordenesDesplegadas ? "rotate-180" : ""
                    }`}
                  />
                </div>
              </button>

              {ordenesDesplegadas && (
                <div className="px-5 pb-5 border-t border-slate-100">
                  {ordenesProveedor.length === 0 ? (
                    <p className="text-sm text-slate-500 pt-4">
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
                              {op.numero_orden || `OP #${op.id}`} ·{" "}
                              {op.metodo_pago}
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
              )}
            </div>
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
              <div>
                <h2 className="text-base font-bold text-slate-800">
                  Registrar pago — {proveedorActivo.nombre}
                </h2>
                {pagoData.descripcion_item && (
                  <p className="text-xs text-slate-500 mt-0.5">
                    {pagoData.descripcion_item}
                  </p>
                )}
              </div>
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
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-600">
                    Importe a abonar * (parcial o total)
                  </label>
                  {pagoData.saldo_pendiente_item > 0 && (
                    <span className="text-[11px] font-bold font-mono text-rose-700">
                      Resta: {formatearMoneda(pagoData.saldo_pendiente_item)}
                    </span>
                  )}
                </div>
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
                  {guardandoPago ? "Guardando..." : "Confirmar pago"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
