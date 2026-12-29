import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Fuel,
  MapPin,
  Plus,
  Search,
  ArrowLeft,
  Phone,
  Mail,
  Truck,
  Receipt,
  Save,
  X,
  Pencil,
  ChevronDown,
  RotateCcw,
  Gauge,
  Box,
  Calendar,
  CheckCircle2,
  Scale,
} from "lucide-react";
import { apiRequest } from "../api/client";
import NuevaUbicacionModal from "../components/NuevaUbicacionModal";

const EMPTY_CLIENTE = {
  nombre: "",
  razon_social: "",
  cuit: "",
  telefono: "",
  mail: "",
  tipo_cobro: "KILOMETRO",
};

const EMPTY_COBRO_VIAJE = {
  fecha: "",
  tipo_pago: "TRANSFERENCIA",
  numero_comprobante: "",
  banco: "",
  fecha_vencimiento: "",
  importe: "",
  observaciones: "",
};

const EMPTY_PAGO_CARGA = {
  fecha: "",
  metodo_pago: "TRANSFERENCIA",
  numero_referencia: "",
  banco: "",
  fecha_vencimiento: "",
  importe: "",
  observaciones: "",
};

const TIPOS_COBRO = [
  { value: "KILOMETRO", label: "Por kilómetro" },
  { value: "LITRO", label: "Por litro" },
  { value: "METRO_CUBICO", label: "Por metro cúbico" },
];

const ESTILOS_TARJETA_CLIENTE = [
  "bg-gradient-to-br from-sky-50 to-white border-sky-200/90 hover:border-sky-400",
  "bg-gradient-to-br from-indigo-50/80 to-white border-indigo-200/90 hover:border-indigo-400",
  "bg-gradient-to-br from-emerald-50/75 to-white border-emerald-200/90 hover:border-emerald-400",
  "bg-gradient-to-br from-amber-50/80 to-white border-amber-200/90 hover:border-amber-400",
];

const ESTILO_TARJETA_VIAJE = {
  PROGRAMADO: "bg-sky-50/60 border-sky-300",
  EN_PROCESO: "bg-amber-100/60 border-amber-400",
  FINALIZADO: "bg-emerald-100/55 border-emerald-400",
};

const BADGE_ESTADO_VIAJE = {
  PROGRAMADO: "bg-sky-600 text-white border-sky-700",
  EN_PROCESO: "bg-amber-600 text-white border-amber-700",
  FINALIZADO: "bg-emerald-700 text-white border-emerald-800",
};

function hoyISO() {
  const ahora = new Date();
  return `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, "0")}-${String(ahora.getDate()).padStart(2, "0")}`;
}

function mesActualISO() {
  const ahora = new Date();
  return `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, "0")}`;
}

function parseFechaLocal(fecha) {
  if (!fecha) return null;
  const str = String(fecha).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d;
}

function toFechaISO(fecha) {
  const d = parseFechaLocal(fecha);
  if (!d) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function getMesISO(fecha) {
  const d = parseFechaLocal(fecha);
  if (!d) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function etiquetaTipoCobro(valor) {
  const upper = String(valor || "KILOMETRO").toUpperCase();
  if (upper === "LITRO") return "Por litro";
  if (upper === "METRO_CUBICO") return "Por metro cúbico";
  return "Por kilómetro";
}

function IconoTipoCobro({ tipo }) {
  const upper = String(tipo || "KILOMETRO").toUpperCase();
  if (upper === "LITRO") return <Fuel className="w-3.5 h-3.5 text-sky-700" />;
  if (upper === "METRO_CUBICO") {
    return <Box className="w-3.5 h-3.5 text-indigo-700" />;
  }
  return <Gauge className="w-3.5 h-3.5 text-emerald-700" />;
}

function formatearMoneda(valor) {
  const num = Number(valor || 0);
  return num.toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 2,
  });
}

function formatearSaldoConSigno(valor) {
  const num = Number(valor || 0);
  if (num > 0) return `+${formatearMoneda(num)}`;
  if (num < 0) return `-${formatearMoneda(Math.abs(num))}`;
  return formatearMoneda(0);
}

function formatearFecha(fecha) {
  if (!fecha) return "-";
  const d = parseFechaLocal(fecha);
  if (!d) return String(fecha);
  return d.toLocaleDateString("es-AR");
}

function montoDeViaje(v) {
  return Number(v.importe_estimado ?? v.importe_total ?? v.importe ?? 0);
}

function estaViajeSaldado(v) {
  if (Array.isArray(v.prefacturas) && v.prefacturas.length > 0) return true;
  if (Number(v.saldado ?? 0) === 1 || v.saldado === true) return true;
  if (Number(v.cobrado ?? 0) === 1 || v.cobrado === true) return true;
  if (String(v.estado_cobro || "").toUpperCase() === "COBRADO") return true;
  if (v.liquidacion_id != null || v.saldado_id != null || v.fecha_saldado) {
    return true;
  }
  return false;
}

function estaCargaPagada(c) {
  return (
    Number(c.pagado ?? 0) === 1 ||
    c.pagado === true ||
    Number(c.compensado ?? 0) === 1 ||
    c.compensado === true
  );
}

function agruparProductos(lista = []) {
  const mapa = new Map();
  for (const item of lista) {
    if (item.tipo && String(item.tipo).toUpperCase() !== "CARGA") continue;
    const prod = String(item.producto || "")
      .trim()
      .toUpperCase();
    const cant = Number(item.litros || 0);
    if (!prod || cant <= 0) continue;
    mapa.set(prod, Number(((mapa.get(prod) || 0) + cant).toFixed(2)));
  }
  return Array.from(mapa.entries()).map(([producto, total]) => ({
    producto,
    total,
  }));
}

