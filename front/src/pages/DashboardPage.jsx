import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import BuscadorProveedor from "../components/BuscadorProveedor";
import {
  Fuel,
  AlertTriangle,
  Wallet,
  PlusCircle,
  ArrowRight,
  ShieldCheck,
  Truck,
  Sparkles,
  X,
  Save,
  UserCheck,
  Wrench,
  MessageSquarePlus,
  CheckCircle2,
  Search,
} from "lucide-react";
import { apiRequest } from "../api/client";

function hoyISO() {
  return new Date().toISOString().slice(0, 10);
}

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
  if (!fecha) return "Sin fecha";
  const d = parseFechaLocal(fecha);
  if (!d) return String(fecha).slice(0, 10);
  return d.toLocaleDateString("es-AR");
}

function formatearMoneda(valor) {
  return Number(valor || 0).toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 0,
  });
}

function calcularDesgloseIva(
  valorIngresado,
  condicionIva,
  porcentajeOtro = "",
) {
  const monto = Math.max(0, Number(valorIngresado) || 0);
  if (condicionIva === "INCLUYE_21") {
    const neto = Number((monto / 1.21).toFixed(2));
    const iva = Number((monto - neto).toFixed(2));
    return {
      importe_neto: neto,
      iva_monto: iva,
      importe_total: Number(monto.toFixed(2)),
      computa_iva: 1,
      iva_porcentaje: 21,
    };
  }
  if (condicionIva === "INCLUYE_OTRO") {
    const pct = Math.max(0, Number(porcentajeOtro) || 0);
    const divisor = 1 + pct / 100;
    const neto = divisor > 0 ? Number((monto / divisor).toFixed(2)) : monto;
    const iva = Number((monto - neto).toFixed(2));
    return {
      importe_neto: neto,
      iva_monto: iva,
      importe_total: Number(monto.toFixed(2)),
      computa_iva: pct > 0 ? 1 : 0,
      iva_porcentaje: pct,
    };
  }
  return {
    importe_neto: Number(monto.toFixed(2)),
    iva_monto: 0,
    importe_total: Number(monto.toFixed(2)),
    computa_iva: 0,
    iva_porcentaje: 0,
  };
}

function evaluarVencimiento(fecha) {
  if (!fecha) {
    return {
      estado: "none",
      texto: "Sin fecha",
      titila: false,
      textClass: "text-slate-500",
      dias: null,
    };
  }

  const fechaObj = parseFechaLocal(fecha);
  if (!fechaObj) {
    return {
      estado: "none",
      texto: String(fecha).slice(0, 10),
      titila: false,
      textClass: "text-slate-500",
      dias: null,
    };
  }

  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  fechaObj.setHours(0, 0, 0, 0);

  const dias = Math.ceil((fechaObj - hoy) / (1000 * 60 * 60 * 24));

  if (dias < 0) {
    return {
      estado: "vencido",
      texto: `Vencido (${formatearFecha(fecha)})`,
      titila: true,
      textClass: "text-rose-700 font-extrabold",
      dias,
    };
  }

  if (dias <= 30) {
    return {
      estado: "proximo",
      texto: `En ${dias}d (${formatearFecha(fecha)})`,
      titila: true,
      textClass: "text-amber-800 font-extrabold",
      dias,
    };
  }

  return {
    estado: "ok",
    texto: formatearFecha(fecha),
    titila: false,
    textClass: "text-emerald-700 font-semibold",
    dias,
  };
}

