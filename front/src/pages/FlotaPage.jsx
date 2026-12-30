import { useEffect, useMemo, useRef, useState } from "react";
import BuscadorProveedor from "../components/BuscadorProveedor";
import {
  Truck,
  Plus,
  ArrowLeft,
  Calendar,
  Fuel,
  Wrench,
  Save,
  X,
  Pencil,
  Trash2,
  ChevronDown,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Gauge,
  History,
  UserCheck,
  MessageSquarePlus,
  Lock,
  AlertTriangle,
  Container,
  Search,
} from "lucide-react";
import { apiRequest } from "../api/client";
import Encabezado from "../components/Encabezado";

function hoyISO() {
  return new Date().toISOString().slice(0, 10);
}

const EMPTY_CAMION = {
  patente: "",
  marca_modelo: "",
  anio: "",
  vencimiento_vtv: "",
};

const EMPTY_CISTERNA = {
  id: null,
  camion_id: "",
  patente: "",
  marca_modelo: "",
  anio: "",
  capacidad_litros: "43000",
  vencimiento_vtv: "",
  estado: "ACTIVA",
};

const EMPTY_IVA_CONFIG = {
  modo: "IVA_21",
  customHabilitado: false,
  ivaPorcentaje: "10.5",
};

const EMPTY_RENOVAR = {
  tipo: "VTV_CAMION",
  nueva_fecha: "",
  fecha_pago: hoyISO(),
  importe: "",
  metodo_pago: "TRANSFERENCIA",
  numero_referencia: "",
  observaciones: "",
  ivaModo: "IVA_21",
  ivaCustomHabilitado: false,
  ivaPorcentaje: "10.5",
};

function calcularDesgloseIva(
  importeTotal,
  modo = "IVA_21",
  customHabilitado = false,
  ivaPorcentaje = "10.5",
) {
  const total = Number(importeTotal);
  if (
    importeTotal === "" ||
    importeTotal == null ||
    Number.isNaN(total) ||
    total <= 0
  ) {
    return {
      computa_iva: modo === "SIN_IVA" ? 0 : 1,
      alicuota:
        modo === "SIN_IVA"
          ? 0
          : modo === "IVA_CUSTOM"
            ? Number(ivaPorcentaje) || 0
            : 21,
      importe_neto: 0,
      iva_monto: 0,
      importe_total: 0,
    };
  }

  if (modo === "SIN_IVA") {
    return {
      computa_iva: 0,
      alicuota: 0,
      importe_neto: Number(total.toFixed(2)),
      iva_monto: 0,
      importe_total: Number(total.toFixed(2)),
    };
  }

  let alicuota = 21;
  if (modo === "IVA_CUSTOM") {
    const pct = Number(ivaPorcentaje);
    alicuota =
      customHabilitado && Number.isFinite(pct) && pct >= 0
        ? Math.min(100, pct)
        : 0;
  }

  const ivaMonto =
    alicuota > 0
      ? Number((total - total / (1 + alicuota / 100)).toFixed(2))
      : 0;
  const importeNeto = Number((total - ivaMonto).toFixed(2));

  return {
    computa_iva: 1,
    alicuota,
    importe_neto: importeNeto,
    iva_monto: ivaMonto,
    importe_total: Number(total.toFixed(2)),
  };
}

function hidratarIvaDesdeRegistro(registro) {
  const computa =
    registro?.computa_iva !== undefined && registro?.computa_iva !== null
      ? Number(registro.computa_iva)
      : 1;
  const total = Number(registro?.importe_total ?? registro?.costo ?? 0);
  const iva = Number(registro?.iva_monto ?? 0);

  if (computa === 0) {
    return { modo: "SIN_IVA", customHabilitado: false, ivaPorcentaje: "10.5" };
  }

  if (total > 0 && iva > 0) {
    const neto = total - iva;
    if (neto > 0) {
      const pctCalculado = Number(((iva / neto) * 100).toFixed(2));
      if (Math.abs(pctCalculado - 21) > 0.5) {
        return {
          modo: "IVA_CUSTOM",
          customHabilitado: true,
          ivaPorcentaje: String(pctCalculado),
        };
      }
    }
  }

  return { ...EMPTY_IVA_CONFIG };
}

function SelectorTresRadiosIva({
  namePrefix,
  importeTotal,
  modo,
  customHabilitado,
  ivaPorcentaje,
  onChange,
  label = "IVA",
}) {
  const desglose = useMemo(
    () =>
      calcularDesgloseIva(importeTotal, modo, customHabilitado, ivaPorcentaje),
    [importeTotal, modo, customHabilitado, ivaPorcentaje],
  );

  const fmt = (n) =>
    Number(n || 0).toLocaleString("es-AR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/90 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
          {label}
        </span>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 font-mono">
          <span>
            Neto:{" "}
            <strong className="text-slate-900">
              ${fmt(desglose.importe_neto)}
            </strong>
          </span>
          <span>
            IVA ({desglose.alicuota}%):{" "}
            <strong className="text-slate-900">
              ${fmt(desglose.iva_monto)}
            </strong>
          </span>
          <span>
            Total:{" "}
            <strong className="text-slate-900">
              ${fmt(desglose.importe_total)}
            </strong>
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-800">
        <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
          <input
            type="radio"
            name={`${namePrefix}_iva`}
            checked={modo === "IVA_21"}
            onChange={() =>
              onChange({
                modo: "IVA_21",
                customHabilitado: false,
                ivaPorcentaje,
              })
            }
          />
          <span>Incluye IVA 21%</span>
        </label>

        <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
          <input
            type="radio"
            name={`${namePrefix}_iva`}
            checked={modo === "IVA_CUSTOM"}
            onChange={() =>
              onChange({
                modo: "IVA_CUSTOM",
                customHabilitado: true,
                ivaPorcentaje: ivaPorcentaje || "10.5",
              })
            }
          />
          <span>Incluye otro IVA</span>
        </label>

        <label className="inline-flex items-center gap-1.5 cursor-pointer font-medium">
          <input
            type="radio"
            name={`${namePrefix}_iva`}
            checked={modo === "SIN_IVA"}
            onChange={() =>
              onChange({
                modo: "SIN_IVA",
                customHabilitado: false,
                ivaPorcentaje,
              })
            }
          />
          <span>Sin IVA</span>
        </label>
      </div>

      {modo === "IVA_CUSTOM" && (
        <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-slate-200/80">
          <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(customHabilitado)}
              onChange={(e) =>
                onChange({
                  modo: "IVA_CUSTOM",
                  customHabilitado: e.target.checked,
                  ivaPorcentaje,
                })
              }
            />
            <span>Ingresar alícuota (%)</span>
          </label>

          <div className="inline-flex items-center gap-1.5">
            <input
              type="number"
              step="0.1"
              min="0"
              max="100"
              disabled={!customHabilitado}
              value={ivaPorcentaje}
              onChange={(e) =>
                onChange({
                  modo: "IVA_CUSTOM",
                  customHabilitado,
                  ivaPorcentaje: e.target.value,
                })
              }
              placeholder="10.5"
              className="w-24 px-2.5 py-1.5 rounded-xl bg-white border border-slate-300 font-mono text-[16px] sm:text-xs disabled:bg-slate-100 disabled:text-slate-400"
            />
            <span className="text-xs font-semibold text-slate-600">%</span>
          </div>
        </div>
      )}
    </div>
  );
}

function crearFormCombustibleInicial(camionId = "", choferId = "") {
  return {
    camion_id: camionId ? String(camionId) : "",
    chofer_id: choferId ? String(choferId) : "",
    cliente_id: "",
    estacion_modo: "CATALOGO",
    estacion_cliente_id: "",
    ubicacion_id: "",
    proveedor_id: "",
    fecha: hoyISO(),
    numero_remito: "",
    litros: "",
    importe: "",
    kilometros: "",
    observaciones: "",
  };
}

function crearFormMantenimientoInicial(tipo = "SERVICE", objetivo = "CAMION") {
  return {
    fecha: hoyISO(),
    tipo,
    objetivo,
    proveedor_modo: "CATALOGO",
    proveedor_id: "",
    proveedor_nombre_libre: "",
    kilometros: "",
    proximo_service_km: "",
    costo: "",
    detalle: "",
    observaciones: "",
    ivaModo: "IVA_21",
    ivaCustomHabilitado: false,
    ivaPorcentaje: "10.5",
  };
}

const ESTILOS_FIGURITA = [
  "from-sky-600 via-blue-600 to-indigo-700 border-sky-300",
  "from-cyan-600 via-teal-600 to-emerald-700 border-teal-300",
  "from-indigo-600 via-blue-700 to-slate-800 border-indigo-300",
  "from-sky-700 via-cyan-600 to-blue-800 border-cyan-300",
];

function mesActualISO() {
  return new Date().toISOString().slice(0, 7);
}

function parseFechaLocal(fecha) {
  if (!fecha) return null;
  const str = String(fecha).trim();
  const matchISO = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (matchISO) {
    return new Date(
      Number(matchISO[1]),
      Number(matchISO[2]) - 1,
      Number(matchISO[3]),
    );
  }
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatearFecha(fecha) {
  if (!fecha) return "Sin cargar";
  const d = parseFechaLocal(fecha);
  if (!d) return String(fecha).slice(0, 10);
  return d.toLocaleDateString("es-AR");
}

function formatearMoneda(valor) {
  const num = Number(valor);
  if (valor == null || valor === "" || Number.isNaN(num)) return "-";
  return num.toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 2,
  });
}

function resolverObjetivoRegistro(srv) {
  const up = String(srv?.objetivo || "").toUpperCase();
  if (up === "CISTERNA" || up === "CAMION") return up;
  if (/cisterna/i.test(String(srv?.observaciones || ""))) return "CISTERNA";
  return "CAMION";
}

function evaluarVencimientosCamion(camion, cisterna) {
  const tieneCisterna = Boolean(cisterna?.id || camion?.cisterna_patente);
  const docs = [
    {
      nombre: "VTV camión",
      valor: camion?.vencimiento_vtv,
      habilitado: true,
    },
    {
      nombre: "VTV cisterna",
      valor: tieneCisterna
        ? (cisterna?.vencimiento_vtv ?? camion?.cisterna_vencimiento_vtv)
        : null,
      habilitado: tieneCisterna,
    },
  ];

  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);

  let hayVencido = false;
  let hayProximo = false;

  const items = docs.map((d) => {
    if (!d.habilitado) {
      return {
        ...d,
        estadoTexto: "Sin cisterna",
        dias: null,
        estado: "disabled",
      };
    }
    if (!d.valor) {
      return { ...d, estadoTexto: "Sin fecha", dias: null, estado: "none" };
    }
    const fechaObj = parseFechaLocal(d.valor);
    if (!fechaObj) {
      return {
        ...d,
        estadoTexto: String(d.valor).slice(0, 10),
        dias: null,
        estado: "none",
      };
    }
    fechaObj.setHours(0, 0, 0, 0);
    const dias = Math.ceil((fechaObj - hoy) / (1000 * 60 * 60 * 24));

    if (dias < 0) {
      hayVencido = true;
      return {
        ...d,
        estadoTexto: `${formatearFecha(d.valor)} (Venc.)`,
        dias,
        estado: "vencido",
      };
    }
    if (dias <= 30) {
      hayProximo = true;
      return {
        ...d,
        estadoTexto: `${formatearFecha(d.valor)} (${dias}d)`,
        dias,
        estado: "proximo",
      };
    }
    return {
      ...d,
      estadoTexto: formatearFecha(d.valor),
      dias,
      estado: "ok",
    };
  });

  if (hayVencido) {
    return {
      label: "Vencido",
      items,
      boxClass:
        "bg-rose-50 border-rose-400 text-rose-950 ring-2 ring-rose-200 hover:bg-emerald-50 hover:border-emerald-500 hover:ring-emerald-200",
      badgeClass: "bg-rose-600 text-white",
      alerta: true,
    };
  }
  if (hayProximo) {
    return {
      label: "Por vencer",
      items,
      boxClass:
        "bg-amber-50 border-amber-400 text-amber-950 ring-2 ring-amber-200 hover:bg-emerald-50 hover:border-emerald-500 hover:ring-emerald-200",
      badgeClass: "bg-amber-500 text-white",
      alerta: false,
    };
  }
  return {
    label: "Al día",
    items,
    boxClass:
      "bg-emerald-50/90 border-emerald-300 text-emerald-950 hover:bg-emerald-100 hover:border-emerald-500",
    badgeClass: "bg-emerald-600 text-white",
    alerta: false,
  };
}