export default function ClientesPage() {
  const [clientes, setClientes] = useState([]);
  const [estaciones, setEstaciones] = useState([]);
  const [viajes, setViajes] = useState([]);
  const [consumos, setConsumos] = useState([]);
  const [camiones, setCamiones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [avisoOk, setAvisoOk] = useState("");

  const [clienteSeleccionadoId, setClienteSeleccionadoId] = useState(null);
  const [busqueda, setBusqueda] = useState("");
  const [seccionDerecha, setSeccionDerecha] = useState("resumen");
  const [filtroMes, setFiltroMes] = useState("TODOS");

  const [fechaCierreSaldar, setFechaCierreSaldar] = useState(() => hoyISO());
  const [confirmSaldarOpen, setConfirmSaldarOpen] = useState(false);
  const [metodoPagoSaldar, setMetodoPagoSaldar] = useState("TRANSFERENCIA");
  const [comprobanteSaldar, setComprobanteSaldar] = useState("");
  const [saldando, setSaldando] = useState(false);

  const [viajeACobrar, setViajeACobrar] = useState(null);
  const [formCobroViaje, setFormCobroViaje] = useState(EMPTY_COBRO_VIAJE);
  const [guardandoCobroViaje, setGuardandoCobroViaje] = useState(false);

  const [cargaAPagar, setCargaAPagar] = useState(null);
  const [formPagoCarga, setFormPagoCarga] = useState(EMPTY_PAGO_CARGA);
  const [guardandoPagoCarga, setGuardandoPagoCarga] = useState(false);

  const [inactivosOpen, setInactivosOpen] = useState(false);
  const dropdownInactivosRef = useRef(null);

  const [modalClienteOpen, setModalClienteOpen] = useState(false);
  const [clienteEditando, setClienteEditando] = useState(null);
  const [formCliente, setFormCliente] = useState(EMPTY_CLIENTE);
  const [guardandoCliente, setGuardandoCliente] = useState(false);
  const [errorCliente, setErrorCliente] = useState("");

  const [modalEstacionOpen, setModalEstacionOpen] = useState(false);
  const [estacionEditando, setEstacionEditando] = useState(null);

  const cargarDatos = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [clis, ests] = await Promise.all([
        apiRequest("/catalogos/clientes"),
        apiRequest("/catalogos/estaciones-cliente"),
      ]);
      setClientes(Array.isArray(clis) ? clis : []);
      setEstaciones(Array.isArray(ests) ? ests : []);

      const [vjs, cons, cms] = await Promise.all([
        apiRequest("/viajes").catch(() => []),
        apiRequest("/flota/consumos").catch(() => []),
        apiRequest("/flota/camiones").catch(() => []),
      ]);

      setViajes(Array.isArray(vjs) ? vjs : []);
      setConsumos(Array.isArray(cons) ? cons : []);
      setCamiones(Array.isArray(cms) ? cms : []);
    } catch (err) {
      setError(err.message || "No se pudieron cargar los datos de clientes");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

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

  const camionesMap = useMemo(() => {
    const mapa = new Map();
    for (const cm of camiones) {
      mapa.set(Number(cm.id), cm.patente || `Camión #${cm.id}`);
    }
    return mapa;
  }, [camiones]);

  const estacionesMap = useMemo(() => {
    const mapa = new Map();
    for (const e of estaciones) {
      mapa.set(
        Number(e.id),
        e.nombre_estacion || e.ubicacion_nombre || `Estación #${e.id}`,
      );
    }
    return mapa;
  }, [estaciones]);

  const clientesActivos = useMemo(
    () => clientes.filter((c) => Number(c.activo ?? 1) === 1),
    [clientes],
  );

  const clientesInactivos = useMemo(
    () => clientes.filter((c) => Number(c.activo ?? 1) === 0),
    [clientes],
  );

  const viajesEnProcesoPorCliente = useMemo(() => {
    const mapa = new Map();
    for (const v of viajes) {
      if (String(v.estado || "").toUpperCase() === "EN_PROCESO") {
        const key = Number(v.cliente_id);
        mapa.set(key, (mapa.get(key) || 0) + 1);
      }
    }
    return mapa;
  }, [viajes]);

  const clientesFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return clientesActivos;
    return clientesActivos.filter((c) => {
      const nombre = (c.nombre || "").toLowerCase();
      const razon = (c.razon_social || "").toLowerCase();
      const cuit = (c.cuit || "").toLowerCase();
      const tipo = etiquetaTipoCobro(c.tipo_cobro).toLowerCase();
      return (
        nombre.includes(q) ||
        razon.includes(q) ||
        cuit.includes(q) ||
        tipo.includes(q)
      );
    });
  }, [clientesActivos, busqueda]);

  const clienteActivo = useMemo(
    () =>
      clientes.find((c) => Number(c.id) === Number(clienteSeleccionadoId)) ||
      null,
    [clientes, clienteSeleccionadoId],
  );

  const estacionesCliente = useMemo(() => {
    if (!clienteActivo) return [];
    return estaciones.filter(
      (e) => Number(e.cliente_id) === Number(clienteActivo.id),
    );
  }, [estaciones, clienteActivo]);

  const estacionesClienteIds = useMemo(
    () => new Set(estacionesCliente.map((e) => Number(e.id))),
    [estacionesCliente],
  );

  const viajesClienteFiltrados = useMemo(() => {
    if (!clienteActivo) return [];
    return viajes
      .filter((v) => {
        if (Number(v.cliente_id) !== Number(clienteActivo.id)) return false;
        if (filtroMes === "TODOS") return true;
        return (
          getMesISO(v.fecha_inicio_viaje || v.fecha_fin_viaje) === filtroMes
        );
      })
      .sort((a, b) => {
        const da = parseFechaLocal(a.fecha_inicio_viaje)?.getTime() || 0;
        const db = parseFechaLocal(b.fecha_inicio_viaje)?.getTime() || 0;
        return da - db;
      });
  }, [viajes, clienteActivo, filtroMes]);

  const cargasClienteFiltradas = useMemo(() => {
    if (!clienteActivo) return [];
    return consumos
      .filter((c) => {
        const esDelCliente =
          Number(c.cliente_id) === Number(clienteActivo.id) ||
          (c.estacion_cliente_id != null &&
            estacionesClienteIds.has(Number(c.estacion_cliente_id)));
        if (!esDelCliente) return false;
        if (filtroMes === "TODOS") return true;
        return getMesISO(c.fecha) === filtroMes;
      })
      .sort((a, b) => {
        const da = parseFechaLocal(a.fecha)?.getTime() || 0;
        const db = parseFechaLocal(b.fecha)?.getTime() || 0;
        return db - da;
      });
  }, [consumos, clienteActivo, estacionesClienteIds, filtroMes]);

  const viajesResumenFiltrados = useMemo(() => {
    if (!clienteActivo) return [];
    return viajes
      .filter((v) => {
        if (Number(v.cliente_id) !== Number(clienteActivo.id)) return false;
        if (estaViajeSaldado(v)) return false;
        const fechaV = v.fecha_inicio_viaje || v.fecha_fin_viaje;
        const isoV = toFechaISO(fechaV);
        if (fechaCierreSaldar && isoV && isoV > fechaCierreSaldar) {
          return false;
        }
        if (filtroMes === "TODOS") return true;
        return getMesISO(fechaV) === filtroMes;
      })
      .sort((a, b) => {
        const da = parseFechaLocal(a.fecha_inicio_viaje)?.getTime() || 0;
        const db = parseFechaLocal(b.fecha_inicio_viaje)?.getTime() || 0;
        return da - db;
      });
  }, [viajes, clienteActivo, filtroMes, fechaCierreSaldar]);

  const cargasResumenFiltradas = useMemo(() => {
    if (!clienteActivo) return [];
    return consumos
      .filter((c) => {
        if (estaCargaPagada(c)) return false;
        const esDelCliente =
          Number(c.cliente_id) === Number(clienteActivo.id) ||
          (c.estacion_cliente_id != null &&
            estacionesClienteIds.has(Number(c.estacion_cliente_id)));
        if (!esDelCliente) return false;
        const isoC = toFechaISO(c.fecha);
        if (fechaCierreSaldar && isoC && isoC > fechaCierreSaldar) {
          return false;
        }
        if (filtroMes === "TODOS") return true;
        return getMesISO(c.fecha) === filtroMes;
      })
      .sort((a, b) => {
        const da = parseFechaLocal(a.fecha)?.getTime() || 0;
        const db = parseFechaLocal(b.fecha)?.getTime() || 0;
        return da - db;
      });
  }, [
    consumos,
    clienteActivo,
    estacionesClienteIds,
    filtroMes,
    fechaCierreSaldar,
  ]);

  const resumenCuenta = useMemo(() => {
    const totalViajes = viajesResumenFiltrados.reduce(
      (acc, v) => acc + montoDeViaje(v),
      0,
    );
    const totalCargas = cargasResumenFiltradas.reduce(
      (acc, c) => acc + Number(c.importe || 0),
      0,
    );
    const saldoNeto = Number((totalViajes - totalCargas).toFixed(2));

    return {
      totalViajes,
      totalCargas,
      saldoNeto,
      tieneMovimientos:
        viajesResumenFiltrados.length > 0 || cargasResumenFiltradas.length > 0,
    };
  }, [viajesResumenFiltrados, cargasResumenFiltradas]);

  const abrirModalSaldar = () => {
    if (!clienteActivo) return;
    if (!fechaCierreSaldar) {
      setError("Seleccioná una fecha para saldar.");
      return;
    }
    if (!resumenCuenta.tieneMovimientos) {
      setError("No hay viajes ni combustibles sin saldar para cerrar.");
      return;
    }
    setMetodoPagoSaldar("TRANSFERENCIA");
    setComprobanteSaldar("");
    setConfirmSaldarOpen(true);
  };

  const ejecutarSaldarCuenta = async () => {
    if (!clienteActivo) return;
    setConfirmSaldarOpen(false);
    setSaldando(true);
    setError("");
    setAvisoOk("");

    const fechasMov = [
      ...viajesResumenFiltrados.map((v) =>
        toFechaISO(v.fecha_inicio_viaje || v.fecha_fin_viaje),
      ),
      ...cargasResumenFiltradas.map((c) => toFechaISO(c.fecha)),
    ]
      .filter(Boolean)
      .sort();

    const periodoDesde =
      fechasMov[0] ||
      (filtroMes !== "TODOS" ? `${filtroMes}-01` : fechaCierreSaldar);

    try {
      const detalleViajes = viajesResumenFiltrados.map((v) => ({
        viaje_id: Number(v.id),
        fecha: v.fecha_inicio_viaje,
        camion_patente: v.camion_patente || null,
        importe: Number(montoDeViaje(v).toFixed(2)),
        saldado: true,
        metodo_pago: metodoPagoSaldar,
      }));

      const detalleCargas = cargasResumenFiltradas.map((c) => ({
        consumo_id: Number(c.id),
        fecha: c.fecha,
        camion_patente: c.camion_patente || null,
        importe: Number(Number(c.importe || 0).toFixed(2)),
        saldado: true,
        pagado: 1,
        metodo_pago: metodoPagoSaldar,
      }));

      await apiRequest(`/finanzas/clientes/${clienteActivo.id}/saldar`, {
        method: "POST",
        body: JSON.stringify({
          cliente_id: Number(clienteActivo.id),
          fecha_cierre: fechaCierreSaldar,
          periodo_desde: periodoDesde,
          periodo_hasta: fechaCierreSaldar,
          metodo_pago: metodoPagoSaldar,
          numero_comprobante: comprobanteSaldar.trim() || null,
          viaje_ids: viajesResumenFiltrados.map((v) => Number(v.id)),
          consumo_ids: cargasResumenFiltradas.map((c) => Number(c.id)),
          viajes: detalleViajes,
          cargas_combustible: detalleCargas,
          observaciones: `Cierre al ${formatearFecha(fechaCierreSaldar)} · ${metodoPagoSaldar}${comprobanteSaldar.trim() ? ` #${comprobanteSaldar.trim()}` : ""}`,
        }),
      });

      setAvisoOk(
        `Se registraron ${detalleViajes.length} viajes y ${detalleCargas.length} cargas de combustible saldados (${metodoPagoSaldar}) para ${clienteActivo.nombre}.`,
      );
      setFiltroMes("TODOS");
      await cargarDatos();
    } catch (err) {
      setError(err.message || "No se pudo registrar el saldado");
    } finally {
      setSaldando(false);
    }
  };

  const abrirModalCobrarViaje = (viaje) => {
    setError("");
    setViajeACobrar(viaje);
    setFormCobroViaje({
      ...EMPTY_COBRO_VIAJE,
      fecha: hoyISO(),
      importe: String(montoDeViaje(viaje) || ""),
    });
  };

  const handleConfirmarCobroViaje = async (e) => {
    e.preventDefault();
    if (!clienteActivo || !viajeACobrar) return;

    setGuardandoCobroViaje(true);
    setError("");
    setAvisoOk("");
    try {
      const camionLabel =
        viajeACobrar.camion_patente ||
        camionesMap.get(Number(viajeACobrar.camion_id)) ||
        `Camión #${viajeACobrar.camion_id}`;

      const detalleExtra = [
        `Viaje #${viajeACobrar.id} (${formatearFecha(viajeACobrar.fecha_inicio_viaje)} · ${camionLabel})`,
        formCobroViaje.banco ? `Banco: ${formCobroViaje.banco}` : null,
        formCobroViaje.observaciones?.trim() || null,
      ]
        .filter(Boolean)
        .join(" · ");

      await apiRequest("/finanzas/cobros", {
        method: "POST",
        body: JSON.stringify({
          cliente_id: Number(clienteActivo.id),
          viaje_id: Number(viajeACobrar.id),
          fecha: formCobroViaje.fecha || hoyISO(),
          tipo_pago: formCobroViaje.tipo_pago,
          numero_comprobante: formCobroViaje.numero_comprobante.trim() || null,
          fecha_vencimiento: formCobroViaje.fecha_vencimiento || null,
          importe: Number(formCobroViaje.importe || 0),
          observaciones: detalleExtra || null,
        }),
      });

      setViajeACobrar(null);
      await cargarDatos();
    } catch (err) {
      setError(err.message || "No se pudo registrar el cobro del viaje");
    } finally {
      setGuardandoCobroViaje(false);
    }
  };

  const abrirModalPagarCarga = (carga) => {
    setError("");
    setCargaAPagar(carga);
    setFormPagoCarga({
      ...EMPTY_PAGO_CARGA,
      fecha: hoyISO(),
      importe: String(Number(carga.importe || 0) || ""),
    });
  };

  const handleConfirmarPagoCarga = async (e) => {
    e.preventDefault();
    if (!clienteActivo || !cargaAPagar) return;

    setGuardandoPagoCarga(true);
    setError("");
    setAvisoOk("");
    try {
      const estNombre =
        cargaAPagar.estacion_nombre ||
        cargaAPagar.nombre_estacion ||
        (cargaAPagar.estacion_cliente_id
          ? estacionesMap.get(Number(cargaAPagar.estacion_cliente_id))
          : null) ||
        "Estación";

      const extraCheque = [
        formPagoCarga.banco ? `Banco: ${formPagoCarga.banco}` : null,
        formPagoCarga.fecha_vencimiento
          ? `Vto: ${formatearFecha(formPagoCarga.fecha_vencimiento)}`
          : null,
      ]
        .filter(Boolean)
        .join(" · ");

      const obsBase =
        formPagoCarga.observaciones.trim() ||
        `Carga combustible #${cargaAPagar.id} · ${estNombre} · ${clienteActivo.nombre}`;

      const obsFinal = [obsBase, extraCheque || null]
        .filter(Boolean)
        .join(" | ");

      await apiRequest("/finanzas/ordenes-pago/completa", {
        method: "POST",
        body: JSON.stringify({
          proveedor_id: cargaAPagar.proveedor_id
            ? Number(cargaAPagar.proveedor_id)
            : null,
          fecha: formPagoCarga.fecha || hoyISO(),
          metodo_pago: formPagoCarga.metodo_pago,
          numero_referencia: formPagoCarga.numero_referencia.trim() || null,
          importe_total: Number(formPagoCarga.importe || 0),
          observaciones: obsFinal,
          concepto_compra: `Combustible - ${estNombre} (Carga #${cargaAPagar.id})`,
          crear_compra_administrativa: true,
          consumo_id: Number(cargaAPagar.id),
          items: [],
        }),
      });

      setCargaAPagar(null);
      await cargarDatos();
    } catch (err) {
      setError(err.message || "No se pudo registrar el pago de la carga");
    } finally {
      setGuardandoPagoCarga(false);
    }
  };

  const abrirNuevoCliente = () => {
    setClienteEditando(null);
    setFormCliente(EMPTY_CLIENTE);
    setErrorCliente("");
    setModalClienteOpen(true);
  };

  const abrirEditarCliente = (cli) => {
    setClienteEditando(cli);
    setFormCliente({
      nombre: cli.nombre || "",
      razon_social: cli.razon_social || "",
      cuit: cli.cuit || "",
      telefono: cli.telefono || "",
      mail: cli.mail || "",
      tipo_cobro: ["KILOMETRO", "LITRO", "METRO_CUBICO"].includes(
        String(cli.tipo_cobro || "").toUpperCase(),
      )
        ? String(cli.tipo_cobro).toUpperCase()
        : "KILOMETRO",
    });
    setErrorCliente("");
    setModalClienteOpen(true);
  };

  const abrirNuevaEstacionCliente = () => {
    if (!clienteActivo) return;
    setEstacionEditando(null);
    setModalEstacionOpen(true);
  };

  const handleGuardarCliente = async (e) => {
    e.preventDefault();
    setErrorCliente("");
    setGuardandoCliente(true);

    const payload = {
      nombre: formCliente.nombre.trim(),
      razon_social:
        formCliente.razon_social.trim() || formCliente.nombre.trim(),
      cuit: formCliente.cuit.trim(),
      telefono: formCliente.telefono.trim() || null,
      mail: formCliente.mail.trim() || null,
      tipo_cobro: formCliente.tipo_cobro,
    };

    try {
      const guardado = clienteEditando?.id
        ? await apiRequest(`/catalogos/clientes/${clienteEditando.id}`, {
            method: "PUT",
            body: JSON.stringify(payload),
          })
        : await apiRequest("/catalogos/clientes", {
            method: "POST",
            body: JSON.stringify(payload),
          });

      await cargarDatos();
      setModalClienteOpen(false);
      if (guardado?.id) {
        setClienteSeleccionadoId(guardado.id);
      }
    } catch (err) {
      setErrorCliente(err.message || "No se pudo guardar el cliente");
    } finally {
      setGuardandoCliente(false);
    }
  };

  const handleCambiarEstadoCliente = async (cli, nuevoActivo) => {
    try {
      await apiRequest(`/catalogos/clientes/${cli.id}/estado`, {
        method: "PATCH",
        body: JSON.stringify({ activo: nuevoActivo }),
      });

      setClientes((prev) =>
        prev.map((c) =>
          Number(c.id) === Number(cli.id) ? { ...c, activo: nuevoActivo } : c,
        ),
      );

      if (nuevoActivo === 0) {
        setModalClienteOpen(false);
        if (Number(clienteSeleccionadoId) === Number(cli.id)) {
          setClienteSeleccionadoId(null);
        }
      }
    } catch (err) {
      setError(err.message || "No se pudo actualizar el estado del cliente");
    }
  };
  const handleEstacionGuardada = async (ubicacionData) => {
    if (!clienteActivo) return;

    const nombreSincronizado = String(
      ubicacionData?.nombre || estacionEditando?.nombre_estacion || "",
    ).trim();

    const bodyBase = {
      cliente_id: clienteActivo.id,
      ubicacion_id: ubicacionData?.id ?? estacionEditando?.ubicacion_id ?? null,
      nombre_estacion: nombreSincronizado,
      cuit_estacion:
        estacionEditando?.cuit_estacion || clienteActivo.cuit || null,
      direccion: ubicacionData?.direccion ?? null,
      localidad: ubicacionData?.localidad ?? null,
      latitud: ubicacionData?.latitud ?? null,
      longitud: ubicacionData?.longitud ?? null,
    };

    try {
      if (estacionEditando?.id) {
        await apiRequest(
          `/catalogos/estaciones-cliente/${estacionEditando.id}`,
          {
            method: "PUT",
            body: JSON.stringify(bodyBase),
          },
        );
      } else {
        await apiRequest("/catalogos/estaciones-cliente", {
          method: "POST",
          body: JSON.stringify(bodyBase),
        });
      }
      await cargarDatos();
    } catch {
      await cargarDatos();
    }
  };
  const esSaldoPositivo = resumenCuenta.saldoNeto > 0.01;
  const esSaldoNegativo = resumenCuenta.saldoNeto < -0.01;
  const esChequeCobro = ["CHEQUE", "ECHEQ"].includes(
    String(formCobroViaje.tipo_pago || "").toUpperCase(),
  );
  const esChequePagoCarga = ["CHEQUE", "ECHEQ"].includes(
    String(formPagoCarga.metodo_pago || "").toUpperCase(),
  );

  return (
    <div className="space-y-6">
      {/* Encabezado unificado del módulo Clientes */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-sky-900 via-blue-800 to-indigo-700 text-white p-5 sm:p-6 shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
            {clienteActivo && (
              <button
                type="button"
                onClick={() => setClienteSeleccionadoId(null)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-bold bg-white/15 hover:bg-white/25 text-white border border-white/25 transition cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                Clientes
              </button>
            )}

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight truncate">
              {clienteActivo ? clienteActivo.nombre : "Clientes"}
            </h1>

            {!clienteActivo && (
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-4 h-4 text-sky-200 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Buscar cliente, CUIT o cobro..."
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 rounded-2xl bg-white/95 text-slate-900 placeholder:text-slate-400 border border-white/40 text-sm shadow-2xs focus:outline-none focus:ring-2 focus:ring-amber-300"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!clienteActivo && (
              <div className="relative" ref={dropdownInactivosRef}>
                <div className="inline-flex items-center rounded-2xl bg-white/95 border border-white/40 shadow-2xs overflow-hidden text-xs font-bold">
                  <span className="px-3 py-2 text-emerald-800 bg-emerald-50">
                    {clientesActivos.length}{" "}
                    {clientesActivos.length === 1 ? "activo" : "activos"}
                  </span>

                  <button
                    type="button"
                    onClick={() => setInactivosOpen((prev) => !prev)}
                    title="Ver clientes inactivos para reactivar"
                    className="inline-flex items-center gap-1 px-3 py-2 text-amber-900 bg-amber-50 hover:bg-amber-100 border-l border-slate-200 transition cursor-pointer"
                  >
                    <span>
                      {clientesInactivos.length}{" "}
                      {clientesInactivos.length === 1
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
                        Clientes inactivos ({clientesInactivos.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setInactivosOpen(false)}
                        className="text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {clientesInactivos.length === 0 ? (
                      <p className="px-4 py-4 text-xs text-slate-500 text-center">
                        No hay clientes inactivos.
                      </p>
                    ) : (
                      <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                        {clientesInactivos.map((cli) => (
                          <div
                            key={cli.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-800 truncate">
                                {cli.nombre}
                              </p>
                              {cli.cuit && (
                                <p className="text-[11px] font-mono text-slate-500">
                                  {cli.cuit}
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => handleCambiarEstadoCliente(cli, 1)}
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
            )}

            {clienteActivo ? (
              <button
                type="button"
                onClick={abrirNuevaEstacionCliente}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-sm transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Nueva estación de servicio
              </button>
            ) : (
              <button
                type="button"
                onClick={abrirNuevoCliente}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-sm transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Nuevo cliente
              </button>
            )}
          </div>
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
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {!clienteActivo ? (
        loading ? (
          <p className="text-sm text-slate-500 py-6">Cargando clientes...</p>
        ) : clientesFiltrados.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-3">
            <p className="text-sm text-slate-500">
              No hay clientes activos para mostrar.
            </p>
            <button
              type="button"
              onClick={abrirNuevoCliente}
              className="neuro-btn-add inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Agregar cliente
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {clientesFiltrados.map((cli, idx) => {
              const cantEst = estaciones.filter(
                (e) => Number(e.cliente_id) === Number(cli.id),
              ).length;
              const cantEnProceso =
                viajesEnProcesoPorCliente.get(Number(cli.id)) || 0;
              const estiloColor =
                ESTILOS_TARJETA_CLIENTE[idx % ESTILOS_TARJETA_CLIENTE.length];

              return (
                <div
                  key={cli.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setClienteSeleccionadoId(cli.id);
                    setSeccionDerecha("resumen");
                    setFiltroMes("TODOS");
                    setFechaCierreSaldar(hoyISO());
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setClienteSeleccionadoId(cli.id);
                      setSeccionDerecha("resumen");
                      setFiltroMes("TODOS");
                      setFechaCierreSaldar(hoyISO());
                    }
                  }}
                  className={`text-left p-5 rounded-3xl border shadow-xs hover:shadow-md transform hover:scale-[1.02] transition-all duration-200 flex flex-col justify-between gap-4 cursor-pointer ${estiloColor}`}
                >
                  <div className="space-y-2">
                    <div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/90 text-slate-700 border border-slate-200">
                        <IconoTipoCobro tipo={cli.tipo_cobro} />
                        {etiquetaTipoCobro(cli.tipo_cobro)}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h2 className="text-lg sm:text-xl font-extrabold text-slate-800 leading-snug">
                        {cli.nombre}
                      </h2>
                      {cli.razon_social && cli.razon_social !== cli.nombre && (
                        <p className="text-xs font-medium text-slate-600 truncate">
                          {cli.razon_social}
                        </p>
                      )}
                      {cli.cuit && (
                        <p className="text-xs text-slate-500 font-mono">
                          CUIT: {cli.cuit}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-900/5 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-white/85 border border-slate-200/80 text-slate-700">
                      <Fuel className="w-3.5 h-3.5 text-sky-600" />
                      {cantEst} {cantEst === 1 ? "estación" : "estaciones"}
                    </span>

                    {cantEnProceso > 0 && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/15 border border-amber-400/70 text-amber-900">
                        <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                        <Truck className="w-3.5 h-3.5 text-amber-700" />
                        {cantEnProceso === 1
                          ? "Viaje en proceso"
                          : `${cantEnProceso} viajes en proceso`}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 space-y-5">
            {/* Tarjeta del cliente con lapicito de editar */}
            <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700 bg-sky-50 px-2.5 py-0.5 rounded-full">
                      Cliente
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200">
                      <IconoTipoCobro tipo={clienteActivo.tipo_cobro} />
                      {etiquetaTipoCobro(clienteActivo.tipo_cobro)}
                    </span>
                  </div>

                  <h2 className="text-lg font-bold text-slate-800 mt-1.5 truncate">
                    {clienteActivo.nombre}
                  </h2>
                  {clienteActivo.razon_social && (
                    <p className="text-xs text-slate-500 truncate">
                      Razón social: {clienteActivo.razon_social}
                    </p>
                  )}
                  {clienteActivo.cuit && (
                    <p className="text-xs font-mono text-slate-600 mt-0.5">
                      CUIT: {clienteActivo.cuit}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => abrirEditarCliente(clienteActivo)}
                  className="p-1.5 rounded-xl text-slate-700 hover:bg-slate-200/70 shrink-0 cursor-pointer"
                  title="Editar cliente"
                >
                  <Pencil className="w-4 h-4" />
                </button>
              </div>

              {(clienteActivo.telefono || clienteActivo.mail) && (
                <div className="space-y-1.5 pt-2 border-t border-slate-100 text-xs text-slate-600">
                  {clienteActivo.telefono && (
                    <p className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span>{clienteActivo.telefono}</span>
                    </p>
                  )}
                  {clienteActivo.mail && (
                    <p className="flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      <span className="truncate">{clienteActivo.mail}</span>
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Fuel className="w-4 h-4 text-sky-700" />
                <h3 className="text-base font-bold text-slate-800">
                  Estaciones ({estacionesCliente.length})
                </h3>
              </div>

              {estacionesCliente.length === 0 ? (
                <p className="text-xs sm:text-sm text-slate-500 py-3">
                  Sin estaciones cargadas para este cliente.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {estacionesCliente.map((est) => (
                    <div
                      key={est.id}
                      className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-bold text-slate-800 text-sm truncate">
                          {est.nombre_estacion ||
                            est.ubicacion_nombre ||
                            "Estación"}
                        </p>
                        {est.cuit_estacion && (
                          <p className="text-[11px] font-mono text-slate-500">
                            CUIT: {est.cuit_estacion}
                          </p>
                        )}
                        <p className="text-xs text-slate-600 flex items-center gap-1 truncate pt-0.5">
                          <MapPin className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                          <span className="truncate">
                            {est.direccion || "Sin dirección"}
                            {est.localidad ? ` · ${est.localidad}` : ""}
                          </span>
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setEstacionEditando(est);
                          setModalEstacionOpen(true);
                        }}
                        className="p-1.5 rounded-xl text-slate-700 hover:bg-slate-200/70 shrink-0 cursor-pointer"
                        title="Editar estación"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-8 bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSeccionDerecha("resumen")}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-2xl text-xs font-semibold transition cursor-pointer ${
                    seccionDerecha === "resumen"
                      ? "neuro-btn-active text-white"
                      : "neuro-btn text-slate-700"
                  }`}
                >
                  <Receipt className="w-3.5 h-3.5" />
                  Resumen ({viajesResumenFiltrados.length} v. ·{" "}
                  {cargasResumenFiltradas.length} c.)
                </button>

                <button
                  type="button"
                  onClick={() => setSeccionDerecha("viajes")}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-2xl text-xs font-semibold transition cursor-pointer ${
                    seccionDerecha === "viajes"
                      ? "neuro-btn-active text-white"
                      : "neuro-btn text-slate-700"
                  }`}
                >
                  <Truck className="w-3.5 h-3.5" />
                  Viajes ({viajesClienteFiltrados.length})
                </button>

                <button
                  type="button"
                  onClick={() => setSeccionDerecha("cargas")}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-2xl text-xs font-semibold transition cursor-pointer ${
                    seccionDerecha === "cargas"
                      ? "neuro-btn-active text-white"
                      : "neuro-btn text-slate-700"
                  }`}
                >
                  <Fuel className="w-3.5 h-3.5" />
                  Cargas realizadas ({cargasClienteFiltradas.length})
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-2xl px-2.5 py-1">
                  <Calendar className="w-3.5 h-3.5 text-sky-600" />
                  <input
                    type="month"
                    value={filtroMes === "TODOS" ? "" : filtroMes}
                    onChange={(e) =>
                      setFiltroMes(e.target.value || mesActualISO())
                    }
                    className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setFiltroMes((prev) =>
                      prev === "TODOS" ? mesActualISO() : "TODOS",
                    )
                  }
                  className={`px-3 py-1.5 rounded-2xl text-xs font-bold border transition cursor-pointer ${
                    filtroMes === "TODOS"
                      ? "bg-sky-600 text-white border-sky-700"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  Todo
                </button>
              </div>
            </div>

            {seccionDerecha === "resumen" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-bold font-mono border ${
                        esSaldoPositivo
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : esSaldoNegativo
                            ? "bg-rose-50 text-rose-800 border-rose-200"
                            : "bg-white text-slate-600 border-slate-200"
                      }`}
                    >
                      <Scale className="w-3.5 h-3.5" />
                      Saldo: {formatearSaldoConSigno(resumenCuenta.saldoNeto)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl px-2.5 py-1">
                      <span>Cierre:</span>
                      <input
                        type="date"
                        value={fechaCierreSaldar}
                        onChange={(e) =>
                          setFechaCierreSaldar(e.target.value || hoyISO())
                        }
                        className="bg-transparent text-xs font-semibold text-slate-800 focus:outline-none"
                      />
                    </label>

                    <button
                      type="button"
                      disabled={!resumenCuenta.tieneMovimientos || saldando}
                      onClick={abrirModalSaldar}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {saldando ? "Saldando..." : "Saldar"}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  <div className="rounded-2xl border border-sky-200/80 bg-sky-50/30 p-3 space-y-2">
                    <div className="flex items-center justify-between border-b border-sky-200/70 pb-1.5">
                      <span className="text-xs font-bold text-sky-900 flex items-center gap-1.5">
                        <Truck className="w-3.5 h-3.5 text-sky-700" />
                        Viajes sin saldar ({viajesResumenFiltrados.length})
                      </span>
                      <span className="text-xs font-extrabold text-sky-900">
                        {formatearMoneda(resumenCuenta.totalViajes)}
                      </span>
                    </div>

                    {viajesResumenFiltrados.length === 0 ? (
                      <p className="text-xs text-slate-400 py-2">
                        Sin viajes pendientes en este período.
                      </p>
                    ) : (
                      <div className="divide-y divide-sky-100">
                        {viajesResumenFiltrados.map((v) => {
                          const refPartes = [
                            v.numero_orden
                              ? `Orden #${v.numero_orden}`
                              : `Viaje #${v.id}`,
                            v.camion_patente || null,
                            v.kilometros_totales
                              ? `${Number(v.kilometros_totales)} km`
                              : null,
                          ].filter(Boolean);

                          return (
                            <div
                              key={v.id}
                              className="py-2 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-800">
                                  {formatearFecha(v.fecha_inicio_viaje)}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {refPartes.join(" · ")}
                                </p>
                              </div>
                              <span className="text-sm font-extrabold text-emerald-800 bg-white border border-emerald-300 px-2.5 py-0.5 rounded-xl shrink-0">
                                {formatearMoneda(montoDeViaje(v))}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl border border-amber-200/80 bg-amber-50/30 p-3 space-y-2">
                    <div className="flex items-center justify-between border-b border-amber-200/70 pb-1.5">
                      <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                        <Fuel className="w-3.5 h-3.5 text-amber-700" />
                        Combustibles sin saldar ({cargasResumenFiltradas.length}
                        )
                      </span>
                      <span className="text-xs font-extrabold text-amber-950">
                        {formatearMoneda(resumenCuenta.totalCargas)}
                      </span>
                    </div>

                    {cargasResumenFiltradas.length === 0 ? (
                      <p className="text-xs text-slate-400 py-2">
                        Sin combustibles pendientes en este período.
                      </p>
                    ) : (
                      <div className="divide-y divide-amber-100">
                        {cargasResumenFiltradas.map((c) => {
                          const estNombre =
                            c.estacion_nombre ||
                            c.nombre_estacion ||
                            (c.estacion_cliente_id
                              ? estacionesMap.get(Number(c.estacion_cliente_id))
                              : null) ||
                            "Estación";
                          const camionPatente =
                            c.camion_patente ||
                            (c.camion_id
                              ? camionesMap.get(Number(c.camion_id))
                              : null) ||
                            "Camión";

                          return (
                            <div
                              key={c.id}
                              className="py-2 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-800 truncate">
                                  {formatearFecha(c.fecha)} · {estNombre}
                                </p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  Camión: {camionPatente}
                                  {c.litros ? ` · ${Number(c.litros)} L` : ""}
                                </p>
                              </div>
                              <span className="text-sm font-extrabold text-rose-800 bg-white border border-rose-300 px-2.5 py-0.5 rounded-xl shrink-0">
                                {formatearMoneda(c.importe)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {seccionDerecha === "viajes" && (
              <div className="space-y-3.5">
                {viajesClienteFiltrados.length === 0 ? (
                  <p className="text-sm text-slate-500 py-6">
                    No hay viajes registrados para este cliente en el período
                    seleccionado.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-3.5">
                    {viajesClienteFiltrados.map((v) => {
                      const resumenProductos = agruparProductos(v.cargas);
                      const estiloTarjeta =
                        ESTILO_TARJETA_VIAJE[v.estado] ||
                        "bg-white border-slate-200";
                      const saldado = estaViajeSaldado(v);

                      const tituloPrincipal = formatearFecha(
                        v.fecha_inicio_viaje,
                      );

                      const choferTexto = v.chofer_nombre
                        ? `${v.chofer_nombre} ${v.chofer_apellido || ""}`.trim()
                        : `Chofer #${v.chofer_id}`;

                      const camionTexto =
                        v.camion_patente || `Camión #${v.camion_id}`;

                      return (
                        <div
                          key={v.id}
                          className={`rounded-3xl border-2 shadow-xs px-5 py-4 space-y-2 ${estiloTarjeta}`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2.5">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <h4 className="text-lg sm:text-xl font-extrabold text-slate-900">
                                {tituloPrincipal}
                              </h4>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                                  BADGE_ESTADO_VIAJE[v.estado] ||
                                  "bg-slate-100 text-slate-700 border-slate-200"
                                }`}
                              >
                                {String(v.estado || "").replace("_", " ")}
                              </span>
                              <span className="text-xs font-semibold text-sky-800 bg-white/85 border border-sky-200 px-2.5 py-0.5 rounded-full">
                                {Number(v.kilometros_totales || 0)} km
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-base font-extrabold text-emerald-800 bg-white/90 border border-emerald-200 px-3 py-0.5 rounded-xl">
                                {formatearMoneda(montoDeViaje(v))}
                              </span>

                              {saldado ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Cobrado
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => abrirModalCobrarViaje(v)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Cobrar viaje
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="text-xs sm:text-sm font-semibold text-slate-800 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                            <span>Chofer: {choferTexto}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <Truck className="w-3.5 h-3.5 text-sky-700" />
                              Camión: {camionTexto}
                            </span>

                            {resumenProductos.length > 0 && (
                              <>
                                <span>·</span>
                                <span className="inline-flex flex-wrap items-center gap-1.5">
                                  {resumenProductos.map((item) => (
                                    <span
                                      key={item.producto}
                                      className="px-2.5 py-0.5 rounded-xl bg-white/90 border border-slate-200 text-xs font-semibold text-slate-800"
                                    >
                                      {item.total} L · {item.producto}
                                    </span>
                                  ))}
                                </span>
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

            {seccionDerecha === "cargas" && (
              <div className="space-y-3">
                {cargasClienteFiltradas.length === 0 ? (
                  <p className="text-sm text-slate-500 py-6">
                    No hay cargas de combustible registradas para este cliente
                    en el período seleccionado.
                  </p>
                ) : (
                  <div className="divide-y divide-amber-100 rounded-2xl border border-amber-200/80 bg-amber-50/25 overflow-hidden">
                    {cargasClienteFiltradas.map((c) => {
                      const pagada = estaCargaPagada(c);
                      const estNombre =
                        c.estacion_nombre ||
                        c.nombre_estacion ||
                        (c.estacion_cliente_id
                          ? estacionesMap.get(Number(c.estacion_cliente_id))
                          : null) ||
                        "Estación";
                      const camionPatente =
                        c.camion_patente ||
                        (c.camion_id
                          ? camionesMap.get(Number(c.camion_id))
                          : null) ||
                        "Camión";

                      return (
                        <div
                          key={c.id}
                          className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-white/70 hover:bg-amber-50/50 transition"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-sm font-extrabold text-slate-900 truncate">
                              {formatearFecha(c.fecha)} · {estNombre}
                            </p>
                            <p className="text-xs text-slate-600 truncate">
                              Camión: {camionPatente}
                              {c.litros ? ` · ${Number(c.litros)} L` : ""}
                              {c.numero_remito
                                ? ` · Remito ${c.numero_remito}`
                                : ""}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                            <span className="text-sm font-extrabold text-rose-800 bg-white border border-rose-300 px-3 py-0.5 rounded-xl">
                              {formatearMoneda(c.importe)}
                            </span>

                            {pagada ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold bg-emerald-100 text-emerald-900 border border-emerald-300">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Pagada
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => abrirModalPagarCarga(c)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-xs transition cursor-pointer"
                              >
                                <Fuel className="w-3.5 h-3.5" />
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
            )}
          </div>
        </div>
      )}

      {/* Modal Cobrar viaje individual */}
      {viajeACobrar && clienteActivo && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 bg-emerald-50 border-b border-emerald-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-emerald-950">
                Cobrar viaje #{viajeACobrar.id} · {clienteActivo.nombre}
              </h2>
              <button
                type="button"
                onClick={() => setViajeACobrar(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleConfirmarCobroViaje}
              className="p-5 space-y-3.5 text-sm"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Fecha *
                  </label>
                  <input
                    type="date"
                    required
                    value={formCobroViaje.fecha}
                    onChange={(e) =>
                      setFormCobroViaje({
                        ...formCobroViaje,
                        fecha: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Medio de cobro *
                  </label>
                  <select
                    value={formCobroViaje.tipo_pago}
                    onChange={(e) =>
                      setFormCobroViaje({
                        ...formCobroViaje,
                        tipo_pago: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 bg-white"
                  >
                    <option value="TRANSFERENCIA">TRANSFERENCIA</option>
                    <option value="EFECTIVO">EFECTIVO</option>
                    <option value="CHEQUE">CHEQUE</option>
                    <option value="ECHEQ">ECHEQ</option>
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
                  value={formCobroViaje.importe}
                  onChange={(e) =>
                    setFormCobroViaje({
                      ...formCobroViaje,
                      importe: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-2xl border border-slate-200"
                />
              </div>

              {esChequeCobro && (
                <div className="space-y-3 p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Número de cheque / ECHEQ
                      </label>
                      <input
                        type="text"
                        value={formCobroViaje.numero_comprobante}
                        onChange={(e) =>
                          setFormCobroViaje({
                            ...formCobroViaje,
                            numero_comprobante: e.target.value,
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
                        value={formCobroViaje.banco}
                        onChange={(e) =>
                          setFormCobroViaje({
                            ...formCobroViaje,
                            banco: e.target.value,
                          })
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
                      value={formCobroViaje.fecha_vencimiento}
                      onChange={(e) =>
                        setFormCobroViaje({
                          ...formCobroViaje,
                          fecha_vencimiento: e.target.value,
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Observaciones
                </label>
                <input
                  type="text"
                  placeholder="Opcional"
                  value={formCobroViaje.observaciones}
                  onChange={(e) =>
                    setFormCobroViaje({
                      ...formCobroViaje,
                      observaciones: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-xs"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setViajeACobrar(null)}
                  className="px-4 py-2 rounded-2xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoCobroViaje}
                  className="px-4 py-2 rounded-2xl font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-40 cursor-pointer"
                >
                  {guardandoCobroViaje ? "Guardando..." : "Guardar cobro"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Pagar carga de combustible individual */}
      {cargaAPagar && clienteActivo && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 bg-amber-50 border-b border-amber-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-amber-950">
                Pagar carga #{cargaAPagar.id} · {clienteActivo.nombre}
              </h2>
              <button
                type="button"
                onClick={() => setCargaAPagar(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleConfirmarPagoCarga}
              className="p-5 space-y-3.5 text-sm"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Fecha *
                  </label>
                  <input
                    type="date"
                    required
                    value={formPagoCarga.fecha}
                    onChange={(e) =>
                      setFormPagoCarga({
                        ...formPagoCarga,
                        fecha: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Medio de pago *
                  </label>
                  <select
                    value={formPagoCarga.metodo_pago}
                    onChange={(e) =>
                      setFormPagoCarga({
                        ...formPagoCarga,
                        metodo_pago: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 bg-white"
                  >
                    <option value="TRANSFERENCIA">TRANSFERENCIA</option>
                    <option value="EFECTIVO">EFECTIVO</option>
                    <option value="CHEQUE">CHEQUE</option>
                    <option value="ECHEQ">ECHEQ</option>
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
                  value={formPagoCarga.importe}
                  onChange={(e) =>
                    setFormPagoCarga({
                      ...formPagoCarga,
                      importe: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-2xl border border-slate-200"
                />
              </div>

              {esChequePagoCarga ? (
                <div className="space-y-3 p-3 rounded-2xl bg-amber-50/70 border border-amber-200">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Número de cheque / ECHEQ
                      </label>
                      <input
                        type="text"
                        value={formPagoCarga.numero_referencia}
                        onChange={(e) =>
                          setFormPagoCarga({
                            ...formPagoCarga,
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
                        value={formPagoCarga.banco}
                        onChange={(e) =>
                          setFormPagoCarga({
                            ...formPagoCarga,
                            banco: e.target.value,
                          })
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
                      value={formPagoCarga.fecha_vencimiento}
                      onChange={(e) =>
                        setFormPagoCarga({
                          ...formPagoCarga,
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
                    placeholder="Opcional"
                    value={formPagoCarga.numero_referencia}
                    onChange={(e) =>
                      setFormPagoCarga({
                        ...formPagoCarga,
                        numero_referencia: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Observaciones
                </label>
                <input
                  type="text"
                  placeholder="Opcional"
                  value={formPagoCarga.observaciones}
                  onChange={(e) =>
                    setFormPagoCarga({
                      ...formPagoCarga,
                      observaciones: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-xs"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCargaAPagar(null)}
                  className="px-4 py-2 rounded-2xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoPagoCarga}
                  className="px-4 py-2 rounded-2xl font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-40 cursor-pointer"
                >
                  {guardandoPagoCarga ? "Guardando..." : "Confirmar pago"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de confirmación para Saldar cuenta */}
      {confirmSaldarOpen && clienteActivo && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-800">
                Registrar saldado · {clienteActivo.nombre}
              </h2>
              <button
                type="button"
                onClick={() => setConfirmSaldarOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-sm">
              <p className="text-slate-600 text-xs">
                Fecha de cierre:{" "}
                <strong className="text-slate-900">
                  {formatearFecha(fechaCierreSaldar)}
                </strong>
                . Quedarán registrados cada viaje y cada carga de combustible
                con el medio de pago elegido.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Medio de pago *
                  </label>
                  <select
                    value={metodoPagoSaldar}
                    onChange={(e) => setMetodoPagoSaldar(e.target.value)}
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 bg-white text-xs font-semibold"
                  >
                    <option value="TRANSFERENCIA">TRANSFERENCIA</option>
                    <option value="EFECTIVO">EFECTIVO</option>
                    <option value="CHEQUE">CHEQUE</option>
                    <option value="ECHEQ">ECHEQ</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nro. comprobante / referencia
                  </label>
                  <input
                    type="text"
                    value={comprobanteSaldar}
                    onChange={(e) => setComprobanteSaldar(e.target.value)}
                    placeholder="Opcional"
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-48 overflow-y-auto">
                <div className="rounded-2xl border border-sky-200/80 bg-sky-50/30 p-3 space-y-1.5">
                  <p className="text-xs font-bold text-sky-900">
                    Viajes ({viajesResumenFiltrados.length})
                  </p>
                  {viajesResumenFiltrados.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      Sin viajes pendientes.
                    </p>
                  ) : (
                    viajesResumenFiltrados.map((v) => (
                      <div
                        key={v.id}
                        className="flex items-center justify-between gap-2 text-xs border-b border-sky-100/70 pb-1 last:border-none"
                      >
                        <span className="truncate text-slate-700">
                          #{v.id} · {formatearFecha(v.fecha_inicio_viaje)}
                        </span>
                        <span className="font-mono font-bold text-slate-900 shrink-0">
                          {formatearMoneda(montoDeViaje(v))}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <div className="rounded-2xl border border-amber-200/80 bg-amber-50/30 p-3 space-y-1.5">
                  <p className="text-xs font-bold text-amber-900">
                    Cargas combustible ({cargasResumenFiltradas.length})
                  </p>
                  {cargasResumenFiltradas.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      Sin cargas pendientes.
                    </p>
                  ) : (
                    cargasResumenFiltradas.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-2 text-xs border-b border-amber-100/70 pb-1 last:border-none"
                      >
                        <span className="truncate text-slate-700">
                          #{c.id} · {formatearFecha(c.fecha)}
                        </span>
                        <span className="font-mono font-bold text-slate-900 shrink-0">
                          {formatearMoneda(c.importe)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmSaldarOpen(false)}
                  className="px-4 py-2 rounded-2xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={ejecutarSaldarCuenta}
                  className="neuro-btn-add px-4 py-2 rounded-2xl font-semibold text-white cursor-pointer"
                >
                  Confirmar y registrar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {modalClienteOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <h2 className="text-base font-bold text-slate-800">
                {clienteEditando ? "Editar cliente" : "Nuevo cliente"}
              </h2>
              <button
                type="button"
                onClick={() => setModalClienteOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleGuardarCliente} className="p-5 space-y-4">
              {errorCliente && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {errorCliente}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nombre *
                </label>
                <input
                  type="text"
                  required
                  value={formCliente.nombre}
                  onChange={(e) =>
                    setFormCliente({ ...formCliente, nombre: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-2xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Razón social *
                </label>
                <input
                  type="text"
                  required
                  value={formCliente.razon_social}
                  onChange={(e) =>
                    setFormCliente({
                      ...formCliente,
                      razon_social: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-2xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Tipo de cobro *
                </label>
                <select
                  required
                  value={formCliente.tipo_cobro}
                  onChange={(e) =>
                    setFormCliente({
                      ...formCliente,
                      tipo_cobro: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-2xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                >
                  {TIPOS_COBRO.map((op) => (
                    <option key={op.value} value={op.value}>
                      {op.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    CUIT *
                  </label>
                  <input
                    type="text"
                    required
                    value={formCliente.cuit}
                    onChange={(e) =>
                      setFormCliente({ ...formCliente, cuit: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Teléfono
                  </label>
                  <input
                    type="text"
                    value={formCliente.telefono}
                    onChange={(e) =>
                      setFormCliente({
                        ...formCliente,
                        telefono: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  value={formCliente.mail}
                  onChange={(e) =>
                    setFormCliente({ ...formCliente, mail: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-2xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                {clienteEditando ? (
                  <button
                    type="button"
                    onClick={() =>
                      handleCambiarEstadoCliente(clienteEditando, 0)
                    }
                    className="px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition cursor-pointer"
                  >
                    Dejar inactivo
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalClienteOpen(false)}
                    className="px-4 py-2 rounded-2xl text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardandoCliente}
                    className="neuro-btn-add inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    {guardandoCliente ? "Guardando..." : "Guardar"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <NuevaUbicacionModal
        key={
          estacionEditando?.id ||
          `nueva-estacion-${clienteActivo?.id || "sin-cli"}`
        }
        open={modalEstacionOpen}
        onClose={() => {
          setModalEstacionOpen(false);
          setEstacionEditando(null);
        }}
        defaultTipo="ESTACION"
        ubicacionInicial={
          estacionEditando
            ? {
                id: estacionEditando.ubicacion_id || null,
                nombre: estacionEditando.nombre_estacion || "",
                tipo: "ESTACION",
                direccion: estacionEditando.direccion || "",
                localidad: estacionEditando.localidad || "",
                latitud: estacionEditando.latitud ?? null,
                longitud: estacionEditando.longitud ?? null,
              }
            : null
        }
        tituloPersonalizado={
          estacionEditando ? "Editar estación" : "Nueva estación de servicio"
        }
        onSaved={handleEstacionGuardada}
      />
    </div>
  );
}
