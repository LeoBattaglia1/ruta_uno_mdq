import { useEffect, useMemo, useState } from "react";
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
  Sparkles,
  X,
  Save,
  UserCheck,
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
  if (valor == null || valor === "") return "$ 0,00";
  return Number(valor).toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 2,
  });
}

/**
 * Evalúa un vencimiento:
 * - dias < 0: vencido
 * - dias <= 30 (menos de 1 mes): próximo a vencer -> titila
 * - dias > 30: ok
 */
function evaluarVencimiento(fecha) {
  if (!fecha) {
    return {
      estado: "none",
      texto: "Sin fecha",
      titila: false,
      dotClass: "bg-slate-300",
      textClass: "text-slate-500",
    };
  }

  const fechaObj = parseFechaLocal(fecha);
  if (!fechaObj) {
    return {
      estado: "none",
      texto: String(fecha).slice(0, 10),
      titila: false,
      dotClass: "bg-slate-300",
      textClass: "text-slate-500",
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
      dotClass: "bg-rose-600 animate-ping",
      staticDotClass: "bg-rose-600",
      textClass: "text-rose-700 font-extrabold",
      dias,
    };
  }

  if (dias <= 30) {
    return {
      estado: "proximo",
      texto: `En ${dias}d (${formatearFecha(fecha)})`,
      titila: true,
      dotClass: "bg-amber-500 animate-ping",
      staticDotClass: "bg-amber-500",
      textClass: "text-amber-800 font-extrabold",
      dias,
    };
  }

  return {
    estado: "ok",
    texto: formatearFecha(fecha),
    titila: false,
    dotClass: "bg-emerald-500",
    staticDotClass: "bg-emerald-500",
    textClass: "text-slate-700 font-semibold",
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
    importe: "",
    kilometros: "",
    observaciones: "",
  };
}

function crearFormAdelantoInicial(choferId = "") {
  return {
    chofer_id: choferId ? String(choferId) : "",
    fecha: hoyISO(),
    tipo: "ADELANTO",
    monto: "",
    dias: "",
    observaciones: "",
  };
}