function BotonAgregarObservacion({ onClick, label = "Agregar observación" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50 shadow-2xs transition cursor-pointer"
    >
      <MessageSquarePlus className="w-3.5 h-3.5" />
      {label}
    </button>
  );
}

export default function FlotaPage() {
  const [camiones, setCamiones] = useState([]);
  const [cisternas, setCisternas] = useState([]);
  const [choferes, setChoferes] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [estaciones, setEstaciones] = useState([]);
  const [proveedores, setProveedores] = useState([]);
  const [viajes, setViajes] = useState([]);
  const [consumos, setConsumos] = useState([]);
  const [services, setServices] = useState([]);
  const [ordenesPago, setOrdenesPago] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [avisoOk, setAvisoOk] = useState("");

  const [alertaModal, setAlertaModal] = useState(null);

  const [camionSeleccionadoId, setCamionSeleccionadoId] = useState(null);
  const [mesFiltro, setMesFiltro] = useState(mesActualISO);
  const [inactivosOpen, setInactivosOpen] = useState(false);
  const dropdownInactivosRef = useRef(null);

  // Modal Crear Cisterna
  const [modalCisternaOpen, setModalCisternaOpen] = useState(false);
  const [formCisterna, setFormCisterna] = useState(EMPTY_CISTERNA);
  const [filtroPatenteCamion, setFiltroPatenteCamion] = useState("");
  const [listaCamionesCisternaOpen, setListaCamionesCisternaOpen] =
    useState(false);
  const [guardandoCisterna, setGuardandoCisterna] = useState(false);
  const [errorCisterna, setErrorCisterna] = useState("");

  // Modal Editar Camión / Cisterna (2 solapas)
  const [modalCamionOpen, setModalCamionOpen] = useState(false);
  const [tabEdicion, setTabEdicion] = useState("CAMION"); // 'CAMION' | 'CISTERNA'
  const [camionEditando, setCamionEditando] = useState(null);
  const [formCamion, setFormCamion] = useState(EMPTY_CAMION);
  const [formEdicionCisterna, setFormEdicionCisterna] =
    useState(EMPTY_CISTERNA);
  const [guardandoCamion, setGuardandoCamion] = useState(false);
  const [errorCamion, setErrorCamion] = useState("");

  // Modal Renovar Vencimiento (2 solapas: VTV_CAMION / VTV_CISTERNA)
  const [camionRenovarObj, setCamionRenovarObj] = useState(null);
  const [modalRenovarOpen, setModalRenovarOpen] = useState(false);
  const [formRenovar, setFormRenovar] = useState(EMPTY_RENOVAR);
  const [mostrarObservacionRenovar, setMostrarObservacionRenovar] =
    useState(false);
  const [guardandoRenovacion, setGuardandoRenovacion] = useState(false);
  const [errorRenovacion, setErrorRenovacion] = useState("");

  const [modalCombustibleOpen, setModalCombustibleOpen] = useState(false);
  const [consumoEditando, setConsumoEditando] = useState(null);
  const [formCombustible, setFormCombustible] = useState(() =>
    crearFormCombustibleInicial(),
  );
  const [mostrarObservacionCombustible, setMostrarObservacionCombustible] =
    useState(false);
  const [guardandoCombustible, setGuardandoCombustible] = useState(false);
  const [errorCombustible, setErrorCombustible] = useState("");

  const [mostrarHistorialCombustible, setMostrarHistorialCombustible] =
    useState(false);

  // 'historial' | 'form'
  const [vistaServices, setVistaServices] = useState("historial");
  const [serviceEditando, setServiceEditando] = useState(null);
  const [formService, setFormService] = useState(() =>
    crearFormMantenimientoInicial("SERVICE", "CAMION"),
  );
  const [mostrarObservacionService, setMostrarObservacionService] =
    useState(false);
  const [guardandoService, setGuardandoService] = useState(false);

  const cargarDatos = async () => {
    setLoading(true);
    setError("");
    try {
      const [cms, cists, chs, clis, ests, provs, vjs, cons, srvs, ops] =
        await Promise.all([
          apiRequest("/flota/camiones?incluirInactivos=1").catch(() =>
            apiRequest("/flota/camiones"),
          ),
          apiRequest("/flota/cisternas").catch(() => []),
          apiRequest("/flota/choferes").catch(() => []),
          apiRequest("/catalogos/clientes").catch(() => []),
          apiRequest("/catalogos/estaciones-cliente").catch(() => []),
          apiRequest("/catalogos/proveedores").catch(() => []),
          apiRequest("/viajes").catch(() => []),
          apiRequest("/flota/consumos").catch(() => []),
          apiRequest("/flota/services").catch(() => []),
          apiRequest("/finanzas/ordenes-pago").catch(() => []),
        ]);
      setCamiones(Array.isArray(cms) ? cms : []);
      setCisternas(Array.isArray(cists) ? cists : []);
      setChoferes(Array.isArray(chs) ? chs : []);
      setClientes(Array.isArray(clis) ? clis : []);
      setEstaciones(Array.isArray(ests) ? ests : []);
      setProveedores(Array.isArray(provs) ? provs : []);
      setViajes(Array.isArray(vjs) ? vjs : []);
      setConsumos(Array.isArray(cons) ? cons : []);
      setServices(Array.isArray(srvs) ? srvs : []);
      setOrdenesPago(Array.isArray(ops) ? ops : []);
    } catch (err) {
      setError(err.message || "No se pudieron cargar los datos de flota");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarDatos();
  }, []);

  useEffect(() => {
    if (!inactivosOpen) return;
    const handleClickOutside = (e) => {
      if (
        dropdownInactivosRef.current &&
        !dropdownInactivosRef.current.contains(e.target)
      ) {
        setInactivosOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [inactivosOpen]);

  const cisternaPorCamionId = useMemo(() => {
    const mapa = new Map();
    for (const ci of cisternas) {
      if (ci.camion_id != null) mapa.set(Number(ci.camion_id), ci);
    }
    return mapa;
  }, [cisternas]);

  const camionesSinCisterna = useMemo(
    () => camiones.filter((c) => !cisternaPorCamionId.has(Number(c.id))),
    [camiones, cisternaPorCamionId],
  );

  const camionesFiltradosCisterna = useMemo(() => {
    const q = filtroPatenteCamion.trim().toLowerCase();
    if (!q) return camionesSinCisterna;
    return camionesSinCisterna.filter((c) =>
      `${c.patente || ""} ${c.marca_modelo || ""}`.toLowerCase().includes(q),
    );
  }, [camionesSinCisterna, filtroPatenteCamion]);

  const serviceIdsConOrdenPago = useMemo(() => {
    const ids = new Set();
    for (const op of ordenesPago) {
      const items = Array.isArray(op.items) ? op.items : [];
      for (const it of items) {
        if (it.service_id != null && Number(it.importe_abonado || 0) > 0) {
          ids.add(Number(it.service_id));
        }
      }
    }
    return ids;
  }, [ordenesPago]);

  const esServiceBloqueado = (srv) => {
    const tieneOP = serviceIdsConOrdenPago.has(Number(srv.id));
    const montoPagado = Number(srv.monto_pagado || 0);
    const estadoPago = String(srv.estado_pago || "").toUpperCase();
    return (
      tieneOP ||
      montoPagado > 0.01 ||
      (estadoPago && estadoPago !== "PENDIENTE")
    );
  };

  const camionesActivos = useMemo(
    () => camiones.filter((c) => Number(c.activo ?? 1) === 1),
    [camiones],
  );

  const camionesInactivos = useMemo(
    () => camiones.filter((c) => Number(c.activo ?? 1) === 0),
    [camiones],
  );

  const camionActivo = useMemo(
    () =>
      camiones.find((c) => Number(c.id) === Number(camionSeleccionadoId)) ||
      null,
    [camiones, camionSeleccionadoId],
  );

  const cisternaActiva = useMemo(() => {
    if (!camionActivo) return null;
    return (
      cisternaPorCamionId.get(Number(camionActivo.id)) ||
      (camionActivo.cisterna_patente
        ? {
            id: camionActivo.cisterna_id,
            patente: camionActivo.cisterna_patente,
            vencimiento_vtv: camionActivo.cisterna_vencimiento_vtv,
          }
        : null)
    );
  }, [camionActivo, cisternaPorCamionId]);

  const tieneCisternaActiva = Boolean(cisternaActiva);

  const choferHabitualPorCamion = useMemo(() => {
    const mapa = new Map();
    for (const ch of choferes) {
      if (ch.camion_habitual_id && !mapa.has(Number(ch.camion_habitual_id))) {
        mapa.set(Number(ch.camion_habitual_id), Number(ch.id));
      }
    }
    return mapa;
  }, [choferes]);

  const mapaChoferes = useMemo(
    () => new Map(choferes.map((ch) => [Number(ch.id), ch])),
    [choferes],
  );

  const mapaProveedores = useMemo(
    () => new Map(proveedores.map((p) => [Number(p.id), p])),
    [proveedores],
  );

  const proveedoresServicio = useMemo(
    () =>
      proveedores
        .filter(
          (p) =>
            Number(p.activo ?? 1) === 1 &&
            String(p.rubro || "").toUpperCase() !== "ESTACION_SERVICIO",
        )
        .sort((a, b) =>
          String(a.nombre || "").localeCompare(String(b.nombre || ""), "es", {
            sensitivity: "base",
          }),
        ),
    [proveedores],
  );

  const proveedorPorClienteId = useMemo(() => {
    const mapa = new Map();
    for (const p of proveedores) {
      if (p.cliente_id != null) {
        mapa.set(Number(p.cliente_id), Number(p.id));
      }
    }
    return mapa;
  }, [proveedores]);

  const estacionesDisponiblesCombustible = useMemo(() => {
    if (!formCombustible.cliente_id) return estaciones;
    return estaciones.filter(
      (e) => Number(e.cliente_id) === Number(formCombustible.cliente_id),
    );
  }, [estaciones, formCombustible.cliente_id]);

  const viajesCamionMes = useMemo(() => {
    if (!camionActivo) return [];
    return viajes.filter((v) => {
      if (Number(v.camion_id) !== Number(camionActivo.id)) return false;
      if (!mesFiltro) return true;
      const fechaRef = String(
        v.fecha_inicio_viaje || v.fecha_fin_viaje || "",
      ).slice(0, 7);
      return fechaRef === mesFiltro;
    });
  }, [viajes, camionActivo, mesFiltro]);

  const consumosCamionMes = useMemo(() => {
    if (!camionActivo) return [];
    return consumos.filter((c) => {
      if (Number(c.camion_id) !== Number(camionActivo.id)) return false;
      if (!mesFiltro) return true;
      return String(c.fecha || "").slice(0, 7) === mesFiltro;
    });
  }, [consumos, camionActivo, mesFiltro]);

  const servicesCamionMes = useMemo(() => {
    if (!camionActivo) return [];
    return services.filter((s) => {
      if (Number(s.camion_id) !== Number(camionActivo.id)) return false;
      if (!mesFiltro) return true;
      return String(s.fecha || "").slice(0, 7) === mesFiltro;
    });
  }, [services, camionActivo, mesFiltro]);

  const totalKmViajesMes = useMemo(
    () =>
      Number(
        viajesCamionMes
          .reduce((acc, v) => acc + (Number(v.kilometros_totales) || 0), 0)
          .toFixed(2),
      ),
    [viajesCamionMes],
  );

  const totalLitrosCargadosMes = useMemo(
    () =>
      Number(
        consumosCamionMes
          .reduce((acc, c) => acc + (Number(c.litros) || 0), 0)
          .toFixed(2),
      ),
    [consumosCamionMes],
  );

  const seleccionarCamion = (camionId) => {
    setCamionSeleccionadoId(camionId);
    setMostrarHistorialCombustible(false);
    setVistaServices("historial");
    setServiceEditando(null);
    setMostrarObservacionService(false);
  };

  const abrirModalCisterna = () => {
    setErrorCisterna("");
    setListaCamionesCisternaOpen(false);
    setFiltroPatenteCamion("");
    setFormCisterna({ ...EMPTY_CISTERNA });
    setModalCisternaOpen(true);
  };

  const handleGuardarCisterna = async (e) => {
    e.preventDefault();
    setErrorCisterna("");
    if (!formCisterna.camion_id) {
      setErrorCisterna(
        "Seleccioná un camión disponible (sin cisterna asignada).",
      );
      return;
    }
    if (cisternaPorCamionId.has(Number(formCisterna.camion_id))) {
      setErrorCisterna("Ese camión ya tiene una cisterna vinculada.");
      return;
    }

    setGuardandoCisterna(true);
    try {
      const payload = {
        camion_id: Number(formCisterna.camion_id),
        patente: formCisterna.patente.trim().toUpperCase(),
        marca_modelo: formCisterna.marca_modelo.trim() || null,
        anio: formCisterna.anio ? Number(formCisterna.anio) : null,
        capacidad_litros: Number(formCisterna.capacidad_litros),
        vencimiento_vtv: formCisterna.vencimiento_vtv || null,
        estado: formCisterna.estado || "ACTIVA",
      };

      await apiRequest("/flota/cisternas", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setAvisoOk("Cisterna cargada y asignada al camión.");
      setModalCisternaOpen(false);
      await cargarDatos();
    } catch (err) {
      setErrorCisterna(err.message || "No se pudo guardar la cisterna");
    } finally {
      setGuardandoCisterna(false);
    }
  };

  const abrirFormularioMantenimiento = (
    tipo,
    objetivo = "CAMION",
    registro = null,
  ) => {
    if (registro && esServiceBloqueado(registro)) {
      setAlertaModal({
        titulo: "Registro bloqueado",
        mensaje:
          "No se puede editar un service o reparación que ya tiene orden de pago o pago parcial/total registrado.",
      });
      return;
    }

    const objetivoSeguro =
      objetivo === "CISTERNA" && !tieneCisternaActiva ? "CAMION" : objetivo;

    if (registro) {
      const tipoReg = String(registro.tipo || tipo || "SERVICE").toUpperCase();
      const objRegRaw = resolverObjetivoRegistro(registro);
      const objReg =
        objRegRaw === "CISTERNA" && !tieneCisternaActiva ? "CAMION" : objRegRaw;
      const ivaHidratado = hidratarIvaDesdeRegistro(registro);
      const montoReg = registro.importe_total ?? registro.costo;
      const obsLimpia = String(registro.observaciones || "").replace(
        /^\[Objetivo:[^\]]+\]\s*·?\s*/i,
        "",
      );
      setServiceEditando(registro);
      setFormService({
        fecha: registro.fecha ? String(registro.fecha).slice(0, 10) : hoyISO(),
        tipo: tipoReg,
        objetivo: objReg,
        proveedor_modo: "CATALOGO",
        proveedor_id: registro.proveedor_id
          ? String(registro.proveedor_id)
          : "",
        proveedor_nombre_libre: "",
        kilometros:
          registro.kilometros != null ? String(registro.kilometros) : "",
        proximo_service_km:
          registro.proximo_service_km != null
            ? String(registro.proximo_service_km)
            : "",
        costo: montoReg != null ? String(montoReg) : "",
        detalle: registro.detalle || "",
        observaciones: obsLimpia,
        ivaModo: ivaHidratado.modo,
        ivaCustomHabilitado: ivaHidratado.customHabilitado,
        ivaPorcentaje: ivaHidratado.ivaPorcentaje,
      });
      setMostrarObservacionService(Boolean(obsLimpia));
      setVistaServices("form");
      return;
    }

    setServiceEditando(null);
    setFormService(crearFormMantenimientoInicial(tipo, objetivoSeguro));
    setMostrarObservacionService(false);
    setVistaServices("form");
  };

  const abrirNuevoCamion = () => {
    setCamionEditando(null);
    setTabEdicion("CAMION");
    setFormCamion(EMPTY_CAMION);
    setFormEdicionCisterna(EMPTY_CISTERNA);
    setErrorCamion("");
    setModalCamionOpen(true);
  };

  const abrirEditarCamion = (cm, tabInicial = "CAMION") => {
    const ci = cisternaPorCamionId.get(Number(cm.id));
    const tieneCi = Boolean(ci);

    setCamionEditando(cm);
    setTabEdicion(
      tabInicial === "CISTERNA" && !tieneCi ? "CAMION" : tabInicial,
    );
    setFormCamion({
      patente: cm.patente || "",
      marca_modelo: cm.marca_modelo || "",
      anio: cm.anio != null ? String(cm.anio) : "",
      vencimiento_vtv: cm.vencimiento_vtv
        ? String(cm.vencimiento_vtv).slice(0, 10)
        : "",
    });
    setFormEdicionCisterna(
      ci
        ? {
            id: ci.id,
            camion_id: String(ci.camion_id),
            patente: ci.patente || "",
            marca_modelo: ci.marca_modelo || "",
            anio: ci.anio != null ? String(ci.anio) : "",
            capacidad_litros:
              ci.capacidad_litros != null
                ? String(ci.capacidad_litros)
                : "43000",
            vencimiento_vtv: ci.vencimiento_vtv
              ? String(ci.vencimiento_vtv).slice(0, 10)
              : "",
            estado: ci.estado || "ACTIVA",
          }
        : EMPTY_CISTERNA,
    );
    setErrorCamion("");
    setModalCamionOpen(true);
  };

  const abrirModalRenovar = (cm, tipoInicial = "VTV_CAMION") => {
    if (!cm) return;
    const ci = cisternaPorCamionId.get(Number(cm.id));
    const tieneCi = Boolean(ci?.id || cm.cisterna_patente);
    const tipoSeguro =
      tipoInicial === "VTV_CISTERNA" && !tieneCi ? "VTV_CAMION" : tipoInicial;

    setCamionRenovarObj(cm);
    setErrorRenovacion("");
    const fechaDoc =
      tipoSeguro === "VTV_CISTERNA"
        ? (ci?.vencimiento_vtv ?? cm.cisterna_vencimiento_vtv)
        : cm.vencimiento_vtv;
    setFormRenovar({
      ...EMPTY_RENOVAR,
      tipo: tipoSeguro,
      fecha_pago: hoyISO(),
      nueva_fecha: fechaDoc ? String(fechaDoc).slice(0, 10) : "",
    });
    setMostrarObservacionRenovar(false);
    setModalRenovarOpen(true);
  };

  const handleConfirmarRenovacion = async (e) => {
    e.preventDefault();
    const objetivo = camionRenovarObj || camionActivo;
    if (!objetivo) return;

    const ci = cisternaPorCamionId.get(Number(objetivo.id));
    const tieneCi = Boolean(ci?.id || objetivo.cisterna_patente);
    if (formRenovar.tipo === "VTV_CISTERNA" && !tieneCi) {
      setErrorRenovacion(
        "Este camión no tiene cisterna asignada para renovar su VTV.",
      );
      return;
    }

    setErrorRenovacion("");
    setAvisoOk("");
    setGuardandoRenovacion(true);

    try {
      const importeNum =
        formRenovar.importe !== "" ? Number(formRenovar.importe) : 0;

      const desglose = calcularDesgloseIva(
        importeNum,
        formRenovar.ivaModo,
        formRenovar.ivaCustomHabilitado,
        formRenovar.ivaPorcentaje,
      );

      const resp = await apiRequest(
        `/flota/camiones/${objetivo.id}/renovar-vencimiento`,
        {
          method: "POST",
          body: JSON.stringify({
            tipo: formRenovar.tipo,
            nueva_fecha: formRenovar.nueva_fecha,
            fecha_pago: formRenovar.fecha_pago || hoyISO(),
            importe: importeNum,
            importe_neto: desglose.importe_neto,
            iva_monto: desglose.iva_monto,
            importe_total: desglose.importe_total,
            computa_iva: desglose.computa_iva,
            metodo_pago: formRenovar.metodo_pago,
            numero_referencia:
              formRenovar.metodo_pago === "ECHEQ"
                ? formRenovar.numero_referencia.trim() || null
                : null,
            observaciones: mostrarObservacionRenovar
              ? formRenovar.observaciones.trim() || null
              : null,
          }),
        },
      );

      if (resp?.camion) {
        setCamiones((prev) =>
          prev.map((c) =>
            Number(c.id) === Number(resp.camion.id)
              ? { ...c, ...resp.camion }
              : c,
          ),
        );
      }
      await cargarDatos();

      const labelDoc =
        formRenovar.tipo === "VTV_CISTERNA" ? "VTV cisterna" : "VTV camión";
      setModalRenovarOpen(false);
      setAvisoOk(
        importeNum > 0
          ? `${labelDoc} renovada y registrada en compras/gastos y órdenes de pago.`
          : `${labelDoc} renovada.`,
      );
    } catch (err) {
      setErrorRenovacion(err.message || "No se pudo renovar el vencimiento");
    } finally {
      setGuardandoRenovacion(false);
    }
  };

  const abrirModalCombustible = (consumo = null) => {
    if (consumo) {
      const esOtra = !consumo.estacion_cliente_id;
      setConsumoEditando(consumo);
      setFormCombustible({
        camion_id: consumo.camion_id ? String(consumo.camion_id) : "",
        chofer_id: consumo.chofer_id ? String(consumo.chofer_id) : "",
        cliente_id: consumo.cliente_id ? String(consumo.cliente_id) : "",
        estacion_modo: esOtra ? "OTRA" : "CATALOGO",
        estacion_cliente_id: consumo.estacion_cliente_id
          ? String(consumo.estacion_cliente_id)
          : "",
        ubicacion_id: consumo.ubicacion_id ? String(consumo.ubicacion_id) : "",
        proveedor_id: consumo.proveedor_id ? String(consumo.proveedor_id) : "",
        fecha: consumo.fecha ? String(consumo.fecha).slice(0, 10) : hoyISO(),
        numero_remito: consumo.numero_remito || "",
        litros: consumo.litros != null ? String(consumo.litros) : "",
        importe: consumo.importe != null ? String(consumo.importe) : "",
        kilometros:
          consumo.kilometros != null ? String(consumo.kilometros) : "",
        observaciones: consumo.observaciones || "",
      });
      setMostrarObservacionCombustible(Boolean(consumo.observaciones));
      setErrorCombustible("");
      setModalCombustibleOpen(true);
      return;
    }

    const camionBase = camionActivo || camionesActivos[0] || null;
    const camionIdDefecto = camionBase ? String(camionBase.id) : "";
    const choferIdDefecto = camionBase
      ? choferHabitualPorCamion.get(Number(camionBase.id)) || ""
      : "";

    setConsumoEditando(null);
    setFormCombustible(
      crearFormCombustibleInicial(camionIdDefecto, choferIdDefecto),
    );
    setMostrarObservacionCombustible(false);
    setErrorCombustible("");
    setModalCombustibleOpen(true);
  };

  const handleSeleccionarCamionCombustible = (nuevoCamionId) => {
    const choferDefecto = nuevoCamionId
      ? choferHabitualPorCamion.get(Number(nuevoCamionId)) || ""
      : "";
    setFormCombustible((prev) => ({
      ...prev,
      camion_id: nuevoCamionId,
      chofer_id: choferDefecto ? String(choferDefecto) : "",
    }));
  };

  const handleSeleccionarClienteCombustible = (nuevoClienteId) => {
    if (!nuevoClienteId) {
      setFormCombustible((prev) => ({
        ...prev,
        cliente_id: "",
        estacion_modo: "CATALOGO",
        estacion_cliente_id: "",
        ubicacion_id: "",
        proveedor_id: "",
      }));
      return;
    }

    const estacionesDelCliente = estaciones.filter(
      (e) => Number(e.cliente_id) === Number(nuevoClienteId),
    );
    const unicaEstacion =
      estacionesDelCliente.length === 1 ? estacionesDelCliente[0] : null;
    const provId = proveedorPorClienteId.get(Number(nuevoClienteId)) || "";

    setFormCombustible((prev) => ({
      ...prev,
      cliente_id: String(nuevoClienteId),
      estacion_modo: "CATALOGO",
      estacion_cliente_id: unicaEstacion ? String(unicaEstacion.id) : "",
      ubicacion_id: unicaEstacion?.ubicacion_id
        ? String(unicaEstacion.ubicacion_id)
        : "",
      proveedor_id: provId ? String(provId) : "",
    }));
  };

  const handleSeleccionarEstacionCombustible = (nuevaEstacionId) => {
    if (nuevaEstacionId === "__OTRA__") {
      setFormCombustible((prev) => ({
        ...prev,
        estacion_modo: "OTRA",
        estacion_cliente_id: "",
        ubicacion_id: "",
        cliente_id: "",
        proveedor_id: "",
      }));
      return;
    }

    if (!nuevaEstacionId) {
      setFormCombustible((prev) => ({
        ...prev,
        estacion_modo: "CATALOGO",
        estacion_cliente_id: "",
        ubicacion_id: "",
      }));
      return;
    }

    const estacionObj = estaciones.find(
      (e) => Number(e.id) === Number(nuevaEstacionId),
    );
    const cliId = estacionObj?.cliente_id
      ? String(estacionObj.cliente_id)
      : formCombustible.cliente_id;
    const provId = cliId
      ? proveedorPorClienteId.get(Number(cliId)) || ""
      : formCombustible.proveedor_id;

    setFormCombustible((prev) => ({
      ...prev,
      estacion_modo: "CATALOGO",
      estacion_cliente_id: String(nuevaEstacionId),
      ubicacion_id: estacionObj?.ubicacion_id
        ? String(estacionObj.ubicacion_id)
        : "",
      cliente_id: cliId,
      proveedor_id: provId ? String(provId) : "",
    }));
  };

  const handleGuardarEdicion = async (e) => {
    e.preventDefault();
    setErrorCamion("");
    setGuardandoCamion(true);

    try {
      if (camionEditando?.id && tabEdicion === "CISTERNA") {
        if (!formEdicionCisterna.id) {
          setErrorCamion("Este camión no tiene cisterna asignada.");
          return;
        }
        const payloadCisterna = {
          camion_id: Number(camionEditando.id),
          patente: formEdicionCisterna.patente.trim().toUpperCase(),
          marca_modelo: formEdicionCisterna.marca_modelo.trim() || null,
          anio: formEdicionCisterna.anio
            ? Number(formEdicionCisterna.anio)
            : null,
          capacidad_litros: Number(formEdicionCisterna.capacidad_litros),
          vencimiento_vtv: formEdicionCisterna.vencimiento_vtv || null,
          estado: formEdicionCisterna.estado || "ACTIVA",
        };
        await apiRequest(`/flota/cisternas/${formEdicionCisterna.id}`, {
          method: "PUT",
          body: JSON.stringify(payloadCisterna),
        });
        setAvisoOk("Cisterna actualizada.");
      } else {
        const payloadCamion = {
          patente: formCamion.patente.trim().toUpperCase(),
          marca_modelo: formCamion.marca_modelo.trim() || null,
          anio: formCamion.anio ? Number(formCamion.anio) : null,
          vencimiento_vtv: formCamion.vencimiento_vtv || null,
        };
        if (camionEditando?.id) {
          await apiRequest(`/flota/camiones/${camionEditando.id}`, {
            method: "PUT",
            body: JSON.stringify(payloadCamion),
          });
          setAvisoOk("Camión actualizado.");
        } else {
          await apiRequest("/flota/camiones", {
            method: "POST",
            body: JSON.stringify(payloadCamion),
          });
          setAvisoOk("Camión creado.");
        }
      }

      await cargarDatos();
      setModalCamionOpen(false);
    } catch (err) {
      setErrorCamion(err.message || "No se pudo guardar los cambios");
    } finally {
      setGuardandoCamion(false);
    }
  };

  const handleCambiarEstadoCamion = async (cm, nuevoActivo) => {
    try {
      await apiRequest(`/flota/camiones/${cm.id}`, {
        method: "PUT",
        body: JSON.stringify({ ...cm, activo: nuevoActivo }),
      });
      setCamiones((prev) =>
        prev.map((item) =>
          Number(item.id) === Number(cm.id)
            ? { ...item, activo: nuevoActivo }
            : item,
        ),
      );
      if (nuevoActivo === 0 && Number(camionSeleccionadoId) === Number(cm.id)) {
        setCamionSeleccionadoId(null);
      }
      setModalCamionOpen(false);
    } catch (err) {
      setError(err.message || "No se pudo actualizar el estado del camión");
    }
  };

  const handleCrearConsumoModal = async (e) => {
    e.preventDefault();
    setErrorCombustible("");

    if (!formCombustible.camion_id) {
      setErrorCombustible("Seleccioná un camión");
      return;
    }

    const esOtraEstacion = formCombustible.estacion_modo === "OTRA";
    if (!esOtraEstacion && !formCombustible.estacion_cliente_id) {
      setErrorCombustible("Seleccioná una estación de servicio o elegí 'Otra'");
      return;
    }

    const importeNum = Number(formCombustible.importe);
    if (
      formCombustible.importe === "" ||
      Number.isNaN(importeNum) ||
      importeNum <= 0
    ) {
      setErrorCombustible("Ingresá un importe válido mayor a 0");
      return;
    }

    const obsUsuario = mostrarObservacionCombustible
      ? formCombustible.observaciones.trim()
      : "";
    const obsFinal = esOtraEstacion
      ? obsUsuario.startsWith("Estación: Otra")
        ? obsUsuario
        : ["Estación: Otra", obsUsuario].filter(Boolean).join(" · ")
      : obsUsuario || null;

    setGuardandoCombustible(true);
    try {
      const payload = {
        camion_id: Number(formCombustible.camion_id),
        chofer_id: formCombustible.chofer_id
          ? Number(formCombustible.chofer_id)
          : null,
        cliente_id:
          !esOtraEstacion && formCombustible.cliente_id
            ? Number(formCombustible.cliente_id)
            : null,
        estacion_cliente_id:
          !esOtraEstacion && formCombustible.estacion_cliente_id
            ? Number(formCombustible.estacion_cliente_id)
            : null,
        ubicacion_id:
          !esOtraEstacion && formCombustible.ubicacion_id
            ? Number(formCombustible.ubicacion_id)
            : null,
        proveedor_id:
          !esOtraEstacion && formCombustible.proveedor_id
            ? Number(formCombustible.proveedor_id)
            : null,
        fecha: formCombustible.fecha || hoyISO(),
        numero_remito: formCombustible.numero_remito.trim() || null,
        litros: Number(formCombustible.litros),
        importe: importeNum,
        kilometros: formCombustible.kilometros
          ? Number(formCombustible.kilometros)
          : null,
        observaciones: obsFinal,
        es_otra_estacion: esOtraEstacion,
        generar_pago_automatico: esOtraEstacion,
        estado_pago: esOtraEstacion ? "PAGADA" : "PENDIENTE",
        compensado: esOtraEstacion ? 1 : 0,
      };

      if (consumoEditando?.id) {
        const actualizada = await apiRequest(
          `/flota/consumos/${consumoEditando.id}`,
          {
            method: "PUT",
            body: JSON.stringify(payload),
          },
        );
        setConsumos((prev) =>
          prev.map((c) =>
            Number(c.id) === Number(consumoEditando.id)
              ? actualizada?.id
                ? actualizada
                : { ...c, ...payload }
              : c,
          ),
        );
        setAvisoOk("Carga de combustible actualizada.");
      } else {
        const creada = await apiRequest("/flota/consumos", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setConsumos((prev) => [
          creada?.id ? creada : { ...payload, id: Date.now() },
          ...prev,
        ]);
      }

      setConsumoEditando(null);
      setModalCombustibleOpen(false);
    } catch (err) {
      setErrorCombustible(
        err.message || "No se pudo guardar la carga de combustible",
      );
    } finally {
      setGuardandoCombustible(false);
    }
  };

  const handleEliminarConsumo = async (consumo) => {
    const ok = window.confirm(
      `¿Eliminar la carga de ${Number(consumo.litros || 0)} L del ${formatearFecha(consumo.fecha)}?`,
    );
    if (!ok) return;

    setError("");
    try {
      await apiRequest(`/flota/consumos/${consumo.id}`, {
        method: "DELETE",
      });
      setConsumos((prev) =>
        prev.filter((c) => Number(c.id) !== Number(consumo.id)),
      );
      setAvisoOk("Registro de combustible eliminado.");
    } catch (err) {
      setError(err.message || "No se pudo eliminar el consumo");
    }
  };

  const handleCrearService = async (e) => {
    e.preventDefault();
    if (!camionActivo) return;
    setError("");

    if (serviceEditando && esServiceBloqueado(serviceEditando)) {
      setAlertaModal({
        titulo: "Registro bloqueado",
        mensaje:
          "No se puede editar un service o reparación que ya tiene orden de pago o pago parcial/total registrado.",
      });
      return;
    }

    const objetivoFinal =
      formService.objetivo === "CISTERNA" && !tieneCisternaActiva
        ? "CAMION"
        : formService.objetivo;

    const esService = formService.tipo === "SERVICE";
    const esCamion = objetivoFinal === "CAMION";
    const kmNum =
      esService && esCamion && formService.kilometros !== ""
        ? Number(formService.kilometros)
        : null;
    const proxKmNum =
      esService && esCamion && formService.proximo_service_km !== ""
        ? Number(formService.proximo_service_km)
        : null;

    if (kmNum != null && proxKmNum != null && proxKmNum < kmNum) {
      setAlertaModal({
        titulo: "Kilometraje inválido",
        mensaje:
          "El próximo service (KM) no puede ser menor que los kilómetros del service actual.",
      });
      return;
    }

    setGuardandoService(true);
    try {
      const esOtro = formService.proveedor_modo === "OTRO";
      const provObj =
        !esOtro && formService.proveedor_id
          ? mapaProveedores.get(Number(formService.proveedor_id))
          : null;
      const provLibre = esOtro
        ? formService.proveedor_nombre_libre.trim() || null
        : null;

      const totalNum = formService.costo !== "" ? Number(formService.costo) : 0;
      const desglose = calcularDesgloseIva(
        totalNum,
        formService.ivaModo,
        formService.ivaCustomHabilitado,
        formService.ivaPorcentaje,
      );

      const payload = {
        camion_id: Number(camionActivo.id),
        objetivo: objetivoFinal,
        proveedor_id:
          !esOtro && formService.proveedor_id
            ? Number(formService.proveedor_id)
            : null,
        proveedor_nombre_libre: provLibre,
        fecha: formService.fecha || hoyISO(),
        tipo: formService.tipo,
        kilometros: kmNum,
        proximo_service_km: proxKmNum,
        importe_neto: desglose.importe_neto,
        iva_monto: desglose.iva_monto,
        importe_total: desglose.importe_total,
        computa_iva: desglose.computa_iva,
        detalle: formService.detalle.trim(),
        observaciones: mostrarObservacionService
          ? formService.observaciones.trim() || null
          : null,
      };

      if (serviceEditando?.id) {
        const actualizado = await apiRequest(
          `/flota/services/${serviceEditando.id}`,
          {
            method: "PUT",
            body: JSON.stringify(payload),
          },
        );
        setServices((prev) =>
          prev.map((s) =>
            Number(s.id) === Number(serviceEditando.id)
              ? actualizado?.id
                ? { ...actualizado, objetivo: objetivoFinal }
                : {
                    ...s,
                    ...payload,
                    proveedor_nombre:
                      provObj?.nombre || provLibre || s.proveedor_nombre,
                  }
              : s,
          ),
        );
        setAvisoOk("Registro actualizado.");
      } else {
        const creado = await apiRequest("/flota/services", {
          method: "POST",
          body: JSON.stringify(payload),
        });

        if (creado?.proveedor_creado?.id) {
          const provsActualizados = await apiRequest(
            "/catalogos/proveedores",
          ).catch(() => null);
          if (Array.isArray(provsActualizados)) {
            setProveedores(provsActualizados);
          }
        }

        setServices((prev) => [
          {
            ...payload,
            id: creado?.id || Date.now(),
            proveedor_id: creado?.proveedor_id ?? payload.proveedor_id,
            proveedor_nombre:
              creado?.proveedor_nombre || provObj?.nombre || provLibre || null,
          },
          ...prev,
        ]);
      }

      setServiceEditando(null);
      setFormService(
        crearFormMantenimientoInicial(formService.tipo, objetivoFinal),
      );
      setMostrarObservacionService(false);
      setVistaServices("historial");
    } catch (err) {
      setError(err.message || "No se pudo guardar el registro");
    } finally {
      setGuardandoService(false);
    }
  };

  const handleEliminarService = async (registro) => {
    if (esServiceBloqueado(registro)) {
      setAlertaModal({
        titulo: "Registro bloqueado",
        mensaje:
          "No se puede eliminar un service o reparación que ya tiene orden de pago o pago parcial/total registrado.",
      });
      return;
    }

    const ok = window.confirm(
      `¿Eliminar el registro ${registro.tipo} "${registro.detalle}"?`,
    );
    if (!ok) return;

    setError("");
    try {
      await apiRequest(`/flota/services/${registro.id}`, {
        method: "DELETE",
      });
      setServices((prev) =>
        prev.filter((s) => Number(s.id) !== Number(registro.id)),
      );
      setAvisoOk("Registro eliminado.");
    } catch (err) {
      setError(err.message || "No se pudo eliminar el registro");
    }
  };

  const camionRenovarObjetivo = camionRenovarObj || camionActivo;
  const cisternaRenovarObjetivo = camionRenovarObjetivo
    ? cisternaPorCamionId.get(Number(camionRenovarObjetivo.id)) ||
      (camionRenovarObjetivo.cisterna_patente
        ? { patente: camionRenovarObjetivo.cisterna_patente }
        : null)
    : null;
  const tieneCisternaRenovar = Boolean(cisternaRenovarObjetivo);

  const tituloDetalleCamion = camionActivo
    ? [
        camionActivo.marca_modelo || camionActivo.patente,
        camionActivo.marca_modelo ? camionActivo.patente : null,
        cisternaActiva?.patente ? `Cisterna ${cisternaActiva.patente}` : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "Flota";

  return (
    <div className="space-y-6">
      <Encabezado
        variante="flota"
        titulo={camionActivo ? tituloDetalleCamion : "Flota"}
        izquierdaExtra={
          camionActivo ? (
            <button
              type="button"
              onClick={() => setCamionSeleccionadoId(null)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-semibold bg-white/15 hover:bg-white/25 text-white cursor-pointer transition"
            >
              <ArrowLeft className="w-4 h-4" />
              Flota
            </button>
          ) : null
        }
        acciones={
          !camionActivo ? (
            <>
              <div className="relative" ref={dropdownInactivosRef}>
                <div className="inline-flex items-center rounded-2xl bg-white border border-slate-200 shadow-2xs overflow-hidden text-xs font-semibold">
                  <span className="px-3 py-2 text-emerald-700 bg-emerald-50/70">
                    {camionesActivos.length}{" "}
                    {camionesActivos.length === 1 ? "activo" : "activos"}
                  </span>

                  <button
                    type="button"
                    onClick={() => setInactivosOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-3 py-2 text-amber-800 bg-amber-50/80 hover:bg-amber-100/80 border-l border-slate-200 transition cursor-pointer"
                  >
                    <span>
                      {camionesInactivos.length}{" "}
                      {camionesInactivos.length === 1
                        ? "inactivo"
                        : "inactivos"}
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        inactivosOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </div>

                {inactivosOpen && (
                  <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-white border border-slate-200 shadow-xl z-40 overflow-hidden text-slate-800">
                    <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700">
                        Unidades inactivas ({camionesInactivos.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setInactivosOpen(false)}
                        className="text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {camionesInactivos.length === 0 ? (
                      <p className="px-4 py-4 text-xs text-slate-500 text-center">
                        No hay unidades inactivas.
                      </p>
                    ) : (
                      <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                        {camionesInactivos.map((cm) => (
                          <div
                            key={cm.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-800 truncate">
                                {cm.marca_modelo || cm.patente}
                              </p>
                              <p className="text-[11px] text-slate-500 truncate uppercase">
                                {cm.patente}
                              </p>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleCambiarEstadoCamion(cm, 1)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-semibold bg-emerald-100/90 hover:bg-emerald-200 text-emerald-800 shrink-0 transition cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Activar
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => abrirModalCombustible(null)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold bg-emerald-500 hover:bg-emerald-400 text-white shadow-sm transition cursor-pointer"
              >
                <Fuel className="w-4 h-4" />
                Registrar carga combustible
              </button>

              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  onClick={abrirNuevoCamion}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold bg-amber-400 hover:bg-amber-300 text-slate-950 transition cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Nuevo camión
                </button>

                <button
                  type="button"
                  onClick={abrirModalCisterna}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-sm transition cursor-pointer"
                >
                  <Container className="w-4 h-4" />
                  Cargar cisterna
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2 bg-white/95 px-3.5 py-1.5 rounded-2xl text-slate-800 shadow-2xs">
              <Calendar className="w-4 h-4 text-sky-600" />
              <label className="text-xs font-semibold text-slate-600">
                Mes:
              </label>
              <input
                type="month"
                value={mesFiltro}
                onChange={(e) => setMesFiltro(e.target.value)}
                className="text-xs sm:text-sm font-bold text-slate-800 bg-transparent focus:outline-none cursor-pointer"
              />
              {mesFiltro && (
                <button
                  type="button"
                  onClick={() => setMesFiltro("")}
                  className="text-[11px] font-semibold text-sky-700 hover:underline ml-1 cursor-pointer"
                >
                  Todos
                </button>
              )}
            </div>
          )
        }
      />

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

      {/* PASO 1: Tarjetas de Camiones */}
      {!camionActivo ? (
        loading ? (
          <p className="text-sm text-slate-500 py-6">Cargando flota...</p>
        ) : camionesActivos.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-3">
            <p className="text-sm text-slate-500">
              No hay camiones activos para mostrar.
            </p>
            <button
              type="button"
              onClick={abrirNuevoCamion}
              className="neuro-btn-add inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Agregar camión
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {camionesActivos.map((cm, idx) => {
              const tieneViajeEnProceso = viajes.some(
                (v) =>
                  Number(v.camion_id) === Number(cm.id) &&
                  String(v.estado || "").toUpperCase() === "EN_PROCESO",
              );
              const choferIdHab = choferHabitualPorCamion.get(Number(cm.id));
              const choferHabObj = choferIdHab
                ? mapaChoferes.get(Number(choferIdHab))
                : null;
              const nombreChoferHab = choferHabObj
                ? `${choferHabObj.nombre || ""} ${choferHabObj.apellido || ""}`.trim()
                : "";

              const cisternaObj = cisternaPorCamionId.get(Number(cm.id));
              const patenteCisterna =
                cm.cisterna_patente || cisternaObj?.patente || "";

              const vencInfo = evaluarVencimientosCamion(cm, cisternaObj);
              const marcoColor =
                ESTILOS_FIGURITA[idx % ESTILOS_FIGURITA.length];

              return (
                <div
                  key={cm.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => seleccionarCamion(cm.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      seleccionarCamion(cm.id);
                    }
                  }}
                  className={`group relative rounded-[28px] p-2 bg-gradient-to-b border-2 shadow-md hover:shadow-xl transform hover:-translate-y-1.5 transition-all duration-300 cursor-pointer flex flex-col ${marcoColor}`}
                >
                  <div className="bg-white rounded-[22px] overflow-hidden flex-1 flex flex-col justify-between shadow-inner">
                    <div>
                      <div className="relative h-36 w-full bg-gradient-to-br from-slate-800 via-slate-900 to-sky-950 flex flex-col items-center justify-center text-white px-4 border-b border-slate-200">
                        {tieneViajeEnProceso && (
                          <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-400 text-slate-950 shadow">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-950 animate-ping" />
                            EN RUTA
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            abrirEditarCamion(cm, "CAMION");
                          }}
                          title="Editar camión y cisterna"
                          className="absolute top-2.5 right-2.5 p-2 rounded-xl bg-white/90 hover:bg-white text-slate-700 shadow-sm transition cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        <Truck className="w-7 h-7 text-sky-400 mb-1" />
                        <span className="text-xl sm:text-2xl font-black tracking-tight text-center leading-tight line-clamp-2">
                          {cm.marca_modelo || cm.patente}
                        </span>
                        {cm.marca_modelo && (
                          <span className="text-xs font-extrabold uppercase tracking-widest text-sky-300 mt-0.5">
                            {cm.patente}
                          </span>
                        )}
                      </div>

                      <div className="px-3.5 pt-3 pb-2 text-center border-b border-slate-100">
                        <p className="text-xs font-extrabold uppercase tracking-wider text-sky-700 truncate">
                          Cisterna: {patenteCisterna || "Sin asignar"}
                        </p>
                      </div>

                      <div className="px-3.5 py-2.5 space-y-1.5 text-xs text-slate-600">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400 flex items-center gap-1 shrink-0">
                            <Gauge className="w-3.5 h-3.5 text-sky-600" />
                            KM actual:
                          </span>
                          <span className="font-bold text-slate-800 font-mono">
                            {Number(cm.kilometros_actuales || 0).toLocaleString(
                              "es-AR",
                            )}{" "}
                            km
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400 flex items-center gap-1 shrink-0">
                            <UserCheck className="w-3.5 h-3.5 text-sky-600" />
                            Chofer:
                          </span>
                          <span className="font-semibold text-slate-800 truncate">
                            {nombreChoferHab || "Sin asignar"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="p-3 pt-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          abrirModalRenovar(cm, "VTV_CAMION");
                        }}
                        title="Actualizar VTV de camión o cisterna y registrar pago"
                        className={`w-full text-left rounded-2xl border-2 px-3 py-2 space-y-1.5 transition cursor-pointer ${vencInfo.boxClass}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-80 flex items-center gap-1">
                            {vencInfo.alerta ? (
                              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                            )}
                            Vencimientos
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${vencInfo.badgeClass}`}
                          >
                            {vencInfo.label}
                          </span>
                        </div>

                        <div className="space-y-0.5 text-[11px]">
                          {vencInfo.items.map((item) => (
                            <div
                              key={item.nombre}
                              className="flex items-center justify-between gap-2"
                            >
                              <span className="font-bold opacity-80">
                                {item.nombre}:
                              </span>
                              <span
                                className={`font-semibold truncate ${
                                  item.estado === "vencido"
                                    ? "text-rose-700 font-extrabold"
                                    : item.estado === "proximo"
                                      ? "text-amber-800 font-extrabold"
                                      : item.estado === "disabled"
                                        ? "text-slate-400 italic"
                                        : ""
                                }`}
                              >
                                {item.estadoTexto}
                              </span>
                            </div>
                          ))}
                        </div>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* PASO 2: Detalle del camión */
        <div className="space-y-5">
          <div className="rounded-2xl bg-slate-50 border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <Gauge className="w-4 h-4 text-indigo-600 shrink-0" />
                Viajes recorridos:{" "}
                <strong className="font-mono text-slate-900">
                  {viajesCamionMes.length}
                </strong>{" "}
                <span className="text-xs text-slate-500 font-mono">
                  ({totalKmViajesMes.toLocaleString("es-AR")} km)
                </span>
              </span>

              <span className="inline-flex items-center gap-1.5">
                <Fuel className="w-4 h-4 text-emerald-600 shrink-0" />
                Combustible cargado:{" "}
                <strong className="font-mono text-slate-900">
                  {totalLitrosCargadosMes.toLocaleString("es-AR")} L
                </strong>{" "}
                <span className="text-xs text-slate-500">
                  ({consumosCamionMes.length}{" "}
                  {consumosCamionMes.length === 1 ? "registro" : "registros"})
                </span>
              </span>
            </div>

            <button
              type="button"
              onClick={() => setMostrarHistorialCombustible((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 transition cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              {mostrarHistorialCombustible
                ? "Ocultar detalle"
                : "Ver detalle combustible"}
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => abrirFormularioMantenimiento("SERVICE", "CAMION")}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Cargar servicio
            </button>

            <button
              type="button"
              onClick={() =>
                abrirFormularioMantenimiento("REPARACION", "CAMION")
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-xs font-bold bg-orange-50 hover:bg-orange-100 text-orange-900 border border-orange-200 transition cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5" />
              Cargar reparación
            </button>
          </div>

          {mostrarHistorialCombustible && (
            <div className="bg-white rounded-3xl border border-emerald-200 shadow-xs p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <Fuel className="w-4 h-4 text-emerald-600" />
                  Detalle de combustible cargado
                </h2>
                <div className="flex items-center gap-3 text-xs font-bold">
                  <span className="text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-full">
                    Total litros:{" "}
                    {totalLitrosCargadosMes.toLocaleString("es-AR")} L
                  </span>
                  <span className="text-sky-800 bg-sky-50 px-2.5 py-1 rounded-full">
                    Viajes: {viajesCamionMes.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMostrarHistorialCombustible(false)}
                    className="text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {consumosCamionMes.length === 0 ? (
                <p className="text-sm text-slate-500 py-3 text-center">
                  No hay registros de combustible en este período.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400">
                        <th className="py-2 pr-3">Fecha</th>
                        <th className="py-2 px-3">Estación / Cliente</th>
                        <th className="py-2 px-3">KM</th>
                        <th className="py-2 px-3 text-right">Importe</th>
                        <th className="py-2 px-3 text-right">Litros</th>
                        <th className="py-2 pl-3 text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {consumosCamionMes.map((c) => {
                        const estacionNombre =
                          c.nombre_estacion ||
                          estaciones.find(
                            (e) =>
                              Number(e.id) === Number(c.estacion_cliente_id),
                          )?.nombre_estacion ||
                          "";
                        const clienteNombre =
                          c.cliente_nombre ||
                          c.proveedor_nombre ||
                          clientes.find(
                            (cl) => Number(cl.id) === Number(c.cliente_id),
                          )?.nombre ||
                          "";
                        const etiquetaOrigen = [clienteNombre, estacionNombre]
                          .filter(Boolean)
                          .join(" · ");

                        return (
                          <tr key={c.id} className="hover:bg-slate-50">
                            <td className="py-2.5 pr-3 font-semibold text-slate-800">
                              {formatearFecha(c.fecha)}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600">
                              {etiquetaOrigen ||
                                (String(c.observaciones || "").includes(
                                  "Estación: Otra",
                                )
                                  ? "Otra (pago en el momento)"
                                  : "Sin especificar")}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-600">
                              {c.kilometros
                                ? `${Number(c.kilometros).toLocaleString("es-AR")} km`
                                : "-"}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                              {formatearMoneda(c.importe)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700">
                              {Number(c.litros || 0).toLocaleString("es-AR")} L
                            </td>
                            <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => abrirModalCombustible(c)}
                                  title="Editar consumo"
                                  className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-200/70 cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleEliminarConsumo(c)}
                                  title="Eliminar consumo"
                                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {vistaServices === "form" ? (
            <div className="bg-white rounded-3xl border border-amber-200 shadow-xs p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-amber-600" />
                  {serviceEditando
                    ? `Editar ${formService.tipo === "SERVICE" ? "servicio" : "reparación"}`
                    : formService.tipo === "SERVICE"
                      ? "Cargar servicio"
                      : "Cargar reparación"}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setVistaServices("historial");
                    setServiceEditando(null);
                    setMostrarObservacionService(false);
                  }}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                onSubmit={handleCrearService}
                className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"
              >
                <div className="sm:col-span-3">
                  <span className="block text-[11px] font-semibold text-slate-600 mb-1.5">
                    ¿Sobre qué unidad se realiza? *
                  </span>
                  <div className="inline-flex rounded-2xl bg-slate-100 p-1 gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setFormService((prev) => ({
                          ...prev,
                          objetivo: "CAMION",
                        }))
                      }
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                        formService.objetivo === "CAMION"
                          ? "bg-sky-700 text-white shadow-2xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Camión
                    </button>
                    <button
                      type="button"
                      disabled={!tieneCisternaActiva}
                      title={
                        !tieneCisternaActiva
                          ? "Este camión no tiene cisterna asignada"
                          : "Aplicar a cisterna"
                      }
                      onClick={() => {
                        if (!tieneCisternaActiva) return;
                        setFormService((prev) => ({
                          ...prev,
                          objetivo: "CISTERNA",
                          kilometros: "",
                          proximo_service_km: "",
                        }));
                      }}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                        !tieneCisternaActiva
                          ? "text-slate-400 bg-slate-200/60 cursor-not-allowed opacity-60"
                          : formService.objetivo === "CISTERNA"
                            ? "bg-cyan-700 text-white shadow-2xs cursor-pointer"
                            : "text-slate-600 hover:text-slate-900 cursor-pointer"
                      }`}
                    >
                      Cisterna
                    </button>
                  </div>
                  {!tieneCisternaActiva && (
                    <p className="text-[11px] text-slate-500 mt-1">
                      Sin cisterna asignada: solo podés cargar servicios o
                      reparaciones para el camión.
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Fecha *
                  </label>
                  <input
                    type="date"
                    required
                    value={formService.fecha}
                    onChange={(e) =>
                      setFormService({ ...formService, fecha: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-[16px] sm:text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Importe total ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0.00"
                    value={formService.costo}
                    onChange={(e) =>
                      setFormService({ ...formService, costo: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-[16px] sm:text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Taller / proveedor
                  </label>
                  <BuscadorProveedor
                    proveedores={proveedoresServicio}
                    modo={formService.proveedor_modo}
                    proveedorId={formService.proveedor_id}
                    placeholder="Buscar taller o rubro..."
                    inputClassName="py-1.5 rounded-xl text-[16px] sm:text-xs"
                    onSelectProveedor={(id) =>
                      setFormService((prev) => ({
                        ...prev,
                        proveedor_modo: "CATALOGO",
                        proveedor_id: id,
                        proveedor_nombre_libre: "",
                      }))
                    }
                    onSelectOtro={() =>
                      setFormService((prev) => ({
                        ...prev,
                        proveedor_modo: "OTRO",
                        proveedor_id: "",
                      }))
                    }
                    onClear={() =>
                      setFormService((prev) => ({
                        ...prev,
                        proveedor_modo: "CATALOGO",
                        proveedor_id: "",
                        proveedor_nombre_libre: "",
                      }))
                    }
                  />
                </div>

                <div className="sm:col-span-3">
                  <SelectorTresRadiosIva
                    namePrefix="service"
                    label="IVA del servicio / reparación"
                    importeTotal={formService.costo}
                    modo={formService.ivaModo}
                    customHabilitado={formService.ivaCustomHabilitado}
                    ivaPorcentaje={formService.ivaPorcentaje}
                    onChange={(next) =>
                      setFormService((prev) => ({
                        ...prev,
                        ivaModo: next.modo,
                        ivaCustomHabilitado: next.customHabilitado,
                        ivaPorcentaje: next.ivaPorcentaje,
                      }))
                    }
                  />
                </div>

                {formService.proveedor_modo === "OTRO" && (
                  <div className="sm:col-span-3 space-y-1">
                    <label className="block text-[11px] font-semibold text-slate-600">
                      Nombre del nuevo proveedor (opcional)
                    </label>
                    <input
                      type="text"
                      placeholder="Si escribís un nombre, se guarda como nuevo proveedor"
                      value={formService.proveedor_nombre_libre}
                      onChange={(e) =>
                        setFormService({
                          ...formService,
                          proveedor_nombre_libre: e.target.value,
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-amber-300 text-[16px] sm:text-xs"
                    />
                  </div>
                )}

                {formService.tipo === "SERVICE" &&
                  formService.objetivo === "CAMION" && (
                    <>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Kilómetros del servicio
                        </label>
                        <input
                          type="number"
                          value={formService.kilometros}
                          onChange={(e) =>
                            setFormService({
                              ...formService,
                              kilometros: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-[16px] sm:text-xs"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Próximo servicio (KM)
                        </label>
                        <input
                          type="number"
                          min={formService.kilometros || undefined}
                          value={formService.proximo_service_km}
                          onChange={(e) =>
                            setFormService({
                              ...formService,
                              proximo_service_km: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-[16px] sm:text-xs"
                        />
                      </div>
                    </>
                  )}

                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Detalle del trabajo realizado *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={
                      formService.tipo === "SERVICE"
                        ? "Ej. Cambio de aceite, filtros..."
                        : "Ej. Cambio de manguera, revisión de frenos..."
                    }
                    value={formService.detalle}
                    onChange={(e) =>
                      setFormService({
                        ...formService,
                        detalle: e.target.value,
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-[16px] sm:text-xs"
                  />
                </div>

                <div className="sm:col-span-3">
                  {!mostrarObservacionService ? (
                    <BotonAgregarObservacion
                      onClick={() => setMostrarObservacionService(true)}
                    />
                  ) : (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <label className="block text-[11px] font-semibold text-slate-600">
                          Observación
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setMostrarObservacionService(false);
                            setFormService((prev) => ({
                              ...prev,
                              observaciones: "",
                            }));
                          }}
                          className="text-[11px] text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                          Ocultar
                        </button>
                      </div>
                      <input
                        type="text"
                        value={formService.observaciones}
                        onChange={(e) =>
                          setFormService({
                            ...formService,
                            observaciones: e.target.value,
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-[16px] sm:text-xs"
                      />
                    </div>
                  )}
                </div>

                <div className="sm:col-span-3 flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setVistaServices("historial");
                      setServiceEditando(null);
                      setMostrarObservacionService(false);
                    }}
                    className="px-3 py-1.5 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardandoService}
                    className="neuro-btn-add px-4 py-1.5 rounded-xl text-white font-semibold cursor-pointer"
                  >
                    {guardandoService
                      ? "Guardando..."
                      : serviceEditando
                        ? "Guardar cambios"
                        : formService.tipo === "SERVICE"
                          ? "Guardar servicio"
                          : "Guardar reparación"}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                  <Wrench className="w-5 h-5 text-amber-600" />
                  Servicios y reparaciones ({servicesCamionMes.length})
                </h2>
              </div>

              {servicesCamionMes.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">
                  No hay registros para este camión o su cisterna en el período
                  seleccionado.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {servicesCamionMes.map((s) => {
                    const bloqueado = esServiceBloqueado(s);
                    const objReg = resolverObjetivoRegistro(s);
                    const provNombre =
                      s.proveedor_nombre ||
                      s.proveedor_nombre_libre ||
                      (s.proveedor_id
                        ? mapaProveedores.get(Number(s.proveedor_id))?.nombre
                        : null) ||
                      "Sin proveedor";

                    const montoRaw = s.importe_total ?? s.costo;
                    const costoValor =
                      montoRaw != null && montoRaw !== ""
                        ? formatearMoneda(montoRaw)
                        : null;

                    const obsVisible = String(s.observaciones || "")
                      .replace(/^\[Objetivo:[^\]]+\]\s*·?\s*/i, "")
                      .trim();

                    return (
                      <div
                        key={s.id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm hover:bg-slate-50/70 px-2 rounded-2xl transition"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                                objReg === "CISTERNA"
                                  ? "bg-cyan-100 text-cyan-800"
                                  : "bg-sky-100 text-sky-800"
                              }`}
                            >
                              {objReg === "CISTERNA" ? "CISTERNA" : "CAMIÓN"}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800">
                              {s.tipo}
                            </span>
                            <p className="font-bold text-slate-900">
                              {s.detalle}
                            </p>
                            {costoValor && (
                              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                {costoValor}
                              </span>
                            )}
                            {bloqueado && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                                <Lock className="w-3 h-3" />
                                Con OP / Pago
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500">
                            Fecha: <strong>{formatearFecha(s.fecha)}</strong>
                            {` · Proveedor: `}
                            <strong className="text-slate-700">
                              {provNombre}
                            </strong>
                            {s.kilometros
                              ? ` · KM: ${Number(s.kilometros).toLocaleString("es-AR")} km`
                              : ""}
                            {s.proximo_service_km
                              ? ` · Próx. servicio: ${Number(s.proximo_service_km).toLocaleString("es-AR")} km`
                              : ""}
                            {obsVisible ? ` · ${obsVisible}` : ""}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {bloqueado ? (
                            <span
                              title="Registrado con orden de pago: no se puede editar ni eliminar"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-semibold bg-slate-100 text-slate-500"
                            >
                              <Lock className="w-3.5 h-3.5" />
                              Bloqueado
                            </span>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  abrirFormularioMantenimiento(
                                    s.tipo,
                                    objReg,
                                    s,
                                  )
                                }
                                title="Editar registro"
                                className="p-2 rounded-xl text-slate-600 hover:bg-slate-200/70 cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleEliminarService(s)}
                                title="Eliminar registro"
                                className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Modal Alerta */}
      {alertaModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-3xl border border-amber-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-amber-50 border-b border-amber-100 flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
                <span>{alertaModal.titulo}</span>
              </div>
              <button
                type="button"
                onClick={() => setAlertaModal(null)}
                className="p-1 rounded-xl text-amber-800/70 hover:bg-amber-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-sm text-slate-700">
              <p>{alertaModal.mensaje}</p>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setAlertaModal(null)}
                  className="px-4 py-2 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
                >
                  Entendido
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Cargar Cisterna */}
      {modalCisternaOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-cyan-50/70">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Container className="w-4 h-4 text-cyan-700" />
                Cargar cisterna
              </h2>
              <button
                type="button"
                onClick={() => {
                  setModalCisternaOpen(false);
                  setListaCamionesCisternaOpen(false);
                }}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleGuardarCisterna}
              className="p-5 space-y-3.5 text-sm"
            >
              {errorCisterna && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {errorCisterna}
                </div>
              )}

              <div className="space-y-1.5 relative">
                <label className="block text-xs font-semibold text-slate-600">
                  Camión sin cisterna asignada *
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    disabled={camionesSinCisterna.length === 0}
                    value={filtroPatenteCamion}
                    onFocus={() => setListaCamionesCisternaOpen(true)}
                    onChange={(e) => {
                      setFiltroPatenteCamion(e.target.value);
                      setListaCamionesCisternaOpen(true);
                      setFormCisterna((prev) => ({ ...prev, camion_id: "" }));
                    }}
                    placeholder={
                      camionesSinCisterna.length === 0
                        ? "Todos los camiones ya tienen cisterna"
                        : "Escribí patente o modelo..."
                    }
                    className="w-full pl-8 pr-3 py-2 rounded-2xl bg-white border border-slate-200 font-semibold text-[16px] sm:text-sm disabled:bg-slate-100 disabled:text-slate-400"
                  />
                </div>

                {listaCamionesCisternaOpen &&
                  camionesSinCisterna.length > 0 && (
                    <div className="absolute left-0 right-0 mt-1 max-h-48 overflow-y-auto rounded-2xl bg-white border border-slate-200 shadow-lg z-30 divide-y divide-slate-100">
                      {camionesFiltradosCisterna.length === 0 ? (
                        <p className="px-3 py-2.5 text-xs text-slate-400">
                          Sin coincidencias entre camiones libres
                        </p>
                      ) : (
                        camionesFiltradosCisterna.map((cm) => (
                          <button
                            key={cm.id}
                            type="button"
                            onClick={() => {
                              setFormCisterna((prev) => ({
                                ...prev,
                                camion_id: String(cm.id),
                              }));
                              setFiltroPatenteCamion(
                                `${cm.patente} — ${cm.marca_modelo || "Sin modelo"}`,
                              );
                              setListaCamionesCisternaOpen(false);
                            }}
                            className="w-full text-left px-3 py-2 text-xs hover:bg-cyan-50 flex items-center justify-between cursor-pointer"
                          >
                            <span className="font-bold text-slate-800">
                              {cm.patente}
                            </span>
                            <span className="text-slate-500">
                              {cm.marca_modelo || "Sin modelo"}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Patente cisterna *
                  </label>
                  <input
                    type="text"
                    required
                    value={formCisterna.patente}
                    onChange={(e) =>
                      setFormCisterna((prev) => ({
                        ...prev,
                        patente: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 uppercase font-bold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Capacidad (litros) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={formCisterna.capacidad_litros}
                    onChange={(e) =>
                      setFormCisterna((prev) => ({
                        ...prev,
                        capacidad_litros: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Marca y modelo
                  </label>
                  <input
                    type="text"
                    value={formCisterna.marca_modelo}
                    onChange={(e) =>
                      setFormCisterna((prev) => ({
                        ...prev,
                        marca_modelo: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Año
                  </label>
                  <input
                    type="number"
                    value={formCisterna.anio}
                    onChange={(e) =>
                      setFormCisterna((prev) => ({
                        ...prev,
                        anio: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Venc. VTV cisterna (opcional)
                </label>
                <input
                  type="date"
                  value={formCisterna.vencimiento_vtv}
                  onChange={(e) =>
                    setFormCisterna((prev) => ({
                      ...prev,
                      vencimiento_vtv: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-[16px] sm:text-xs"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalCisternaOpen(false);
                    setListaCamionesCisternaOpen(false);
                  }}
                  className="px-4 py-2 rounded-2xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={
                    guardandoCisterna || camionesSinCisterna.length === 0
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl font-semibold bg-cyan-600 hover:bg-cyan-700 text-white disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {guardandoCisterna ? "Guardando..." : "Guardar cisterna"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Renovar Vencimiento (2 solapas: Camión / Cisterna - ambas VTV) */}
      {modalRenovarOpen && camionRenovarObjetivo && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-emerald-50/70">
              <h2 className="text-base font-bold text-slate-800">
                Vencimientos VTV ·{" "}
                {camionRenovarObjetivo.marca_modelo ||
                  camionRenovarObjetivo.patente}
              </h2>
              <button
                type="button"
                onClick={() => setModalRenovarOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleConfirmarRenovacion}
              className="p-5 space-y-3.5 text-sm"
            >
              {errorRenovacion && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {errorRenovacion}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100">
                {[
                  {
                    key: "VTV_CAMION",
                    label: "Camión",
                    disabled: false,
                    fecha: camionRenovarObjetivo.vencimiento_vtv,
                  },
                  {
                    key: "VTV_CISTERNA",
                    label: "Cisterna",
                    disabled: !tieneCisternaRenovar,
                    fecha:
                      cisternaRenovarObjetivo?.vencimiento_vtv ??
                      camionRenovarObjetivo.cisterna_vencimiento_vtv,
                  },
                ].map((tabDoc) => {
                  const active = formRenovar.tipo === tabDoc.key;
                  return (
                    <button
                      key={tabDoc.key}
                      type="button"
                      disabled={tabDoc.disabled}
                      title={
                        tabDoc.disabled
                          ? "Este camión no tiene cisterna asignada"
                          : `Renovar ${tabDoc.label}`
                      }
                      onClick={() => {
                        if (tabDoc.disabled) return;
                        setFormRenovar((prev) => ({
                          ...prev,
                          tipo: tabDoc.key,
                          nueva_fecha: tabDoc.fecha
                            ? String(tabDoc.fecha).slice(0, 10)
                            : "",
                        }));
                      }}
                      className={`py-2 rounded-xl text-xs font-bold transition ${
                        tabDoc.disabled
                          ? "text-slate-400 bg-slate-200/70 cursor-not-allowed opacity-60"
                          : active
                            ? "bg-emerald-600 text-white shadow-xs cursor-pointer"
                            : "text-slate-600 hover:text-slate-900 cursor-pointer"
                      }`}
                    >
                      {tabDoc.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nuevo vencimiento VTV *
                  </label>
                  <input
                    type="date"
                    required
                    value={formRenovar.nueva_fecha}
                    onChange={(e) =>
                      setFormRenovar((prev) => ({
                        ...prev,
                        nueva_fecha: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-[16px] sm:text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Fecha pago
                  </label>
                  <input
                    type="date"
                    value={formRenovar.fecha_pago}
                    onChange={(e) =>
                      setFormRenovar((prev) => ({
                        ...prev,
                        fecha_pago: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-[16px] sm:text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Importe abonado $
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0 si no genera pago"
                  value={formRenovar.importe}
                  onChange={(e) =>
                    setFormRenovar((prev) => ({
                      ...prev,
                      importe: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-[16px] sm:text-sm"
                />
              </div>

              <SelectorTresRadiosIva
                namePrefix="renovar"
                label="IVA de la renovación"
                importeTotal={formRenovar.importe}
                modo={formRenovar.ivaModo}
                customHabilitado={formRenovar.ivaCustomHabilitado}
                ivaPorcentaje={formRenovar.ivaPorcentaje}
                onChange={(next) =>
                  setFormRenovar((prev) => ({
                    ...prev,
                    ivaModo: next.modo,
                    ivaCustomHabilitado: next.customHabilitado,
                    ivaPorcentaje: next.ivaPorcentaje,
                  }))
                }
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Medio de pago
                  </label>
                  <select
                    value={formRenovar.metodo_pago}
                    onChange={(e) =>
                      setFormRenovar((prev) => ({
                        ...prev,
                        metodo_pago: e.target.value,
                        numero_referencia:
                          e.target.value === "ECHEQ"
                            ? prev.numero_referencia
                            : "",
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 bg-white text-[16px] sm:text-sm"
                  >
                    <option value="TRANSFERENCIA">TRANSFERENCIA</option>
                    <option value="ECHEQ">ECHEQ</option>
                    <option value="EFECTIVO">EFECTIVO</option>
                  </select>
                </div>

                {formRenovar.metodo_pago === "ECHEQ" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      N° de ECHEQ
                    </label>
                    <input
                      type="text"
                      placeholder="Ej. 00012345"
                      value={formRenovar.numero_referencia}
                      onChange={(e) =>
                        setFormRenovar((prev) => ({
                          ...prev,
                          numero_referencia: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-[16px] sm:text-sm"
                    />
                  </div>
                )}
              </div>

              <div>
                {!mostrarObservacionRenovar ? (
                  <BotonAgregarObservacion
                    onClick={() => setMostrarObservacionRenovar(true)}
                  />
                ) : (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-slate-600">
                        Observación
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setMostrarObservacionRenovar(false);
                          setFormRenovar((prev) => ({
                            ...prev,
                            observaciones: "",
                          }));
                        }}
                        className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        Ocultar
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder="Ej. Planta VTV..."
                      value={formRenovar.observaciones}
                      onChange={(e) =>
                        setFormRenovar((prev) => ({
                          ...prev,
                          observaciones: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-[16px] sm:text-sm"
                    />
                  </div>
                )}
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalRenovarOpen(false)}
                  className="px-4 py-2 rounded-2xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoRenovacion}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {guardandoRenovacion ? "Guardando..." : "Guardar y pagar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Registrar / Editar carga combustible */}
      {modalCombustibleOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-emerald-50/60">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Fuel className="w-4 h-4 text-emerald-700" />
                {consumoEditando
                  ? "Editar carga combustible"
                  : "Registrar carga combustible"}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setModalCombustibleOpen(false);
                  setConsumoEditando(null);
                }}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleCrearConsumoModal}
              className="p-5 space-y-3.5 text-xs sm:text-sm"
            >
              {errorCombustible && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {errorCombustible}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Camión *
                  </label>
                  <select
                    required
                    value={formCombustible.camion_id}
                    onChange={(e) =>
                      handleSeleccionarCamionCombustible(e.target.value)
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 bg-white font-semibold text-[16px] sm:text-sm"
                  >
                    <option value="">Seleccionar camión...</option>
                    {camionesActivos.map((cm) => (
                      <option key={cm.id} value={cm.id}>
                        {cm.marca_modelo || cm.patente}{" "}
                        {cm.marca_modelo ? `· ${cm.patente}` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Chofer (por defecto)
                  </label>
                  <select
                    value={formCombustible.chofer_id}
                    onChange={(e) =>
                      setFormCombustible({
                        ...formCombustible,
                        chofer_id: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 bg-white text-[16px] sm:text-sm"
                  >
                    <option value="">Sin chofer...</option>
                    {choferes.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.nombre} {ch.apellido || ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Cliente / estación
                  </label>
                  <select
                    disabled={formCombustible.estacion_modo === "OTRA"}
                    value={formCombustible.cliente_id}
                    onChange={(e) =>
                      handleSeleccionarClienteCombustible(e.target.value)
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 bg-white disabled:bg-slate-100 disabled:text-slate-400 text-[16px] sm:text-sm"
                  >
                    <option value="">Seleccionar cliente...</option>
                    {clientes.map((cl) => (
                      <option key={cl.id} value={cl.id}>
                        {cl.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Estación de servicio *
                  </label>
                  <select
                    required
                    value={
                      formCombustible.estacion_modo === "OTRA"
                        ? "__OTRA__"
                        : formCombustible.estacion_cliente_id
                    }
                    onChange={(e) =>
                      handleSeleccionarEstacionCombustible(e.target.value)
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 bg-white text-[16px] sm:text-sm"
                  >
                    <option value="">Seleccionar estación...</option>
                    {estacionesDisponiblesCombustible.map((est) => (
                      <option key={est.id} value={est.id}>
                        {est.nombre_estacion ||
                          est.ubicacion_nombre ||
                          `Estación #${est.id}`}
                        {est.localidad ? ` (${est.localidad})` : ""}
                      </option>
                    ))}
                    <option value="__OTRA__">Otra</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Fecha *
                  </label>
                  <input
                    type="date"
                    required
                    value={formCombustible.fecha}
                    onChange={(e) =>
                      setFormCombustible({
                        ...formCombustible,
                        fecha: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-[16px] sm:text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Litros *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={formCombustible.litros}
                    onChange={(e) =>
                      setFormCombustible({
                        ...formCombustible,
                        litros: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-[16px] sm:text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Importe ($) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    placeholder="0.00"
                    value={formCombustible.importe}
                    onChange={(e) =>
                      setFormCombustible({
                        ...formCombustible,
                        importe: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-[16px] sm:text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Kilómetros
                  </label>
                  <input
                    type="number"
                    value={formCombustible.kilometros}
                    onChange={(e) =>
                      setFormCombustible({
                        ...formCombustible,
                        kilometros: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-[16px] sm:text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  N° Remito
                </label>
                <input
                  type="text"
                  value={formCombustible.numero_remito}
                  onChange={(e) =>
                    setFormCombustible({
                      ...formCombustible,
                      numero_remito: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-[16px] sm:text-sm"
                />
              </div>

              {!mostrarObservacionCombustible ? (
                <div>
                  <BotonAgregarObservacion
                    onClick={() => setMostrarObservacionCombustible(true)}
                  />
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-slate-600">
                      Observación
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setMostrarObservacionCombustible(false);
                        setFormCombustible((prev) => ({
                          ...prev,
                          observaciones: "",
                        }));
                      }}
                      className="text-[11px] text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      Ocultar
                    </button>
                  </div>
                  <input
                    type="text"
                    value={formCombustible.observaciones}
                    onChange={(e) =>
                      setFormCombustible({
                        ...formCombustible,
                        observaciones: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-[16px] sm:text-sm"
                  />
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setModalCombustibleOpen(false);
                    setConsumoEditando(null);
                  }}
                  className="px-4 py-2 rounded-2xl text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoCombustible}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {guardandoCombustible ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Nuevo / Editar Camión y Cisterna (2 solapas) */}
      {modalCamionOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-xl rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                {tabEdicion === "CISTERNA" ? (
                  <Container className="w-4 h-4 text-cyan-700" />
                ) : (
                  <Truck className="w-4 h-4 text-sky-700" />
                )}
                {camionEditando
                  ? tabEdicion === "CISTERNA"
                    ? "Editar cisterna"
                    : "Editar camión"
                  : "Nuevo camión"}
              </h2>
              <button
                type="button"
                onClick={() => setModalCamionOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleGuardarEdicion} className="p-5 space-y-4">
              {errorCamion && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {errorCamion}
                </div>
              )}

              {camionEditando && (
                <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      setErrorCamion("");
                      setTabEdicion("CAMION");
                    }}
                    className={`py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                      tabEdicion === "CAMION"
                        ? "bg-sky-700 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Camión
                  </button>
                  <button
                    type="button"
                    disabled={!formEdicionCisterna?.id}
                    title={
                      !formEdicionCisterna?.id
                        ? "Este camión no tiene cisterna asignada"
                        : "Editar cisterna vinculada"
                    }
                    onClick={() => {
                      if (!formEdicionCisterna?.id) return;
                      setErrorCamion("");
                      setTabEdicion("CISTERNA");
                    }}
                    className={`py-2 rounded-xl text-xs font-bold transition ${
                      !formEdicionCisterna?.id
                        ? "text-slate-400 bg-slate-200/70 cursor-not-allowed opacity-60"
                        : tabEdicion === "CISTERNA"
                          ? "bg-cyan-700 text-white shadow-xs cursor-pointer"
                          : "text-slate-600 hover:text-slate-900 cursor-pointer"
                    }`}
                  >
                    Cisterna
                  </button>
                </div>
              )}

              {tabEdicion === "CISTERNA" && camionEditando ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Patente cisterna *
                      </label>
                      <input
                        type="text"
                        required
                        value={formEdicionCisterna.patente}
                        onChange={(e) =>
                          setFormEdicionCisterna((prev) => ({
                            ...prev,
                            patente: e.target.value,
                          }))
                        }
                        className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-[16px] sm:text-sm uppercase font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Capacidad (litros) *
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="1"
                        required
                        value={formEdicionCisterna.capacidad_litros}
                        onChange={(e) =>
                          setFormEdicionCisterna((prev) => ({
                            ...prev,
                            capacidad_litros: e.target.value,
                          }))
                        }
                        className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-[16px] sm:text-sm font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Marca y modelo
                      </label>
                      <input
                        type="text"
                        value={formEdicionCisterna.marca_modelo}
                        onChange={(e) =>
                          setFormEdicionCisterna((prev) => ({
                            ...prev,
                            marca_modelo: e.target.value,
                          }))
                        }
                        className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-[16px] sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Año
                      </label>
                      <input
                        type="number"
                        value={formEdicionCisterna.anio}
                        onChange={(e) =>
                          setFormEdicionCisterna((prev) => ({
                            ...prev,
                            anio: e.target.value,
                          }))
                        }
                        className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-[16px] sm:text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Venc. VTV cisterna
                    </label>
                    <input
                      type="date"
                      value={formEdicionCisterna.vencimiento_vtv}
                      onChange={(e) =>
                        setFormEdicionCisterna((prev) => ({
                          ...prev,
                          vencimiento_vtv: e.target.value,
                        }))
                      }
                      className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-[16px] sm:text-xs"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Patente *
                      </label>
                      <input
                        type="text"
                        required
                        value={formCamion.patente}
                        onChange={(e) =>
                          setFormCamion({
                            ...formCamion,
                            patente: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-[16px] sm:text-sm uppercase font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Marca y modelo
                      </label>
                      <input
                        type="text"
                        value={formCamion.marca_modelo}
                        onChange={(e) =>
                          setFormCamion({
                            ...formCamion,
                            marca_modelo: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-[16px] sm:text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Año
                      </label>
                      <input
                        type="number"
                        value={formCamion.anio}
                        onChange={(e) =>
                          setFormCamion({ ...formCamion, anio: e.target.value })
                        }
                        className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-[16px] sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Venc. VTV
                      </label>
                      <input
                        type="date"
                        value={formCamion.vencimiento_vtv}
                        onChange={(e) =>
                          setFormCamion({
                            ...formCamion,
                            vencimiento_vtv: e.target.value,
                          })
                        }
                        className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-[16px] sm:text-xs"
                      />
                    </div>
                  </div>
                </>
              )}

              <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                {camionEditando && tabEdicion === "CAMION" ? (
                  <button
                    type="button"
                    onClick={() => handleCambiarEstadoCamion(camionEditando, 0)}
                    className="px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 cursor-pointer"
                  >
                    Dejar inactivo
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalCamionOpen(false)}
                    className="px-4 py-2 rounded-2xl text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardandoCamion}
                    className="neuro-btn-add inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    {guardandoCamion ? "Guardando..." : "Guardar"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
