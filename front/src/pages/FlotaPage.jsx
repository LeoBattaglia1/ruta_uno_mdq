import { useEffect, useMemo, useRef, useState } from "react";
import {
  Truck,
  Plus,
  Search,
  ArrowLeft,
  Calendar,
  Fuel,
  Wrench,
  Save,
  X,
  Pencil,
  ChevronDown,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Gauge,
  History,
  UserCheck,
} from "lucide-react";
import { apiRequest } from "../api/client";

function hoyISO() {
  return new Date().toISOString().slice(0, 10);
}

const EMPTY_CAMION = {
  patente: "",
  marca_modelo: "",
  anio: "",
  kilometros_actuales: "",
  vencimiento_vtv: "",
  vencimiento_seguro: "",
  vencimiento_habilitacion: "",
};

function crearFormCombustibleInicial(camionId = "", choferId = "") {
  return {
    camion_id: camionId ? String(camionId) : "",
    chofer_id: choferId ? String(choferId) : "",
    cliente_id: "",
    estacion_cliente_id: "",
    ubicacion_id: "",
    proveedor_id: "",
    fecha: hoyISO(),
    numero_remito: "",
    litros: "",
    kilometros: "",
    observaciones: "",
  };
}

const EMPTY_SERVICE = {
  fecha: hoyISO(),
  tipo: "SERVICE",
  proveedor_id: "",
  kilometros: "",
  proximo_service_km: "",
  detalle: "",
  observaciones: "",
};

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

function evaluarVencimientosCamion(camion) {
  const docs = [
    { nombre: "VTV", valor: camion?.vencimiento_vtv },
    { nombre: "Seguro", valor: camion?.vencimiento_seguro },
    { nombre: "Hab.", valor: camion?.vencimiento_habilitacion },
  ];

  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);

  let hayVencido = false;
  let hayProximo = false;

  const items = docs.map((d) => {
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
      boxClass: "bg-rose-50 border-rose-400 text-rose-950 ring-2 ring-rose-200",
      badgeClass: "bg-rose-600 text-white",
      alerta: true,
    };
  }
  if (hayProximo) {
    return {
      label: "Por vencer",
      items,
      boxClass:
        "bg-amber-50 border-amber-400 text-amber-950 ring-2 ring-amber-200",
      badgeClass: "bg-amber-500 text-white",
      alerta: false,
    };
  }
  return {
    label: "Al día",
    items,
    boxClass: "bg-emerald-50/90 border-emerald-300 text-emerald-950",
    badgeClass: "bg-emerald-600 text-white",
    alerta: false,
  };
}