function PuntoAlerta({ titila, estado }) {
  if (titila) {
    const pingColor = estado === "vencido" ? "bg-rose-500" : "bg-amber-400";
    const coreColor = estado === "vencido" ? "bg-rose-600" : "bg-amber-500";
    return (
      <span className="relative flex h-2.5 w-2.5 shrink-0">
        <span
          className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-80 ${pingColor}`}
        />
        <span
          className={`relative inline-flex rounded-full h-2.5 w-2.5 ${coreColor}`}
        />
      </span>
    );
  }

  const color =
    estado === "vencido"
      ? "bg-rose-600"
      : estado === "proximo"
        ? "bg-amber-500"
        : estado === "ok"
          ? "bg-emerald-500"
          : "bg-slate-300";

  return <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${color}`} />;
}

function etiquetaUnidad(unidad) {
  if (!unidad) return "";
  const patente = unidad.patente || unidad.dominio || `#${unidad.id}`;
  return unidad.marca_modelo ? `${unidad.marca_modelo} (${patente})` : patente;
}

function nombreCompletoChofer(ch) {
  return (
    `${ch?.nombre || ""} ${ch?.apellido || ""}`.trim() || `Chofer #${ch?.id}`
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

function crearFormChoferInicial(choferId = "") {
  return {
    chofer_id: choferId ? String(choferId) : "",
    tipo: "ADELANTO",
    fecha: hoyISO(),
    monto: "",
    dias: "",
    periodo: mesActualISO(),
    observaciones: "",
  };
}

function crearFormMantenimientoInicial(
  unidadId = "",
  tipo = "SERVICE",
  objetivo = "CAMION",
) {
  return {
    objetivo, // "CAMION" | "CISTERNA"
    camion_id: objetivo === "CAMION" && unidadId ? String(unidadId) : "",
    cisterna_id: objetivo === "CISTERNA" && unidadId ? String(unidadId) : "",
    tipo,
    fecha: hoyISO(),
    proveedor_modo: "CATALOGO",
    proveedor_id: "",
    proveedor_nombre_libre: "",
    kilometros: "",
    proximo_service_km: "",
    detalle: "",
    costo: "",
    condicion_iva: "INCLUYE_21",
    iva_porcentaje_otro: "",
    observaciones: "",
  };
}

export default function DashboardPage() {
  const navigate = useNavigate();

  const [camiones, setCamiones] = useState([]);
  const [cisternas, setCisternas] = useState([]);
  const [choferes, setChoferes] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [estaciones, setEstaciones] = useState([]);
  const [proveedores, setProveedores] = useState([]);
  const [services, setServices] = useState([]);
  const [comprasGastos, setComprasGastos] = useState([]);
  const [ordenesPago, setOrdenesPago] = useState([]);
  const [viajes, setViajes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [avisoOk, setAvisoOk] = useState("");

  // Modal Cargar Combustible
  const [modalCombustibleOpen, setModalCombustibleOpen] = useState(false);
  const [formCombustible, setFormCombustible] = useState(() =>
    crearFormCombustibleInicial(),
  );
  const [mostrarObsCombustible, setMostrarObsCombustible] = useState(false);
  const [guardandoCombustible, setGuardandoCombustible] = useState(false);
  const [errorCombustible, setErrorCombustible] = useState("");

  // Modal Service / Mantenimiento rápido
  const [modalMantOpen, setModalMantOpen] = useState(false);
  const [formMant, setFormMant] = useState(() =>
    crearFormMantenimientoInicial(),
  );
  const [mostrarObsMant, setMostrarObsMant] = useState(false);
  const [guardandoMant, setGuardandoMant] = useState(false);
  const [errorMant, setErrorMant] = useState("");

  // Modal Choferes + Buscador predictivo
  const [modalChoferOpen, setModalChoferOpen] = useState(false);
  const [formChofer, setFormChofer] = useState(() => crearFormChoferInicial());
  const [busquedaChofer, setBusquedaChofer] = useState("");
  const [mostrarListaChoferes, setMostrarListaChoferes] = useState(false);
  const [mostrarObsChofer, setMostrarObsChofer] = useState(false);
  const [guardandoChofer, setGuardandoChofer] = useState(false);
  const [errorChofer, setErrorChofer] = useState("");
  const choferDropdownRef = useRef(null);

  // Modal Pago / Renovación exclusiva de alerta (VTV Camiones / VTV Cisterna)
  const [modalAlertaOpen, setModalAlertaOpen] = useState(false);
  const [alertaTipo, setAlertaTipo] = useState("VTV_CAMION");
  const [alertaCandidatos, setAlertaCandidatos] = useState([]);
  const [formAlerta, setFormAlerta] = useState({
    unidad_id: "",
    nueva_fecha: "",
    fecha_pago: hoyISO(),
    importe: "",
    metodo_pago: "TRANSFERENCIA",
    numero_referencia: "",
    observaciones: "",
  });
  const [mostrarObsAlerta, setMostrarObsAlerta] = useState(false);
  const [guardandoAlerta, setGuardandoAlerta] = useState(false);
  const [errorAlerta, setErrorAlerta] = useState("");

  const cargarDatos = async () => {
    setLoading(true);
    setError("");
    try {
      const [cms, cists, chs, clis, ests, provs, srvs, compras, ordenes, vjs] =
        await Promise.all([
          apiRequest("/flota/camiones").catch(() => []),
          apiRequest("/flota/cisternas").catch(() => []),
          apiRequest("/flota/choferes").catch(() => []),
          apiRequest("/catalogos/clientes").catch(() => []),
          apiRequest("/catalogos/estaciones-cliente").catch(() => []),
          apiRequest("/catalogos/proveedores").catch(() => []),
          apiRequest("/flota/services").catch(() => []),
          apiRequest("/finanzas/compras-gastos").catch(() => []),
          apiRequest("/finanzas/ordenes-pago").catch(() => []),
          apiRequest("/viajes").catch(() => []),
        ]);
      setCamiones(Array.isArray(cms) ? cms : []);
      setCisternas(Array.isArray(cists) ? cists : []);
      setChoferes(Array.isArray(chs) ? chs : []);
      setClientes(Array.isArray(clis) ? clis : []);
      setEstaciones(Array.isArray(ests) ? ests : []);
      setProveedores(Array.isArray(provs) ? provs : []);
      setServices(Array.isArray(srvs) ? srvs : []);
      setComprasGastos(Array.isArray(compras) ? compras : []);
      setOrdenesPago(Array.isArray(ordenes) ? ordenes : []);
      setViajes(Array.isArray(vjs) ? vjs : []);
    } catch (err) {
      setError(err.message || "No se pudieron cargar los datos del panel");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarDatos();
  }, []);

  useEffect(() => {
    if (!mostrarListaChoferes) return;
    const onClickFuera = (e) => {
      if (
        choferDropdownRef.current &&
        !choferDropdownRef.current.contains(e.target)
      ) {
        setMostrarListaChoferes(false);
      }
    };
    document.addEventListener("mousedown", onClickFuera);
    return () => document.removeEventListener("mousedown", onClickFuera);
  }, [mostrarListaChoferes]);

  const camionesActivos = useMemo(
    () =>
      camiones.filter((c) => {
        if (Number(c.activo ?? 1) !== 1) return false;
        const tipo = String(c.tipo || c.categoria || "").toUpperCase();
        return !tipo.includes("CISTERNA");
      }),
    [camiones],
  );

  const cisternasActivas = useMemo(() => {
    const desdeEndpoint = cisternas.filter((c) => Number(c.activo ?? 1) === 1);
    if (desdeEndpoint.length > 0) return desdeEndpoint;
    return camiones.filter((c) => {
      if (Number(c.activo ?? 1) !== 1) return false;
      const tipo = String(c.tipo || c.categoria || "").toUpperCase();
      return tipo.includes("CISTERNA");
    });
  }, [cisternas, camiones]);

  const choferesActivosOrdenados = useMemo(
    () =>
      choferes
        .filter((c) => Number(c.activo ?? 1) === 1)
        .sort((a, b) =>
          nombreCompletoChofer(a).localeCompare(nombreCompletoChofer(b), "es", {
            sensitivity: "base",
          }),
        ),
    [choferes],
  );

  const choferesFiltrados = useMemo(() => {
    const q = busquedaChofer.trim().toLowerCase();
    if (!q) return choferesActivosOrdenados;
    return choferesActivosOrdenados.filter((ch) =>
      nombreCompletoChofer(ch).toLowerCase().includes(q),
    );
  }, [choferesActivosOrdenados, busquedaChofer]);

  const choferHabitualPorCamion = useMemo(() => {
    const mapa = new Map();
    for (const ch of choferesActivosOrdenados) {
      if (ch.camion_habitual_id && !mapa.has(Number(ch.camion_habitual_id))) {
        mapa.set(Number(ch.camion_habitual_id), Number(ch.id));
      }
    }
    return mapa;
  }, [choferesActivosOrdenados]);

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

  const proveedoresServicio = useMemo(
    () =>
      proveedores
        .filter(
          (p) =>
            Number(p.activo ?? 1) === 1 &&
            p.cliente_id == null &&
            String(p.rubro || "").toUpperCase() !== "ESTACION_SERVICIO",
        )
        .sort((a, b) =>
          String(a.nombre || "").localeCompare(String(b.nombre || ""), "es", {
            sensitivity: "base",
          }),
        ),
    [proveedores],
  );

  const desgloseIvaMant = useMemo(
    () =>
      calcularDesgloseIva(
        formMant.costo,
        formMant.condicion_iva,
        formMant.iva_porcentaje_otro,
      ),
    [formMant.costo, formMant.condicion_iva, formMant.iva_porcentaje_otro],
  );

  // Alerta de pagos pendientes con proveedores
  const alertaProveedores = useMemo(() => {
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

    const pendientesPorProv = new Map();

    for (const s of services) {
      if (s.proveedor_id == null) continue;
      const costo = Number(s.importe_total ?? s.costo ?? 0);
      const pagado =
        porService.get(Number(s.id)) ?? Number(s.monto_pagado || 0);
      const pend = Math.max(0, costo - pagado);
      if (pend > 0.01) {
        const id = Number(s.proveedor_id);
        pendientesPorProv.set(id, (pendientesPorProv.get(id) || 0) + pend);
      }
    }

    for (const cg of comprasGastos) {
      if (cg.proveedor_id == null) continue;
      const total = Number(cg.importe_total || 0);
      const pagado = porCompra.get(Number(cg.id)) || 0;
      if (
        pagado <= 0.01 &&
        String(cg.estado_pago || "").toUpperCase() === "PAGADA"
      ) {
        continue;
      }
      const pend = Math.max(0, total - pagado);
      if (pend > 0.01) {
        const id = Number(cg.proveedor_id);
        pendientesPorProv.set(id, (pendientesPorProv.get(id) || 0) + pend);
      }
    }

    let totalPendiente = 0;
    for (const monto of pendientesPorProv.values()) {
      totalPendiente += monto;
    }

    return {
      cantidadProveedores: pendientesPorProv.size,
      totalPendiente: Number(totalPendiente.toFixed(2)),
      hayPendientes: totalPendiente > 0.01,
    };
  }, [services, comprasGastos, ordenesPago]);

  const alertasVtv = useMemo(() => {
    const buildGrupo = (unidades, esCisterna) => {
      const enAlerta = [];
      let hayVencido = false;
      let hayProximo = false;

      for (const u of unidades) {
        const fechaRaw = u.vencimiento_vtv ?? u.vtv_vencimiento ?? null;
        const ev = evaluarVencimiento(fechaRaw);
        if (ev.estado === "vencido") hayVencido = true;
        if (ev.estado === "proximo") hayProximo = true;
        if (ev.estado === "vencido" || ev.estado === "proximo") {
          enAlerta.push({
            id: u.id,
            patente: u.patente || u.dominio || `#${u.id}`,
            esCisterna,
            fechaActual: fechaRaw ? String(fechaRaw).slice(0, 10) : "",
            ...ev,
          });
        }
      }

      const estado = hayVencido ? "vencido" : hayProximo ? "proximo" : "ok";
      return {
        items: enAlerta,
        titila: hayVencido || hayProximo,
        estado,
        puedePagar: enAlerta.length > 0,
      };
    };

    return {
      camiones: buildGrupo(camionesActivos, false),
      cisternas: buildGrupo(cisternasActivas, true),
    };
  }, [camionesActivos, cisternasActivas]);

  const alertasLicencias = useMemo(() => {
    const items = [];
    for (const ch of choferesActivosOrdenados) {
      const ev = evaluarVencimiento(ch.vencimiento_licencia);
      if (ev.estado === "vencido" || ev.estado === "proximo") {
        items.push({
          id: ch.id,
          nombre: nombreCompletoChofer(ch),
          ...ev,
        });
      }
    }
    return {
      items,
      titila: items.some((i) => i.titila),
      estado: items.some((i) => i.estado === "vencido")
        ? "vencido"
        : items.some((i) => i.estado === "proximo")
          ? "proximo"
          : "ok",
    };
  }, [choferesActivosOrdenados]);

  const viajesActivosYProgramados = useMemo(() => {
    return viajes
      .filter((v) => {
        const st = String(v.estado || "").toUpperCase();
        return st === "PROGRAMADO" || st === "EN_PROCESO";
      })
      .sort((a, b) => {
        const prioA = String(a.estado).toUpperCase() === "PROGRAMADO" ? 0 : 1;
        const prioB = String(b.estado).toUpperCase() === "PROGRAMADO" ? 0 : 1;
        if (prioA !== prioB) return prioA - prioB;
        return Number(a.id || 0) - Number(b.id || 0);
      });
  }, [viajes]);

  const abrirModalCombustible = () => {
    const primerCamion = camionesActivos[0] || null;
    const camionIdDefecto = primerCamion ? String(primerCamion.id) : "";
    const choferIdDefecto = primerCamion
      ? choferHabitualPorCamion.get(Number(primerCamion.id)) || ""
      : "";

    setFormCombustible(
      crearFormCombustibleInicial(camionIdDefecto, choferIdDefecto),
    );
    setMostrarObsCombustible(false);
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

    const obsUsuario = mostrarObsCombustible
      ? formCombustible.observaciones.trim()
      : "";
    const obsFinal = esOtraEstacion
      ? ["Estación: Otra", obsUsuario].filter(Boolean).join(" · ")
      : obsUsuario || null;

    setGuardandoCombustible(true);
    try {
      await apiRequest("/flota/consumos", {
        method: "POST",
        body: JSON.stringify({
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
        }),
      });

      setModalCombustibleOpen(false);
      await cargarDatos();
    } catch (err) {
      setErrorCombustible(
        err.message || "No se pudo registrar la carga de combustible",
      );
    } finally {
      setGuardandoCombustible(false);
    }
  };

  const abrirModalMantenimiento = () => {
    const primerCamion = camionesActivos[0] || null;
    setFormMant(
      crearFormMantenimientoInicial(
        primerCamion ? String(primerCamion.id) : "",
        "SERVICE",
        "CAMION",
      ),
    );
    setMostrarObsMant(false);
    setErrorMant("");
    setModalMantOpen(true);
  };

  const handleCambiarObjetivoMant = (nuevoObjetivo) => {
    setFormMant((prev) => {
      if (nuevoObjetivo === "CAMION") {
        const defecto =
          prev.camion_id ||
          (camionesActivos[0] ? String(camionesActivos[0].id) : "");
        return { ...prev, objetivo: "CAMION", camion_id: defecto };
      }
      const defecto =
        prev.cisterna_id ||
        (cisternasActivas[0] ? String(cisternasActivas[0].id) : "");
      return { ...prev, objetivo: "CISTERNA", cisterna_id: defecto };
    });
  };

  const handleGuardarMantenimiento = async (e) => {
    e.preventDefault();
    setErrorMant("");

    const esCisterna = formMant.objetivo === "CISTERNA";
    const unidadId = esCisterna ? formMant.cisterna_id : formMant.camion_id;

    if (!unidadId) {
      setErrorMant(
        esCisterna ? "Seleccioná una cisterna" : "Seleccioná un camión",
      );
      return;
    }

    if (
      formMant.condicion_iva === "INCLUYE_OTRO" &&
      (formMant.iva_porcentaje_otro === "" ||
        Number(formMant.iva_porcentaje_otro) < 0)
    ) {
      setErrorMant("Ingresá un porcentaje de IVA válido");
      return;
    }

    setGuardandoMant(true);
    try {
      const esOtro = formMant.proveedor_modo === "OTRO";
      const esService = formMant.tipo === "SERVICE";
      const desglose = calcularDesgloseIva(
        formMant.costo,
        formMant.condicion_iva,
        formMant.iva_porcentaje_otro,
      );

      const creado = await apiRequest("/flota/services", {
        method: "POST",
        body: JSON.stringify({
          objetivo: esCisterna ? "CISTERNA" : "CAMION",
          camion_id: esCisterna ? null : Number(formMant.camion_id),
          cisterna_id: esCisterna ? Number(formMant.cisterna_id) : null,
          tipo: formMant.tipo,
          fecha: formMant.fecha || hoyISO(),
          proveedor_id:
            !esOtro && formMant.proveedor_id
              ? Number(formMant.proveedor_id)
              : null,
          proveedor_nombre_libre: esOtro
            ? formMant.proveedor_nombre_libre.trim() || null
            : null,
          kilometros:
            !esCisterna && esService && formMant.kilometros
              ? Number(formMant.kilometros)
              : null,
          proximo_service_km:
            !esCisterna && esService && formMant.proximo_service_km
              ? Number(formMant.proximo_service_km)
              : null,
          detalle: formMant.detalle.trim(),
          costo: desglose.importe_total,
          importe_neto: desglose.importe_neto,
          iva_monto: desglose.iva_monto,
          importe_total: desglose.importe_total,
          computa_iva: desglose.computa_iva,
          iva_porcentaje: desglose.iva_porcentaje,
          tipo_iva: formMant.condicion_iva,
          observaciones: mostrarObsMant
            ? formMant.observaciones.trim() || null
            : null,
        }),
      });

      if (creado?.proveedor_creado?.id) {
        const provsActualizados = await apiRequest(
          "/catalogos/proveedores",
        ).catch(() => null);
        if (Array.isArray(provsActualizados)) {
          setProveedores(provsActualizados);
        }
      }

      setModalMantOpen(false);
      setAvisoOk(
        esService
          ? `Service de ${esCisterna ? "cisterna" : "camión"} registrado correctamente.`
          : `Mantenimiento / reparación de ${esCisterna ? "cisterna" : "camión"} registrado correctamente.`,
      );
      await cargarDatos();
    } catch (err) {
      setErrorMant(err.message || "No se pudo guardar el registro");
    } finally {
      setGuardandoMant(false);
    }
  };

  const abrirModalChofer = () => {
    setFormChofer(crearFormChoferInicial(""));
    setBusquedaChofer("");
    setMostrarListaChoferes(false);
    setMostrarObsChofer(false);
    setErrorChofer("");
    setModalChoferOpen(true);
  };

  const handleGuardarChofer = async (e) => {
    e.preventDefault();
    setErrorChofer("");
    if (!formChofer.chofer_id) {
      setErrorChofer("Seleccioná un chofer del buscador");
      return;
    }

    setGuardandoChofer(true);
    try {
      const obsPartes = [];
      if (formChofer.tipo === "SUELDO" && formChofer.periodo) {
        obsPartes.push(`Período ${formChofer.periodo}`);
      }
      if (mostrarObsChofer && formChofer.observaciones.trim()) {
        obsPartes.push(formChofer.observaciones.trim());
      }

      await apiRequest(`/flota/choferes/${formChofer.chofer_id}/novedades`, {
        method: "POST",
        body: JSON.stringify({
          fecha: formChofer.fecha || hoyISO(),
          tipo: formChofer.tipo,
          monto: Number(formChofer.monto || 0),
          dias:
            formChofer.tipo === "VIATICO" && formChofer.dias
              ? Number(formChofer.dias)
              : 0,
          observaciones: obsPartes.length ? obsPartes.join(" · ") : null,
        }),
      });

      setModalChoferOpen(false);
      setAvisoOk(
        `${formChofer.tipo === "ADELANTO" ? "Adelanto" : formChofer.tipo === "VIATICO" ? "Viático" : "Sueldo"} registrado correctamente.`,
      );
    } catch (err) {
      setErrorChofer(err.message || "No se pudo guardar el movimiento");
    } finally {
      setGuardandoChofer(false);
    }
  };

  const abrirModalAlerta = (tipo, grupo) => {
    if (!grupo?.puedePagar || grupo.items.length === 0) return;
    const primero = grupo.items[0];
    setAlertaTipo(tipo);
    setAlertaCandidatos(grupo.items);
    setFormAlerta({
      unidad_id: String(primero.id),
      nueva_fecha: primero.fechaActual || "",
      fecha_pago: hoyISO(),
      importe: "",
      metodo_pago: "TRANSFERENCIA",
      numero_referencia: "",
      observaciones: "",
    });
    setMostrarObsAlerta(false);
    setErrorAlerta("");
    setModalAlertaOpen(true);
  };

  const handleConfirmarPagoAlerta = async (e) => {
    e.preventDefault();
    if (!formAlerta.unidad_id) return;
    setErrorAlerta("");
    setGuardandoAlerta(true);

    const esCisterna = alertaTipo === "VTV_CISTERNA";

    try {
      const importeNum =
        formAlerta.importe !== "" ? Number(formAlerta.importe) : 0;

      const endpoint = esCisterna
        ? `/flota/cisternas/${formAlerta.unidad_id}/renovar-vencimiento`
        : `/flota/camiones/${formAlerta.unidad_id}/renovar-vencimiento`;

      const resp = await apiRequest(endpoint, {
        method: "POST",
        body: JSON.stringify({
          tipo: "VTV",
          objetivo: esCisterna ? "CISTERNA" : "CAMION",
          nueva_fecha: formAlerta.nueva_fecha,
          fecha_pago: formAlerta.fecha_pago || hoyISO(),
          importe: importeNum,
          metodo_pago: formAlerta.metodo_pago,
          numero_referencia:
            formAlerta.metodo_pago === "ECHEQ"
              ? formAlerta.numero_referencia.trim() || null
              : null,
          observaciones: mostrarObsAlerta
            ? formAlerta.observaciones.trim() || null
            : null,
        }),
      });

      if (esCisterna && resp?.cisterna) {
        setCisternas((prev) =>
          prev.map((c) =>
            Number(c.id) === Number(resp.cisterna.id) ? resp.cisterna : c,
          ),
        );
      } else if (!esCisterna && resp?.camion) {
        setCamiones((prev) =>
          prev.map((c) =>
            Number(c.id) === Number(resp.camion.id) ? resp.camion : c,
          ),
        );
      } else {
        await cargarDatos();
      }

      setModalAlertaOpen(false);
      setAvisoOk(
        `${esCisterna ? "VTV Cisterna" : "VTV Camiones"} actualizada y ${importeNum > 0 ? "registrada como PAGADA." : "sin movimiento de caja."}`,
      );
    } catch (err) {
      setErrorAlerta(err.message || "No se pudo registrar el pago");
    } finally {
      setGuardandoAlerta(false);
    }
  };

  const irAFinanzasModal = (abrirModal) => {
    navigate("/finanzas", { state: { abrirModal } });
  };

  return (
    <div className="space-y-5">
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
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 auto-rows-min">
        {/* Bento 1: Control de flota y logística */}
        <div className="group relative overflow-hidden md:col-span-2 xl:col-span-3 rounded-3xl bg-gradient-to-br from-sky-600 via-blue-600 to-indigo-700 text-white p-6 sm:p-7 shadow-[0_14px_30px_rgba(2,132,199,0.28)] flex flex-col justify-between gap-6 transition-all duration-300 hover:shadow-[0_18px_36px_rgba(2,132,199,0.36)]">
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
              to={{
                pathname: "/viajes",
                search: "?nuevo=1",
                state: { abrirNuevoViaje: true, modo: "nuevo" },
              }}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white text-sky-800 hover:bg-sky-50 font-bold text-sm shadow-lg shadow-sky-950/20 hover:-translate-y-0.5 active:scale-95 transition-all duration-200"
            >
              <PlusCircle className="w-4 h-4 text-sky-600" />
              Planificar viaje
            </Link>

            <button
              type="button"
              onClick={abrirModalCombustible}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-sm shadow-md hover:-translate-y-0.5 active:scale-95 transition-all duration-200 cursor-pointer"
            >
              <Fuel className="w-4 h-4" />
              Cargar combustible
            </button>

            <button
              type="button"
              onClick={abrirModalMantenimiento}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm shadow-md hover:-translate-y-0.5 active:scale-95 transition-all duration-200 cursor-pointer"
            >
              <Wrench className="w-4 h-4" />
              Service y mantenimiento
            </button>
          </div>
        </div>

        {/* Bento 2: Vencimientos y Alertas */}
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
              <button
                type="button"
                disabled={!alertasVtv.camiones.puedePagar}
                onClick={() =>
                  abrirModalAlerta("VTV_CAMION", alertasVtv.camiones)
                }
                className={`w-full text-left p-3 rounded-2xl bg-white/95 border shadow-2xs space-y-1 transition ${
                  alertasVtv.camiones.puedePagar
                    ? "border-amber-300 hover:bg-amber-50/60 cursor-pointer"
                    : "border-emerald-200/80 cursor-default"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-800">
                      VTV Camiones ({alertasVtv.camiones.items.length})
                    </span>
                  </div>
                  <PuntoAlerta
                    titila={alertasVtv.camiones.titila}
                    estado={alertasVtv.camiones.estado}
                  />
                </div>
                {alertasVtv.camiones.items.length > 0 ? (
                  <div className="pl-6 space-y-0.5 text-[11px]">
                    {alertasVtv.camiones.items.map((item) => (
                      <p key={item.id} className={item.textClass}>
                        {item.patente}: {item.texto}
                      </p>
                    ))}
                  </div>
                ) : (
                  <p className="pl-6 text-[11px] text-emerald-700 font-semibold">
                    Todo al día
                  </p>
                )}
              </button>

              <button
                type="button"
                disabled={!alertasVtv.cisternas.puedePagar}
                onClick={() =>
                  abrirModalAlerta("VTV_CISTERNA", alertasVtv.cisternas)
                }
                className={`w-full text-left p-3 rounded-2xl bg-white/95 border shadow-2xs space-y-1 transition ${
                  alertasVtv.cisternas.puedePagar
                    ? "border-amber-300 hover:bg-amber-50/60 cursor-pointer"
                    : "border-emerald-200/80 cursor-default"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-800">
                      VTV Cisterna ({alertasVtv.cisternas.items.length})
                    </span>
                  </div>
                  <PuntoAlerta
                    titila={alertasVtv.cisternas.titila}
                    estado={alertasVtv.cisternas.estado}
                  />
                </div>
                {alertasVtv.cisternas.items.length > 0 ? (
                  <div className="pl-6 space-y-0.5 text-[11px]">
                    {alertasVtv.cisternas.items.map((item) => (
                      <p key={item.id} className={item.textClass}>
                        {item.patente}: {item.texto}
                      </p>
                    ))}
                  </div>
                ) : (
                  <p className="pl-6 text-[11px] text-emerald-700 font-semibold">
                    Todo al día
                  </p>
                )}
              </button>

              <div className="p-3 rounded-2xl bg-white/95 border border-amber-200/80 shadow-2xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-amber-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-800">
                      Licencia de conducir de choferes (
                      {alertasLicencias.items.length})
                    </span>
                  </div>
                  <PuntoAlerta
                    titila={alertasLicencias.titila}
                    estado={alertasLicencias.estado}
                  />
                </div>
                {alertasLicencias.items.length > 0 ? (
                  <div className="pl-6 space-y-0.5 text-[11px]">
                    {alertasLicencias.items.map((item) => (
                      <p key={item.id} className={item.textClass}>
                        {item.nombre}: {item.texto}
                      </p>
                    ))}
                  </div>
                ) : (
                  <p className="pl-6 text-[11px] text-emerald-700 font-semibold">
                    Todo al día
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Bento 3: Cargar nueva orden de pago -> Finanzas */}
        <button
          type="button"
          onClick={() => irAFinanzasModal("NuevaOrdenPago")}
          className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-cyan-500 via-sky-600 to-blue-700 text-white p-5 flex flex-col justify-between text-left shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-sky-500/25 cursor-pointer"
        >
          <div className="flex items-center justify-between w-full">
            <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
              <PlusCircle className="w-5 h-5 text-white" />
            </div>
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/20 text-white">
              Finanzas
            </span>
          </div>

          <div className="mt-6 w-full">
            <p className="text-xs font-bold uppercase tracking-wider text-sky-100">
              Egresos
            </p>
            <div className="flex items-end justify-between mt-1 gap-2">
              <p className="text-xl font-extrabold tracking-tight leading-snug">
                Cargar nueva orden de pago
              </p>
              <ArrowRight className="w-5 h-5 text-white/90 group-hover:translate-x-1.5 transition-transform shrink-0" />
            </div>
          </div>
        </button>

        {/* Bento 4: Choferes */}
        <div className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-500 via-teal-600 to-cyan-700 text-white p-5 flex flex-col justify-between shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-teal-500/25">
          <div className="flex items-center justify-between">
            <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center">
              <Wallet className="w-5 h-5 text-white" />
            </div>
          </div>

          <div className="mt-5 space-y-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-100">
                Personal
              </p>
              <p className="text-xl font-extrabold tracking-tight mt-0.5">
                Choferes
              </p>
            </div>

            <button
              type="button"
              onClick={abrirModalChofer}
              className="w-full py-2.5 px-3 rounded-2xl bg-white text-teal-900 hover:bg-emerald-50 font-bold text-xs shadow-sm transition cursor-pointer"
            >
              Choferes
            </button>
          </div>
        </div>

        {/* Bento 5: Alerta de Proveedores -> Finanzas (si hay pendientes) */}
        {alertaProveedores.hayPendientes ? (
          <button
            type="button"
            onClick={() => irAFinanzasModal("PagarService")}
            className="group relative overflow-hidden rounded-3xl text-white p-5 flex flex-col justify-between text-left shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg bg-gradient-to-br from-rose-600 via-red-600 to-amber-700 hover:shadow-rose-500/30 cursor-pointer"
          >
            <div className="flex items-center justify-between w-full">
              <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                <AlertTriangle className="w-5 h-5 text-white animate-pulse" />
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/20 text-white">
                Finanzas
              </span>
            </div>

            <div className="mt-5 w-full">
              <p className="text-xs font-bold uppercase tracking-wider text-rose-100">
                Pago pendiente
              </p>
              <div className="flex items-end justify-between mt-1 gap-2">
                <div>
                  <p className="text-xl font-extrabold tracking-tight leading-tight">
                    {formatearMoneda(alertaProveedores.totalPendiente)}
                  </p>
                  <p className="text-[11px] text-rose-100 font-semibold mt-0.5">
                    {alertaProveedores.cantidadProveedores}{" "}
                    {alertaProveedores.cantidadProveedores === 1
                      ? "proveedor"
                      : "proveedores"}
                  </p>
                </div>
                <ArrowRight className="w-5 h-5 text-white/90 group-hover:translate-x-1.5 transition-transform shrink-0" />
              </div>
            </div>
          </button>
        ) : (
          <Link
            to="/proveedores"
            className="group relative overflow-hidden rounded-3xl text-white p-5 flex flex-col justify-between shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg bg-gradient-to-br from-emerald-600 via-teal-600 to-emerald-700 hover:shadow-emerald-500/25"
          >
            <div className="flex items-center justify-between">
              <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center group-hover:scale-110 transition-transform duration-300">
                <CheckCircle2 className="w-5 h-5 text-white" />
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/20 text-white">
                Proveedores
              </span>
            </div>

            <div className="mt-5">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-100">
                Estado de cuenta
              </p>
              <div className="flex items-end justify-between mt-1 gap-2">
                <p className="text-xl font-extrabold tracking-tight">
                  Proveedores al día
                </p>
                <ArrowRight className="w-5 h-5 text-white/90 group-hover:translate-x-1.5 transition-transform shrink-0" />
              </div>
            </div>
          </Link>
        )}

        {/* Bento 6: Viajes Programados y en Proceso */}
        <div className="neuro-surface md:col-span-2 xl:col-span-4 rounded-3xl p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2.5">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500" />
              </span>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-800">
                Viajes Programados y en Proceso (
                {viajesActivosYProgramados.length})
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

          {loading ? (
            <p className="text-sm text-slate-500 py-4">Cargando viajes...</p>
          ) : viajesActivosYProgramados.length === 0 ? (
            <p className="text-sm text-slate-500 py-4 text-center">
              No hay viajes programados ni en proceso.
            </p>
          ) : (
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
                  {viajesActivosYProgramados.map((viaje) => {
                    const estadoUpper = String(
                      viaje.estado || "",
                    ).toUpperCase();
                    const enProceso = estadoUpper === "EN_PROCESO";

                    const unidadTexto =
                      viaje.camion_patente ||
                      (viaje.camion_id
                        ? `Camión #${viaje.camion_id}`
                        : "Sin unidad");

                    const choferTexto = viaje.chofer_nombre
                      ? `${viaje.chofer_nombre} ${viaje.chofer_apellido || ""}`.trim()
                      : viaje.chofer_id
                        ? `Chofer #${viaje.chofer_id}`
                        : "Sin asignar";

                    const recorridoTexto =
                      Array.isArray(viaje.recorrido) &&
                      viaje.recorrido.length > 0
                        ? viaje.recorrido
                            .map(
                              (r) =>
                                r.ubicacion_nombre ||
                                `Ubicación #${r.ubicacion_id}`,
                            )
                            .join(" → ")
                        : viaje.cliente_nombre || "Sin recorrido";

                    return (
                      <tr
                        key={viaje.id}
                        className="hover:bg-white/70 transition-colors"
                      >
                        <td className="py-3 pr-3 font-bold text-slate-800">
                          {unidadTexto}
                        </td>
                        <td className="py-3 px-3 text-slate-600">
                          {choferTexto}
                        </td>
                        <td className="py-3 px-3 text-slate-600">
                          {recorridoTexto}
                        </td>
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
                            {estadoUpper.replace("_", " ")}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Modal Cargar combustible */}
      {modalCombustibleOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-emerald-50/60">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Fuel className="w-4 h-4 text-emerald-700" />
                Cargar combustible
              </h2>
              <button
                type="button"
                onClick={() => setModalCombustibleOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 cursor-pointer"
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
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 bg-white font-semibold"
                  >
                    <option value="">Seleccionar camión...</option>
                    {camionesActivos.map((cm) => (
                      <option key={cm.id} value={cm.id}>
                        {etiquetaUnidad(cm)}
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
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 bg-white"
                  >
                    <option value="">Sin chofer...</option>
                    {choferesActivosOrdenados.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {nombreCompletoChofer(ch)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Cliente / Proveedor
                  </label>
                  <select
                    disabled={formCombustible.estacion_modo === "OTRA"}
                    value={formCombustible.cliente_id}
                    onChange={(e) =>
                      handleSeleccionarClienteCombustible(e.target.value)
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 bg-white disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    <option value="">Seleccionar cliente / proveedor...</option>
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
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 bg-white"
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

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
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
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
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
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Importe $ *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={formCombustible.importe}
                    onChange={(e) =>
                      setFormCombustible({
                        ...formCombustible,
                        importe: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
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
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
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
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
              </div>

              {!mostrarObsCombustible ? (
                <button
                  type="button"
                  onClick={() => setMostrarObsCombustible(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  Agregar observación
                </button>
              ) : (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-slate-600">
                      Observación
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setMostrarObsCombustible(false);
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
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalCombustibleOpen(false)}
                  className="px-4 py-2 rounded-2xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoCombustible}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {guardandoCombustible ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Service y mantenimiento */}
      {modalMantOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-xl rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-amber-50/70">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Wrench className="w-4 h-4 text-amber-700" />
                Service y mantenimiento
              </h2>
              <button
                type="button"
                onClick={() => setModalMantOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleGuardarMantenimiento}
              className="p-5 space-y-3.5 text-xs sm:text-sm"
            >
              {errorMant && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {errorMant}
                </div>
              )}

              {/* Solapa 1: Tipo de trabajo */}
              <div className="flex gap-2 p-1 rounded-2xl bg-slate-100">
                <button
                  type="button"
                  onClick={() =>
                    setFormMant((prev) => ({ ...prev, tipo: "SERVICE" }))
                  }
                  className={`flex-1 py-2 rounded-xl font-bold transition cursor-pointer ${
                    formMant.tipo === "SERVICE"
                      ? "bg-white text-amber-900 shadow-xs"
                      : "text-slate-600"
                  }`}
                >
                  Service
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setFormMant((prev) => ({ ...prev, tipo: "REPARACION" }))
                  }
                  className={`flex-1 py-2 rounded-xl font-bold transition cursor-pointer ${
                    formMant.tipo === "REPARACION"
                      ? "bg-white text-amber-900 shadow-xs"
                      : "text-slate-600"
                  }`}
                >
                  Mantenimiento / Reparación
                </button>
              </div>

              {/* Solapa 2: Unidad (Camión / Cisterna) */}
              <div className="flex gap-2 p-1 rounded-2xl bg-sky-50 border border-sky-200/70">
                <button
                  type="button"
                  onClick={() => handleCambiarObjetivoMant("CAMION")}
                  className={`flex-1 py-2 rounded-xl font-bold transition cursor-pointer ${
                    formMant.objetivo === "CAMION"
                      ? "bg-sky-600 text-white shadow-xs"
                      : "text-sky-900 hover:bg-sky-100/70"
                  }`}
                >
                  Camión
                </button>
                <button
                  type="button"
                  onClick={() => handleCambiarObjetivoMant("CISTERNA")}
                  className={`flex-1 py-2 rounded-xl font-bold transition cursor-pointer ${
                    formMant.objetivo === "CISTERNA"
                      ? "bg-sky-600 text-white shadow-xs"
                      : "text-sky-900 hover:bg-sky-100/70"
                  }`}
                >
                  Cisterna
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    {formMant.objetivo === "CISTERNA"
                      ? "Cisterna *"
                      : "Camión *"}
                  </label>
                  {formMant.objetivo === "CISTERNA" ? (
                    <select
                      required
                      value={formMant.cisterna_id}
                      onChange={(e) =>
                        setFormMant((prev) => ({
                          ...prev,
                          cisterna_id: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-2xl border border-slate-200 bg-white font-semibold"
                    >
                      <option value="">Seleccionar cisterna...</option>
                      {cisternasActivas.map((ci) => (
                        <option key={ci.id} value={ci.id}>
                          {etiquetaUnidad(ci)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <select
                      required
                      value={formMant.camion_id}
                      onChange={(e) =>
                        setFormMant((prev) => ({
                          ...prev,
                          camion_id: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-2xl border border-slate-200 bg-white font-semibold"
                    >
                      <option value="">Seleccionar camión...</option>
                      {camionesActivos.map((cm) => (
                        <option key={cm.id} value={cm.id}>
                          {etiquetaUnidad(cm)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Fecha *
                  </label>
                  <input
                    type="date"
                    required
                    value={formMant.fecha}
                    onChange={(e) =>
                      setFormMant((prev) => ({
                        ...prev,
                        fecha: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Proveedor / Taller
                  </label>
                  <BuscadorProveedor
                    proveedores={proveedoresServicio}
                    modo={formMant.proveedor_modo}
                    proveedorId={formMant.proveedor_id}
                    placeholder="Buscar proveedor o rubro..."
                    onSelectProveedor={(id) =>
                      setFormMant((prev) => ({
                        ...prev,
                        proveedor_modo: "CATALOGO",
                        proveedor_id: id,
                        proveedor_nombre_libre: "",
                      }))
                    }
                    onSelectOtro={() =>
                      setFormMant((prev) => ({
                        ...prev,
                        proveedor_modo: "OTRO",
                        proveedor_id: "",
                      }))
                    }
                    onClear={() =>
                      setFormMant((prev) => ({
                        ...prev,
                        proveedor_modo: "CATALOGO",
                        proveedor_id: "",
                        proveedor_nombre_libre: "",
                      }))
                    }
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Costo $
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formMant.costo}
                    onChange={(e) =>
                      setFormMant((prev) => ({
                        ...prev,
                        costo: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3 space-y-2">
                <span className="block text-xs font-semibold text-slate-700">
                  IVA
                </span>
                <div className="flex flex-wrap gap-3 text-xs">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-800">
                    <input
                      type="radio"
                      name="condicion_iva_mant"
                      checked={formMant.condicion_iva === "INCLUYE_21"}
                      onChange={() =>
                        setFormMant((prev) => ({
                          ...prev,
                          condicion_iva: "INCLUYE_21",
                        }))
                      }
                    />
                    Incluye 21% IVA
                  </label>

                  <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-800">
                    <input
                      type="radio"
                      name="condicion_iva_mant"
                      checked={formMant.condicion_iva === "SIN_IVA"}
                      onChange={() =>
                        setFormMant((prev) => ({
                          ...prev,
                          condicion_iva: "SIN_IVA",
                        }))
                      }
                    />
                    No incluye IVA
                  </label>

                  <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-800">
                    <input
                      type="radio"
                      name="condicion_iva_mant"
                      checked={formMant.condicion_iva === "INCLUYE_OTRO"}
                      onChange={() =>
                        setFormMant((prev) => ({
                          ...prev,
                          condicion_iva: "INCLUYE_OTRO",
                        }))
                      }
                    />
                    Incluye otro importe IVA
                  </label>
                </div>

                {formMant.condicion_iva === "INCLUYE_OTRO" && (
                  <div className="pt-1">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Porcentaje de IVA (%)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="Ej. 10.5"
                      value={formMant.iva_porcentaje_otro}
                      onChange={(e) =>
                        setFormMant((prev) => ({
                          ...prev,
                          iva_porcentaje_otro: e.target.value,
                        }))
                      }
                      className="w-40 px-3 py-1.5 rounded-xl border border-amber-300 bg-white text-xs"
                    />
                  </div>
                )}

                {desgloseIvaMant.computa_iva === 1 && (
                  <p className="text-[11px] font-mono text-slate-600">
                    Neto: {formatearMoneda(desgloseIvaMant.importe_neto)} · IVA{" "}
                    {desgloseIvaMant.iva_porcentaje}%:{" "}
                    {formatearMoneda(desgloseIvaMant.iva_monto)} · Total:{" "}
                    {formatearMoneda(desgloseIvaMant.importe_total)}
                  </p>
                )}
              </div>

              {formMant.proveedor_modo === "OTRO" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nombre del nuevo proveedor (opcional)
                  </label>
                  <input
                    type="text"
                    placeholder="Si escribís un nombre, se guarda en proveedores"
                    value={formMant.proveedor_nombre_libre}
                    onChange={(e) =>
                      setFormMant((prev) => ({
                        ...prev,
                        proveedor_nombre_libre: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-amber-300"
                  />
                </div>
              )}

              {formMant.objetivo === "CAMION" &&
                formMant.tipo === "SERVICE" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Kilómetros del service
                      </label>
                      <input
                        type="number"
                        value={formMant.kilometros}
                        onChange={(e) =>
                          setFormMant((prev) => ({
                            ...prev,
                            kilometros: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Próximo service (KM)
                      </label>
                      <input
                        type="number"
                        value={formMant.proximo_service_km}
                        onChange={(e) =>
                          setFormMant((prev) => ({
                            ...prev,
                            proximo_service_km: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                      />
                    </div>
                  </div>
                )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Detalle *
                </label>
                <input
                  type="text"
                  required
                  placeholder={
                    formMant.tipo === "SERVICE"
                      ? "Ej. Cambio de aceite y filtros"
                      : "Ej. Cambio de frenos, cubiertas o manguera"
                  }
                  value={formMant.detalle}
                  onChange={(e) =>
                    setFormMant((prev) => ({
                      ...prev,
                      detalle: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                />
              </div>

              {!mostrarObsMant ? (
                <button
                  type="button"
                  onClick={() => setMostrarObsMant(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  Agregar observación
                </button>
              ) : (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-slate-600">
                      Observación
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setMostrarObsMant(false);
                        setFormMant((prev) => ({ ...prev, observaciones: "" }));
                      }}
                      className="text-[11px] text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      Ocultar
                    </button>
                  </div>
                  <input
                    type="text"
                    value={formMant.observaciones}
                    onChange={(e) =>
                      setFormMant((prev) => ({
                        ...prev,
                        observaciones: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalMantOpen(false)}
                  className="px-4 py-2 rounded-2xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoMant}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl font-semibold bg-amber-500 hover:bg-amber-600 text-white disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {guardandoMant ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Choferes (con buscador predictivo ordenado alfabéticamente) */}
      {modalChoferOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-md rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-emerald-50/60">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-emerald-700" />
                Choferes · Movimientos
              </h2>
              <button
                type="button"
                onClick={() => setModalChoferOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleGuardarChofer}
              className="p-5 space-y-3.5 text-xs sm:text-sm"
            >
              {errorChofer && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {errorChofer}
                </div>
              )}

              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-slate-100">
                {[
                  { id: "ADELANTO", label: "Adelanto" },
                  { id: "VIATICO", label: "Viático" },
                  { id: "SUELDO", label: "Sueldo" },
                ].map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() =>
                      setFormChofer((prev) => ({ ...prev, tipo: op.id }))
                    }
                    className={`py-2 rounded-xl font-bold transition cursor-pointer ${
                      formChofer.tipo === op.id
                        ? "bg-white text-teal-900 shadow-xs"
                        : "text-slate-600"
                    }`}
                  >
                    {op.label}
                  </button>
                ))}
              </div>

              <div ref={choferDropdownRef} className="relative">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Chofer *
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={busquedaChofer}
                    onFocus={() => setMostrarListaChoferes(true)}
                    onChange={(e) => {
                      setBusquedaChofer(e.target.value);
                      setFormChofer((prev) => ({ ...prev, chofer_id: "" }));
                      setMostrarListaChoferes(true);
                    }}
                    placeholder="Escribí para buscar chofer..."
                    className="w-full pl-9 pr-8 py-2 rounded-2xl border border-slate-200 bg-white font-semibold"
                  />
                  {busquedaChofer && (
                    <button
                      type="button"
                      onClick={() => {
                        setBusquedaChofer("");
                        setFormChofer((prev) => ({ ...prev, chofer_id: "" }));
                        setMostrarListaChoferes(true);
                      }}
                      className="text-slate-400 hover:text-slate-600 absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {mostrarListaChoferes && (
                  <div className="absolute z-20 mt-1 w-full max-h-48 overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-lg divide-y divide-slate-100">
                    {choferesFiltrados.length === 0 ? (
                      <p className="px-3.5 py-2.5 text-xs text-slate-400">
                        No se encontraron choferes.
                      </p>
                    ) : (
                      choferesFiltrados.map((ch) => {
                        const nombre = nombreCompletoChofer(ch);
                        const seleccionado =
                          String(formChofer.chofer_id) === String(ch.id);
                        return (
                          <button
                            key={ch.id}
                            type="button"
                            onClick={() => {
                              setFormChofer((prev) => ({
                                ...prev,
                                chofer_id: String(ch.id),
                              }));
                              setBusquedaChofer(nombre);
                              setMostrarListaChoferes(false);
                            }}
                            className={`w-full text-left px-3.5 py-2 text-xs font-semibold flex items-center justify-between transition cursor-pointer ${
                              seleccionado
                                ? "bg-emerald-50 text-emerald-900"
                                : "text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            <span>{nombre}</span>
                            {seleccionado && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Fecha *
                  </label>
                  <input
                    type="date"
                    required
                    value={formChofer.fecha}
                    onChange={(e) =>
                      setFormChofer((prev) => ({
                        ...prev,
                        fecha: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Monto $ *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formChofer.monto}
                    onChange={(e) =>
                      setFormChofer((prev) => ({
                        ...prev,
                        monto: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
              </div>

              {formChofer.tipo === "VIATICO" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Días de viático
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formChofer.dias}
                    onChange={(e) =>
                      setFormChofer((prev) => ({
                        ...prev,
                        dias: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
              )}

              {formChofer.tipo === "SUELDO" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Período liquidado
                  </label>
                  <input
                    type="month"
                    value={formChofer.periodo}
                    onChange={(e) =>
                      setFormChofer((prev) => ({
                        ...prev,
                        periodo: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
              )}

              {!mostrarObsChofer ? (
                <button
                  type="button"
                  onClick={() => setMostrarObsChofer(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  Agregar observación
                </button>
              ) : (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-slate-600">
                      Observación
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setMostrarObsChofer(false);
                        setFormChofer((prev) => ({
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
                    value={formChofer.observaciones}
                    onChange={(e) =>
                      setFormChofer((prev) => ({
                        ...prev,
                        observaciones: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalChoferOpen(false)}
                  className="px-4 py-2 rounded-2xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoChofer}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {guardandoChofer ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Pago exclusivo de alerta (VTV Camiones / VTV Cisterna) */}
      {modalAlertaOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-amber-50/70">
              <h2 className="text-base font-bold text-slate-800">
                Renovar y pagar ·{" "}
                {alertaTipo === "VTV_CISTERNA"
                  ? "VTV Cisterna"
                  : "VTV Camiones"}
              </h2>
              <button
                type="button"
                onClick={() => setModalAlertaOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleConfirmarPagoAlerta}
              className="p-5 space-y-3.5 text-xs sm:text-sm"
            >
              {errorAlerta && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {errorAlerta}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Unidad en alerta *
                  </label>
                  <select
                    required
                    value={formAlerta.unidad_id}
                    onChange={(e) => {
                      const idSel = e.target.value;
                      const cand = alertaCandidatos.find(
                        (c) => String(c.id) === String(idSel),
                      );
                      setFormAlerta((prev) => ({
                        ...prev,
                        unidad_id: idSel,
                        nueva_fecha: cand?.fechaActual || "",
                      }));
                    }}
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 bg-white font-semibold"
                  >
                    {alertaCandidatos.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.patente} · {c.texto}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nuevo vencimiento *
                  </label>
                  <input
                    type="date"
                    required
                    value={formAlerta.nueva_fecha}
                    onChange={(e) =>
                      setFormAlerta((prev) => ({
                        ...prev,
                        nueva_fecha: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Importe abonado $
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formAlerta.importe}
                    onChange={(e) =>
                      setFormAlerta((prev) => ({
                        ...prev,
                        importe: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Fecha pago
                  </label>
                  <input
                    type="date"
                    value={formAlerta.fecha_pago}
                    onChange={(e) =>
                      setFormAlerta((prev) => ({
                        ...prev,
                        fecha_pago: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Medio de pago
                  </label>
                  <select
                    value={formAlerta.metodo_pago}
                    onChange={(e) =>
                      setFormAlerta((prev) => ({
                        ...prev,
                        metodo_pago: e.target.value,
                        numero_referencia:
                          e.target.value === "ECHEQ"
                            ? prev.numero_referencia
                            : "",
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 bg-white"
                  >
                    <option value="TRANSFERENCIA">TRANSFERENCIA</option>
                    <option value="ECHEQ">ECHEQ</option>
                    <option value="EFECTIVO">EFECTIVO</option>
                  </select>
                </div>

                {formAlerta.metodo_pago === "ECHEQ" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      N° de ECHEQ
                    </label>
                    <input
                      type="text"
                      value={formAlerta.numero_referencia}
                      onChange={(e) =>
                        setFormAlerta((prev) => ({
                          ...prev,
                          numero_referencia: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                    />
                  </div>
                )}
              </div>

              {!mostrarObsAlerta ? (
                <button
                  type="button"
                  onClick={() => setMostrarObsAlerta(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                >
                  <MessageSquarePlus className="w-3.5 h-3.5" />
                  Agregar observación
                </button>
              ) : (
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-semibold text-slate-600">
                      Observación
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setMostrarObsAlerta(false);
                        setFormAlerta((prev) => ({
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
                    value={formAlerta.observaciones}
                    onChange={(e) =>
                      setFormAlerta((prev) => ({
                        ...prev,
                        observaciones: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalAlertaOpen(false)}
                  className="px-4 py-2 rounded-2xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoAlerta}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl font-semibold bg-sky-600 hover:bg-sky-700 text-white disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {guardandoAlerta ? "Guardando..." : "Guardar y pagar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