export default function DashboardPage() {
  const [camiones, setCamiones] = useState([]);
  const [choferes, setChoferes] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [estaciones, setEstaciones] = useState([]);
  const [proveedores, setProveedores] = useState([]);
  const [viajes, setViajes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Modal Cargar Combustible (igual a FlotaPage)
  const [modalCombustibleOpen, setModalCombustibleOpen] = useState(false);
  const [formCombustible, setFormCombustible] = useState(() =>
    crearFormCombustibleInicial(),
  );
  const [mostrarObservacionCombustible, setMostrarObservacionCombustible] =
    useState(false);
  const [guardandoCombustible, setGuardandoCombustible] = useState(false);
  const [errorCombustible, setErrorCombustible] = useState("");

  // Modal Cargar Adelanto a Chofer
  const [modalAdelantoOpen, setModalAdelantoOpen] = useState(false);
  const [formAdelanto, setFormAdelanto] = useState(() =>
    crearFormAdelantoInicial(),
  );
  const [guardandoAdelanto, setGuardandoAdelanto] = useState(false);
  const [errorAdelanto, setErrorAdelanto] = useState("");
  const [avisoOk, setAvisoOk] = useState("");

  useEffect(() => {
    let activo = true;
    Promise.all([
      apiRequest("/flota/camiones").catch(() => []),
      apiRequest("/flota/choferes").catch(() => []),
      apiRequest("/catalogos/clientes").catch(() => []),
      apiRequest("/catalogos/estaciones-cliente").catch(() => []),
      apiRequest("/catalogos/proveedores").catch(() => []),
      apiRequest("/viajes").catch(() => []),
    ])
      .then(([cms, chs, clis, ests, provs, vjs]) => {
        if (!activo) return;
        setCamiones(Array.isArray(cms) ? cms : []);
        setChoferes(Array.isArray(chs) ? chs : []);
        setClientes(Array.isArray(clis) ? clis : []);
        setEstaciones(Array.isArray(ests) ? ests : []);
        setProveedores(Array.isArray(provs) ? provs : []);
        setViajes(Array.isArray(vjs) ? vjs : []);
      })
      .catch((err) => {
        if (!activo) return;
        setError(err.message || "No se pudieron cargar los datos del panel");
      })
      .finally(() => {
        if (activo) setLoading(false);
      });

    return () => {
      activo = false;
    };
  }, []);

  const camionesActivos = useMemo(
    () => camiones.filter((c) => Number(c.activo ?? 1) === 1),
    [camiones],
  );

  const choferesActivos = useMemo(
    () => choferes.filter((c) => Number(c.activo ?? 1) === 1),
    [choferes],
  );

  const choferHabitualPorCamion = useMemo(() => {
    const mapa = new Map();
    for (const ch of choferesActivos) {
      if (ch.camion_habitual_id && !mapa.has(Number(ch.camion_habitual_id))) {
        mapa.set(Number(ch.camion_habitual_id), Number(ch.id));
      }
    }
    return mapa;
  }, [choferesActivos]);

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

  // Alertas separadas de VTV, Seguro y Habilitación en flota activa
  const alertasFlota = useMemo(() => {
    const vtvItems = [];
    const seguroItems = [];
    const habilitacionItems = [];

    for (const cm of camionesActivos) {
      const evVtv = evaluarVencimiento(cm.vencimiento_vtv);
      if (evVtv.estado === "vencido" || evVtv.estado === "proximo") {
        vtvItems.push({ id: cm.id, patente: cm.patente, ...evVtv });
      }

      const evSeg = evaluarVencimiento(cm.vencimiento_seguro);
      if (evSeg.estado === "vencido" || evSeg.estado === "proximo") {
        seguroItems.push({ id: cm.id, patente: cm.patente, ...evSeg });
      }

      const evHab = evaluarVencimiento(cm.vencimiento_habilitacion);
      if (evHab.estado === "vencido" || evHab.estado === "proximo") {
        habilitacionItems.push({ id: cm.id, patente: cm.patente, ...evHab });
      }
    }

    const vtvTitila = vtvItems.some((i) => i.titila);
    const seguroTitila = seguroItems.some((i) => i.titila);
    const habTitila = habilitacionItems.some((i) => i.titila);

    const estadoGrupo = (items) => {
      if (items.some((i) => i.estado === "vencido")) return "vencido";
      if (items.some((i) => i.estado === "proximo")) return "proximo";
      return "ok";
    };

    return {
      vtv: {
        items: vtvItems,
        titila: vtvTitila,
        estado: estadoGrupo(vtvItems),
      },
      seguro: {
        items: seguroItems,
        titila: seguroTitila,
        estado: estadoGrupo(seguroItems),
      },
      habilitacion: {
        items: habilitacionItems,
        titila: habTitila,
        estado: estadoGrupo(habilitacionItems),
      },
    };
  }, [camionesActivos]);

  // Alertas de vencimiento de licencia de choferes (titila a menos de 1 mes / vencida)
  const alertasLicencias = useMemo(() => {
    const items = [];
    for (const ch of choferesActivos) {
      const ev = evaluarVencimiento(ch.vencimiento_licencia);
      if (ev.estado === "vencido" || ev.estado === "proximo") {
        items.push({
          id: ch.id,
          nombre: `${ch.nombre || ""} ${ch.apellido || ""}`.trim(),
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
  }, [choferesActivos]);

  // Litros transportados y facturación estimada del mes actual desde viajes
  const resumenMes = useMemo(() => {
    const mes = mesActualISO();
    let litros = 0;
    let facturacion = 0;

    for (const v of viajes) {
      const refMes = String(
        v.fecha_inicio_viaje || v.fecha_fin_viaje || "",
      ).slice(0, 7);
      if (refMes !== mes) continue;

      if (v.total_litros != null) {
        litros += Number(v.total_litros) || 0;
      } else if (Array.isArray(v.cargas)) {
        for (const c of v.cargas) {
          if (!c.tipo || String(c.tipo).toUpperCase() === "CARGA") {
            litros += Number(c.litros) || 0;
          }
        }
      }

      if (v.importe_estimado != null) {
        facturacion += Number(v.importe_estimado) || 0;
      }
    }

    return {
      litros: Number(litros.toFixed(2)),
      facturacion: Number(facturacion.toFixed(2)),
    };
  }, [viajes]);

  // Viajes Programados y en Proceso del módulo de viajes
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

  // Handlers Modal Combustible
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
        importe: Number(formCombustible.importe),
        kilometros: formCombustible.kilometros
          ? Number(formCombustible.kilometros)
          : null,
        observaciones: mostrarObservacionCombustible
          ? formCombustible.observaciones.trim() || null
          : null,
      };

      await apiRequest("/flota/consumos", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setModalCombustibleOpen(false);
      setAvisoOk("Carga de combustible registrada correctamente.");
    } catch (err) {
      setErrorCombustible(
        err.message || "No se pudo registrar la carga de combustible",
      );
    } finally {
      setGuardandoCombustible(false);
    }
  };

  // Handlers Modal Adelanto Chofer
  const abrirModalAdelanto = () => {
    const primerChofer = choferesActivos[0] || null;
    setFormAdelanto(
      crearFormAdelantoInicial(primerChofer ? String(primerChofer.id) : ""),
    );
    setErrorAdelanto("");
    setModalAdelantoOpen(true);
  };

  const handleCrearAdelantoModal = async (e) => {
    e.preventDefault();
    setErrorAdelanto("");

    if (!formAdelanto.chofer_id) {
      setErrorAdelanto("Seleccioná un chofer");
      return;
    }

    setGuardandoAdelanto(true);
    try {
      const payload = {
        fecha: formAdelanto.fecha || hoyISO(),
        tipo: formAdelanto.tipo || "ADELANTO",
        monto: Number(formAdelanto.monto || 0),
        dias: formAdelanto.dias ? Number(formAdelanto.dias) : 0,
        observaciones: formAdelanto.observaciones.trim() || null,
      };

      await apiRequest(`/flota/choferes/${formAdelanto.chofer_id}/novedades`, {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setModalAdelantoOpen(false);
      setAvisoOk("Adelanto registrado correctamente.");
    } catch (err) {
      setErrorAdelanto(err.message || "No se pudo registrar el adelanto");
    } finally {
      setGuardandoAdelanto(false);
    }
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
        {/* Bento 1: Control de flota y logística + Cargar combustible */}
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
              to="/viajes?nuevo=1"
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

            <Link
              to="/flota"
              className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 text-white font-semibold text-sm backdrop-blur-xs hover:-translate-y-0.5 transition-all duration-200"
            >
              <Fuel className="w-4 h-4" />
              Flota y consumos
            </Link>
          </div>
        </div>

        {/* Bento 2: Vencimientos y Alertas separados */}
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
              {/* VTV (titila si falta menos de 1 mes o está vencida) */}
              <div className="p-3 rounded-2xl bg-white/95 border border-amber-200/80 shadow-2xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-800">
                      VTV Flota ({alertasFlota.vtv.items.length})
                    </span>
                  </div>
                  <PuntoAlerta
                    titila={alertasFlota.vtv.titila}
                    estado={alertasFlota.vtv.estado}
                  />
                </div>
                {alertasFlota.vtv.items.length > 0 && (
                  <div className="pl-6 space-y-0.5 text-[11px]">
                    {alertasFlota.vtv.items.map((item) => (
                      <p key={item.id} className={item.textClass}>
                        {item.patente}: {item.texto}
                      </p>
                    ))}
                  </div>
                )}
              </div>

              {/* Seguro */}
              <div className="p-3 rounded-2xl bg-white/95 border border-amber-200/80 shadow-2xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-800">
                      Seguro Flota ({alertasFlota.seguro.items.length})
                    </span>
                  </div>
                  <PuntoAlerta
                    titila={alertasFlota.seguro.titila}
                    estado={alertasFlota.seguro.estado}
                  />
                </div>
                {alertasFlota.seguro.items.length > 0 && (
                  <div className="pl-6 space-y-0.5 text-[11px]">
                    {alertasFlota.seguro.items.map((item) => (
                      <p key={item.id} className={item.textClass}>
                        {item.patente}: {item.texto}
                      </p>
                    ))}
                  </div>
                )}
              </div>

              {/* Habilitación (titila si falta menos de 1 mes o está vencida) */}
              <div className="p-3 rounded-2xl bg-white/95 border border-amber-200/80 shadow-2xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-800">
                      Habilitación ({alertasFlota.habilitacion.items.length})
                    </span>
                  </div>
                  <PuntoAlerta
                    titila={alertasFlota.habilitacion.titila}
                    estado={alertasFlota.habilitacion.estado}
                  />
                </div>
                {alertasFlota.habilitacion.items.length > 0 && (
                  <div className="pl-6 space-y-0.5 text-[11px]">
                    {alertasFlota.habilitacion.items.map((item) => (
                      <p key={item.id} className={item.textClass}>
                        {item.patente}: {item.texto}
                      </p>
                    ))}
                  </div>
                )}
              </div>

              {/* Licencia Choferes (titila si falta menos de 1 mes o está vencida) */}
              <div className="p-3 rounded-2xl bg-white/95 border border-amber-200/80 shadow-2xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-amber-600 shrink-0" />
                    <span className="text-xs font-bold text-slate-800">
                      Licencia Choferes ({alertasLicencias.items.length})
                    </span>
                  </div>
                  <PuntoAlerta
                    titila={alertasLicencias.titila}
                    estado={alertasLicencias.estado}
                  />
                </div>
                {alertasLicencias.items.length > 0 && (
                  <div className="pl-6 space-y-0.5 text-[11px]">
                    {alertasLicencias.items.map((item) => (
                      <p key={item.id} className={item.textClass}>
                        {item.nombre}: {item.texto}
                      </p>
                    ))}
                  </div>
                )}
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

        {/* Bento 3: Métrica Combustible / Litros Transportados */}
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
              <p className="text-3xl font-extrabold tracking-tight">
                {resumenMes.litros.toLocaleString("es-AR")} L
              </p>
              <ArrowRight className="w-5 h-5 text-white/90 group-hover:translate-x-1.5 transition-transform" />
            </div>
          </div>
        </Link>

        {/* Bento 4: Cargar adelanto a choferes */}
        <div className="group relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-500 via-teal-600 to-cyan-700 text-white p-5 flex flex-col justify-between shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-teal-500/25">
          <div className="flex items-center justify-between">
            <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center">
              <Wallet className="w-5 h-5 text-white" />
            </div>
            <Link
              to="/finanzas"
              className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/20 hover:bg-white/30 text-white transition"
            >
              Caja · {formatearMoneda(resumenMes.facturacion)}
            </Link>
          </div>

          <div className="mt-5 space-y-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-100">
                Choferes
              </p>
              <p className="text-lg font-extrabold tracking-tight mt-0.5">
                Adelanto a chofer
              </p>
            </div>

            <button
              type="button"
              onClick={abrirModalAdelanto}
              className="w-full py-2 px-3 rounded-2xl bg-white text-teal-900 hover:bg-emerald-50 font-bold text-xs shadow-sm transition cursor-pointer"
            >
              + Cargar adelanto
            </button>
          </div>
        </div>

        {/* Bento 5: Acceso rápido a Datos */}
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

        {/* Bento 6: Tabla de Viajes Programados y en Proceso desde /viajes */}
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

      {/* Modal Cargar Combustible (igual al del módulo de flota) */}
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
                    {choferesActivos.map((ch) => (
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
                    Cliente / Proveedor
                  </label>
                  <select
                    value={formCombustible.cliente_id}
                    onChange={(e) =>
                      handleSeleccionarClienteCombustible(e.target.value)
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 bg-white"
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
                    Precio / Importe $ *
                  </label>
                  <input
                    type="number"
                    step="0.01"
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

      {/* Modal Cargar Adelanto a Chofer (con selector de chofer) */}
      {modalAdelantoOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-md rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-emerald-50/60">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-emerald-700" />
                Cargar adelanto / pago
              </h2>
              <button
                type="button"
                onClick={() => setModalAdelantoOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleCrearAdelantoModal}
              className="p-5 space-y-3.5 text-xs sm:text-sm"
            >
              {errorAdelanto && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {errorAdelanto}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Chofer *
                </label>
                <select
                  required
                  value={formAdelanto.chofer_id}
                  onChange={(e) =>
                    setFormAdelanto({
                      ...formAdelanto,
                      chofer_id: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-2xl border border-slate-200 bg-white font-semibold"
                >
                  <option value="">Seleccionar chofer...</option>
                  {choferesActivos.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.nombre} {ch.apellido || ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Fecha *
                  </label>
                  <input
                    type="date"
                    required
                    value={formAdelanto.fecha}
                    onChange={(e) =>
                      setFormAdelanto({
                        ...formAdelanto,
                        fecha: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Concepto *
                  </label>
                  <input
                    type="text"
                    required
                    value={formAdelanto.tipo}
                    onChange={(e) =>
                      setFormAdelanto({ ...formAdelanto, tipo: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Monto $ *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={formAdelanto.monto}
                    onChange={(e) =>
                      setFormAdelanto({
                        ...formAdelanto,
                        monto: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Observaciones
                  </label>
                  <input
                    type="text"
                    placeholder="Opcional"
                    value={formAdelanto.observaciones}
                    onChange={(e) =>
                      setFormAdelanto({
                        ...formAdelanto,
                        observaciones: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalAdelantoOpen(false)}
                  className="px-4 py-2 rounded-2xl text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoAdelanto}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {guardandoAdelanto ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