export default function FlotaPage() {
  const [camiones, setCamiones] = useState([]);
  const [choferes, setChoferes] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [estaciones, setEstaciones] = useState([]);
  const [proveedores, setProveedores] = useState([]);
  const [viajes, setViajes] = useState([]);
  const [consumos, setConsumos] = useState([]);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [camionSeleccionadoId, setCamionSeleccionadoId] = useState(null);
  const [busqueda, setBusqueda] = useState("");
  const [mesFiltro, setMesFiltro] = useState(mesActualISO);
  const [inactivosOpen, setInactivosOpen] = useState(false);
  const dropdownInactivosRef = useRef(null);

  // Modal Camión (incluye renovación de vencimientos)
  const [modalCamionOpen, setModalCamionOpen] = useState(false);
  const [camionEditando, setCamionEditando] = useState(null);
  const [formCamion, setFormCamion] = useState(EMPTY_CAMION);
  const [guardandoCamion, setGuardandoCamion] = useState(false);
  const [errorCamion, setErrorCamion] = useState("");

  // Modal Cargar Combustible desde pantalla principal
  const [modalCombustibleOpen, setModalCombustibleOpen] = useState(false);
  const [formCombustible, setFormCombustible] = useState(() =>
    crearFormCombustibleInicial(),
  );
  const [mostrarObservacionCombustible, setMostrarObservacionCombustible] =
    useState(false);
  const [guardandoCombustible, setGuardandoCombustible] = useState(false);
  const [errorCombustible, setErrorCombustible] = useState("");

  // Historial de combustible en detalle de camión
  const [mostrarHistorialCombustible, setMostrarHistorialCombustible] =
    useState(false);

  // Formulario nuevo service en detalle de camión
  const [mostrarFormService, setMostrarFormService] = useState(false);
  const [formService, setFormService] = useState(EMPTY_SERVICE);
  const [guardandoService, setGuardandoService] = useState(false);

  const cargarDatos = async () => {
    setLoading(true);
    setError("");
    try {
      const [cms, chs, clis, ests, provs, vjs, cons, srvs] = await Promise.all([
        apiRequest("/flota/camiones?incluirInactivos=1").catch(() =>
          apiRequest("/flota/camiones"),
        ),
        apiRequest("/flota/choferes").catch(() => []),
        apiRequest("/catalogos/clientes").catch(() => []),
        apiRequest("/catalogos/estaciones-cliente").catch(() => []),
        apiRequest("/catalogos/proveedores").catch(() => []),
        apiRequest("/viajes").catch(() => []),
        apiRequest("/flota/consumos").catch(() => []),
        apiRequest("/flota/services").catch(() => []),
      ]);
      setCamiones(Array.isArray(cms) ? cms : []);
      setChoferes(Array.isArray(chs) ? chs : []);
      setClientes(Array.isArray(clis) ? clis : []);
      setEstaciones(Array.isArray(ests) ? ests : []);
      setProveedores(Array.isArray(provs) ? provs : []);
      setViajes(Array.isArray(vjs) ? vjs : []);
      setConsumos(Array.isArray(cons) ? cons : []);
      setServices(Array.isArray(srvs) ? srvs : []);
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

  const camionesActivos = useMemo(
    () => camiones.filter((c) => Number(c.activo ?? 1) === 1),
    [camiones],
  );

  const camionesInactivos = useMemo(
    () => camiones.filter((c) => Number(c.activo ?? 1) === 0),
    [camiones],
  );

  const camionesFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return camionesActivos;
    return camionesActivos.filter((c) => {
      const patente = String(c.patente || "").toLowerCase();
      const modelo = String(c.marca_modelo || "").toLowerCase();
      return patente.includes(q) || modelo.includes(q);
    });
  }, [camionesActivos, busqueda]);

  const camionActivo = useMemo(
    () =>
      camiones.find((c) => Number(c.id) === Number(camionSeleccionadoId)) ||
      null,
    [camiones, camionSeleccionadoId],
  );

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
      proveedores.filter(
        (p) =>
          Number(p.activo ?? 1) === 1 &&
          String(p.rubro || "").toUpperCase() !== "ESTACION_SERVICIO",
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

  const totalLitrosTrasladadosMes = useMemo(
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
    setMostrarFormService(false);
  };

  const abrirNuevoCamion = () => {
    setCamionEditando(null);
    setFormCamion(EMPTY_CAMION);
    setErrorCamion("");
    setModalCamionOpen(true);
  };

  const abrirEditarCamion = (cm) => {
    setCamionEditando(cm);
    setFormCamion({
      patente: cm.patente || "",
      marca_modelo: cm.marca_modelo || "",
      anio: cm.anio != null ? String(cm.anio) : "",
      kilometros_actuales:
        cm.kilometros_actuales != null ? String(cm.kilometros_actuales) : "",
      vencimiento_vtv: cm.vencimiento_vtv
        ? String(cm.vencimiento_vtv).slice(0, 10)
        : "",
      vencimiento_seguro: cm.vencimiento_seguro
        ? String(cm.vencimiento_seguro).slice(0, 10)
        : "",
      vencimiento_habilitacion: cm.vencimiento_habilitacion
        ? String(cm.vencimiento_habilitacion).slice(0, 10)
        : "",
    });
    setErrorCamion("");
    setModalCamionOpen(true);
  };

  const abrirModalCombustible = () => {
    const primerCamion = camionesActivos[0] || null;
    const camionIdDefecto = primerCamion ? String(primerCamion.id) : "";
    const choferIdDefecto = primerCamion
      ? choferHabitualPorCamion.get(Number(primerCamion.id)) || ""
      : "";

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
      estacion_cliente_id: unicaEstacion ? String(unicaEstacion.id) : "",
      ubicacion_id: unicaEstacion?.ubicacion_id
        ? String(unicaEstacion.ubicacion_id)
        : "",
      proveedor_id: provId ? String(provId) : "",
    }));
  };

  const handleSeleccionarEstacionCombustible = (nuevaEstacionId) => {
    if (!nuevaEstacionId) {
      setFormCombustible((prev) => ({
        ...prev,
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
      estacion_cliente_id: String(nuevaEstacionId),
      ubicacion_id: estacionObj?.ubicacion_id
        ? String(estacionObj.ubicacion_id)
        : "",
      cliente_id: cliId,
      proveedor_id: provId ? String(provId) : "",
    }));
  };

  const handleGuardarCamion = async (e) => {
    e.preventDefault();
    setErrorCamion("");
    setGuardandoCamion(true);

    const payload = {
      patente: formCamion.patente.trim().toUpperCase(),
      marca_modelo: formCamion.marca_modelo.trim() || null,
      anio: formCamion.anio ? Number(formCamion.anio) : null,
      kilometros_actuales: formCamion.kilometros_actuales
        ? Number(formCamion.kilometros_actuales)
        : 0,
      vencimiento_vtv: formCamion.vencimiento_vtv || null,
      vencimiento_seguro: formCamion.vencimiento_seguro || null,
      vencimiento_habilitacion: formCamion.vencimiento_habilitacion || null,
    };

    try {
      if (camionEditando?.id) {
        await apiRequest(`/flota/camiones/${camionEditando.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest("/flota/camiones", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      await cargarDatos();
      setModalCamionOpen(false);
    } catch (err) {
      setErrorCamion(err.message || "No se pudo guardar el camión");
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

    setGuardandoCombustible(true);
    try {
      const payload = {
        camion_id: Number(formCombustible.camion_id),
        chofer_id: formCombustible.chofer_id
          ? Number(formCombustible.chofer_id)
          : null,
        cliente_id: formCombustible.cliente_id
          ? Number(formCombustible.cliente_id)
          : null,
        estacion_cliente_id: formCombustible.estacion_cliente_id
          ? Number(formCombustible.estacion_cliente_id)
          : null,
        ubicacion_id: formCombustible.ubicacion_id
          ? Number(formCombustible.ubicacion_id)
          : null,
        proveedor_id: formCombustible.proveedor_id
          ? Number(formCombustible.proveedor_id)
          : null,
        fecha: formCombustible.fecha || hoyISO(),
        numero_remito: formCombustible.numero_remito.trim() || null,
        litros: Number(formCombustible.litros),
        kilometros: formCombustible.kilometros
          ? Number(formCombustible.kilometros)
          : null,
        observaciones: mostrarObservacionCombustible
          ? formCombustible.observaciones.trim() || null
          : null,
      };
      const creada = await apiRequest("/flota/consumos", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setConsumos((prev) => [
        creada?.id ? creada : { ...payload, id: Date.now() },
        ...prev,
      ]);
      setModalCombustibleOpen(false);
    } catch (err) {
      setErrorCombustible(
        err.message || "No se pudo registrar el movimiento de combustible",
      );
    } finally {
      setGuardandoCombustible(false);
    }
  };

  const handleCrearService = async (e) => {
    e.preventDefault();
    if (!camionActivo) return;
    setGuardandoService(true);
    try {
      const provObj = formService.proveedor_id
        ? mapaProveedores.get(Number(formService.proveedor_id))
        : null;

      const payload = {
        camion_id: Number(camionActivo.id),
        proveedor_id: formService.proveedor_id
          ? Number(formService.proveedor_id)
          : null,
        fecha: formService.fecha || hoyISO(),
        tipo: formService.tipo,
        kilometros: formService.kilometros
          ? Number(formService.kilometros)
          : null,
        proximo_service_km: formService.proximo_service_km
          ? Number(formService.proximo_service_km)
          : null,
        detalle: formService.detalle.trim(),
        observaciones: formService.observaciones.trim() || null,
      };
      const creado = await apiRequest("/flota/services", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setServices((prev) => [
        {
          ...payload,
          id: creado?.id || Date.now(),
          proveedor_nombre: creado?.proveedor_nombre || provObj?.nombre || null,
        },
        ...prev,
      ]);
      setFormService(EMPTY_SERVICE);
      setMostrarFormService(false);
    } catch (err) {
      setError(err.message || "No se pudo registrar el service");
    } finally {
      setGuardandoService(false);
    }
  };

  const vencimientoCamionActivo = useMemo(
    () => (camionActivo ? evaluarVencimientosCamion(camionActivo) : null),
    [camionActivo],
  );

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
          {camionActivo && (
            <button
              type="button"
              onClick={() => setCamionSeleccionadoId(null)}
              className="neuro-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Flota
            </button>
          )}

          <h1 className="text-2xl sm:text-3xl font-bold text-slate-800 shrink-0">
            {camionActivo
              ? `${camionActivo.patente} ${camionActivo.marca_modelo ? `· ${camionActivo.marca_modelo}` : ""}`
              : "Flota"}
          </h1>

          {!camionActivo && (
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Buscar patente o modelo..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-2xl bg-white border border-slate-200 text-sm shadow-2xs focus:outline-none focus:ring-2 focus:ring-sky-400"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!camionActivo ? (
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
                  <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-white border border-slate-200 shadow-xl z-40 overflow-hidden">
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
                                {cm.patente}
                              </p>
                              {cm.marca_modelo && (
                                <p className="text-[11px] text-slate-500 truncate">
                                  {cm.marca_modelo}
                                </p>
                              )}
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
                onClick={abrirModalCombustible}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition cursor-pointer"
              >
                <Fuel className="w-4 h-4" />
                Registrar traslado / carga
              </button>

              <button
                type="button"
                onClick={abrirNuevoCamion}
                className="neuro-btn-add inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-semibold text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Nuevo camión
              </button>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => abrirEditarCamion(camionActivo)}
                className="neuro-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                Vencimientos y datos
              </button>

              <div className="flex items-center gap-2 bg-white px-3.5 py-1.5 rounded-2xl border border-slate-200 shadow-2xs">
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
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* PASO 1: Tarjetas de Camiones */}
      {!camionActivo ? (
        loading ? (
          <p className="text-sm text-slate-500 py-6">Cargando flota...</p>
        ) : camionesFiltrados.length === 0 ? (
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
            {camionesFiltrados.map((cm, idx) => {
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

              const vencInfo = evaluarVencimientosCamion(cm);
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
                            abrirEditarCamion(cm);
                          }}
                          title="Editar camión y vencimientos"
                          className="absolute top-2.5 right-2.5 p-2 rounded-xl bg-white/90 hover:bg-white text-slate-700 shadow-sm transition cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        <Truck className="w-7 h-7 text-sky-400 mb-1" />
                        <span className="text-2xl font-black tracking-widest uppercase">
                          {cm.patente}
                        </span>
                      </div>

                      <div className="px-3.5 pt-3 pb-2 text-center border-b border-slate-100">
                        <p className="text-xs font-bold uppercase tracking-wider text-sky-700 truncate">
                          {cm.marca_modelo || "Unidad de flota"}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {cm.anio ? `Año ${cm.anio}` : "Año sin cargar"}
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

                    {/* Vencimientos de VTV, Seguro y Habilitación */}
                    <div className="p-3 pt-1">
                      <div
                        className={`rounded-2xl border-2 px-3 py-2 space-y-1.5 ${vencInfo.boxClass}`}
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
                                      : ""
                                }`}
                              >
                                {item.estadoTexto}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* PASO 2: Operación del camión (sin dinero) */
        <div className="space-y-6">
          {/* Vencimientos vigentes del camión */}
          {vencimientoCamionActivo && (
            <div
              className={`rounded-3xl border-2 p-4 flex flex-wrap items-center justify-between gap-3 ${vencimientoCamionActivo.boxClass}`}
            >
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs sm:text-sm">
                <span className="font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                  {vencimientoCamionActivo.alerta ? (
                    <ShieldAlert className="w-4 h-4" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  Vencimientos ({vencimientoCamionActivo.label}):
                </span>
                {vencimientoCamionActivo.items.map((item) => (
                  <span key={item.nombre}>
                    <strong>{item.nombre}:</strong> {item.estadoTexto}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => abrirEditarCamion(camionActivo)}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white/90 hover:bg-white text-slate-800 border border-slate-200 cursor-pointer"
              >
                Renovar / actualizar fechas
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
            {/* Viajes y KM realizados */}
            <div className="md:col-span-4 rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-700 text-white p-4 shadow-sm flex flex-col justify-between space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-100">
                  Viajes y recorridos
                </span>
                <Gauge className="w-4 h-4 text-indigo-200" />
              </div>
              <p className="text-2xl font-black">
                {viajesCamionMes.length}{" "}
                {viajesCamionMes.length === 1 ? "viaje" : "viajes"}
              </p>
              <div className="pt-1.5 border-t border-white/15 text-xs text-indigo-100">
                KM recorridos:{" "}
                <strong>{totalKmViajesMes.toLocaleString("es-AR")} km</strong>
              </div>
            </div>

            {/* Combustible trasladado y viajes */}
            <div className="md:col-span-4 rounded-3xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-4 shadow-sm flex flex-col justify-between space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
                  Combustible trasladado
                </span>
                <Fuel className="w-4 h-4 text-emerald-200" />
              </div>
              <div>
                <p className="text-2xl font-black">
                  {totalLitrosTrasladadosMes.toLocaleString("es-AR")} L
                </p>
                <p className="text-xs text-emerald-100 mt-0.5">
                  En {viajesCamionMes.length}{" "}
                  {viajesCamionMes.length === 1 ? "viaje" : "viajes"} ·{" "}
                  {consumosCamionMes.length}{" "}
                  {consumosCamionMes.length === 1 ? "registro" : "registros"}
                </p>
              </div>
              <div className="pt-1.5 border-t border-white/15 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setMostrarHistorialCombustible((prev) => !prev)
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl font-bold transition cursor-pointer ${
                    mostrarHistorialCombustible
                      ? "bg-white text-emerald-800"
                      : "bg-white/15 hover:bg-white/25 text-white"
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  Ver detalle combustible
                </button>
              </div>
            </div>

            {/* Services y mantenimiento */}
            <div className="md:col-span-4 rounded-3xl bg-gradient-to-br from-amber-500 to-orange-600 text-white p-4 shadow-sm flex flex-col justify-between space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-100">
                  Services y mantenimiento
                </span>
                <Wrench className="w-4 h-4 text-amber-100" />
              </div>
              <div>
                <p className="text-2xl font-black">
                  {servicesCamionMes.length}{" "}
                  {servicesCamionMes.length === 1 ? "service" : "services"}
                </p>
                <p className="text-xs text-amber-100 mt-0.5">
                  Mantenimiento y control mecánico
                </p>
              </div>
              <div className="pt-1.5 border-t border-white/15 flex items-center justify-end text-xs">
                <button
                  type="button"
                  onClick={() => setMostrarFormService((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl font-bold bg-white/15 hover:bg-white/25 text-white transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Cargar service
                </button>
              </div>
            </div>
          </div>

          {/* Historial operativo de combustible (sin dinero) */}
          {mostrarHistorialCombustible && (
            <div className="bg-white rounded-3xl border border-emerald-200 shadow-xs p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <Fuel className="w-4 h-4 text-emerald-600" />
                  Detalle de combustible trasladado
                </h2>
                <div className="flex items-center gap-3 text-xs font-bold">
                  <span className="text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-full">
                    Total litros:{" "}
                    {totalLitrosTrasladadosMes.toLocaleString("es-AR")} L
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
                        <th className="py-2 pl-3 text-right">Litros</th>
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
                              {etiquetaOrigen || "Sin especificar"}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-600">
                              {c.kilometros
                                ? `${Number(c.kilometros).toLocaleString("es-AR")} km`
                                : "-"}
                            </td>
                            <td className="py-2.5 pl-3 text-right font-mono font-bold text-emerald-700">
                              {Number(c.litros || 0).toLocaleString("es-AR")} L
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

          {/* Formulario nuevo service (sin dinero) */}
          {mostrarFormService && (
            <div className="bg-white rounded-3xl border border-amber-200 shadow-xs p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-amber-600" />
                  Nuevo service / mantenimiento
                </h2>
                <button
                  type="button"
                  onClick={() => setMostrarFormService(false)}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                onSubmit={handleCrearService}
                className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"
              >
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
                    className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tipo *
                  </label>
                  <select
                    value={formService.tipo}
                    onChange={(e) =>
                      setFormService({ ...formService, tipo: e.target.value })
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
                  >
                    <option value="SERVICE">SERVICE</option>
                    <option value="REPARACION">REPARACION</option>
                    <option value="CUBIERTAS">CUBIERTAS</option>
                    <option value="VTV_HABILITACION">VTV_HABILITACION</option>
                    <option value="OTRO">OTRO</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Taller / proveedor
                  </label>
                  <select
                    value={formService.proveedor_id}
                    onChange={(e) =>
                      setFormService({
                        ...formService,
                        proveedor_id: e.target.value,
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
                  >
                    <option value="">Seleccionar proveedor...</option>
                    {proveedoresServicio.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre} ({p.rubro})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Kilómetros del service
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
                    className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Próximo service (KM)
                  </label>
                  <input
                    type="number"
                    value={formService.proximo_service_km}
                    onChange={(e) =>
                      setFormService({
                        ...formService,
                        proximo_service_km: e.target.value,
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Observaciones
                  </label>
                  <input
                    type="text"
                    value={formService.observaciones}
                    onChange={(e) =>
                      setFormService({
                        ...formService,
                        observaciones: e.target.value,
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Detalle del trabajo realizado *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Cambio de aceite, filtros, revisión de frenos..."
                    value={formService.detalle}
                    onChange={(e) =>
                      setFormService({
                        ...formService,
                        detalle: e.target.value,
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
                  />
                </div>
                <div className="sm:col-span-3 flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setMostrarFormService(false)}
                    className="px-3 py-1.5 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardandoService}
                    className="neuro-btn-add px-4 py-1.5 rounded-xl text-white font-semibold cursor-pointer"
                  >
                    {guardandoService ? "Guardando..." : "Guardar service"}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* Historial de Services (sin dinero) */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <Wrench className="w-5 h-5 text-amber-600" />
                Historial de services y mantenimiento (
                {servicesCamionMes.length})
              </h2>
            </div>

            {servicesCamionMes.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                No hay services registrados para este camión en el período
                seleccionado.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {servicesCamionMes.map((s) => {
                  const provNombre =
                    s.proveedor_nombre ||
                    (s.proveedor_id
                      ? mapaProveedores.get(Number(s.proveedor_id))?.nombre
                      : null);

                  return (
                    <div
                      key={s.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm hover:bg-slate-50/70 px-2 rounded-2xl transition"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-800">
                            {s.tipo}
                          </span>
                          <p className="font-bold text-slate-900">
                            {s.detalle}
                          </p>
                        </div>
                        <p className="text-xs text-slate-500">
                          Fecha: <strong>{formatearFecha(s.fecha)}</strong>
                          {provNombre ? ` · Taller/Prov.: ${provNombre}` : ""}
                          {s.kilometros
                            ? ` · KM: ${Number(s.kilometros).toLocaleString("es-AR")} km`
                            : ""}
                          {s.proximo_service_km
                            ? ` · Próx. service: ${Number(s.proximo_service_km).toLocaleString("es-AR")} km`
                            : ""}
                          {s.observaciones ? ` · ${s.observaciones}` : ""}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Registrar traslado / carga de combustible (sin dinero) */}
      {modalCombustibleOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-emerald-50/60">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Fuel className="w-4 h-4 text-emerald-700" />
                Registrar combustible / traslado
              </h2>
              <button
                type="button"
                onClick={() => setModalCombustibleOpen(false)}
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
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 bg-white font-semibold"
                  >
                    <option value="">Seleccionar camión...</option>
                    {camionesActivos.map((cm) => (
                      <option key={cm.id} value={cm.id}>
                        {cm.patente}{" "}
                        {cm.marca_modelo ? `· ${cm.marca_modelo}` : ""}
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
                    value={formCombustible.cliente_id}
                    onChange={(e) =>
                      handleSeleccionarClienteCombustible(e.target.value)
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 bg-white"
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
                    Estación de servicio
                  </label>
                  <select
                    value={formCombustible.estacion_cliente_id}
                    onChange={(e) =>
                      handleSeleccionarEstacionCombustible(e.target.value)
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 bg-white"
                  >
                    <option value="">
                      {estacionesDisponiblesCombustible.length === 0
                        ? "Sin estaciones cargadas"
                        : "Seleccionar estación..."}
                    </option>
                    {estacionesDisponiblesCombustible.map((est) => (
                      <option key={est.id} value={est.id}>
                        {est.nombre_estacion ||
                          est.ubicacion_nombre ||
                          `Estación #${est.id}`}
                        {est.localidad ? ` (${est.localidad})` : ""}
                      </option>
                    ))}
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

              {!mostrarObservacionCombustible ? (
                <div>
                  <button
                    type="button"
                    onClick={() => setMostrarObservacionCombustible(true)}
                    className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                  >
                    + Agregar observación
                  </button>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-1">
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
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalCombustibleOpen(false)}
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

      {/* Modal Nuevo / Editar Camión y Vencimientos */}
      {modalCamionOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-xl rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Truck className="w-4 h-4 text-sky-700" />
                {camionEditando
                  ? "Editar camión y vencimientos"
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

            <form onSubmit={handleGuardarCamion} className="p-5 space-y-4">
              {errorCamion && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {errorCamion}
                </div>
              )}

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
                      setFormCamion({ ...formCamion, patente: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-sm uppercase font-bold"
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
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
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
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Kilómetros actuales
                  </label>
                  <input
                    type="number"
                    value={formCamion.kilometros_actuales}
                    onChange={(e) =>
                      setFormCamion({
                        ...formCamion,
                        kilometros_actuales: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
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
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Venc. Seguro
                  </label>
                  <input
                    type="date"
                    value={formCamion.vencimiento_seguro}
                    onChange={(e) =>
                      setFormCamion({
                        ...formCamion,
                        vencimiento_seguro: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Venc. Habilitación
                  </label>
                  <input
                    type="date"
                    value={formCamion.vencimiento_habilitacion}
                    onChange={(e) =>
                      setFormCamion({
                        ...formCamion,
                        vencimiento_habilitacion: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-xs"
                  />
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                {camionEditando ? (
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
