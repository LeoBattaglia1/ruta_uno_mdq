import { useEffect, useMemo, useRef, useState } from "react";
import {
  UserCheck,
  Plus,
  Search,
  ArrowLeft,
  Phone,
  Mail,
  Truck,
  Calendar,
  Wallet,
  Save,
  X,
  Pencil,
  ChevronDown,
  RotateCcw,
  CreditCard,
  ShieldAlert,
  ShieldCheck,
  Upload,
  Route,
  Gauge,
} from "lucide-react";
import { apiRequest } from "../api/client";

const EMPTY_CHOFER = {
  nombre: "",
  apellido: "",
  cuil: "",
  telefono: "",
  mail: "",
  fecha_ingreso: "",
  vencimiento_licencia: "",
  banco: "",
  camion_habitual_id: "",
  foto_url: "",
};

const EMPTY_NOVEDAD = {
  fecha: new Date().toISOString().slice(0, 10),
  tipo: "ADELANTO",
  monto: "",
  dias: "",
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

function formatearFecha(fecha) {
  if (!fecha) return "Sin cargar";
  const d = new Date(fecha);
  if (Number.isNaN(d.getTime())) return String(fecha).slice(0, 10);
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

function estadoVencimientoLicencia(fecha) {
  if (!fecha) {
    return {
      label: "Sin fecha",
      boxClass: "bg-slate-100 border-slate-300 text-slate-700",
      badgeClass: "bg-slate-200 text-slate-700",
      vencida: false,
    };
  }
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const venc = new Date(fecha);
  venc.setHours(0, 0, 0, 0);

  if (Number.isNaN(venc.getTime())) {
    return {
      label: String(fecha),
      boxClass: "bg-slate-100 border-slate-300 text-slate-700",
      badgeClass: "bg-slate-200 text-slate-700",
      vencida: false,
    };
  }

  const diffDias = Math.ceil((venc - hoy) / (1000 * 60 * 60 * 24));

  if (diffDias < 0) {
    return {
      label: "VENCIDA",
      boxClass: "bg-rose-50 border-rose-400 text-rose-950 ring-2 ring-rose-200",
      badgeClass: "bg-rose-600 text-white",
      vencida: true,
    };
  }
  if (diffDias <= 30) {
    return {
      label: `Vence en ${diffDias}d`,
      boxClass:
        "bg-amber-50 border-amber-400 text-amber-950 ring-2 ring-amber-200",
      badgeClass: "bg-amber-500 text-white",
      vencida: false,
    };
  }
  return {
    label: "Vigente",
    boxClass: "bg-emerald-50/90 border-emerald-300 text-emerald-950",
    badgeClass: "bg-emerald-600 text-white",
    vencida: false,
  };
}

function comprimirFotoDesdePC(file, maxLado = 400, calidad = 0.8) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      reject(new Error("Seleccioná un archivo de imagen válido"));
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > height && width > maxLado) {
          height = Math.round((height * maxLado) / width);
          width = maxLado;
        } else if (height >= width && height > maxLado) {
          width = Math.round((width * maxLado) / height);
          height = maxLado;
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);

        resolve(canvas.toDataURL("image/jpeg", calidad));
      };
      img.onerror = () => reject(new Error("No se pudo leer la imagen"));
      img.src = event.target.result;
    };
    reader.onerror = () => reject(new Error("Error al abrir el archivo"));
    reader.readAsDataURL(file);
  });
}

function AvatarChofer({ chofer, className = "w-full h-full" }) {
  const iniciales =
    `${(chofer?.nombre || "?")[0] || ""}${(chofer?.apellido || "")[0] || ""}`.toUpperCase();

  if (chofer?.foto_url) {
    return (
      <img
        src={chofer.foto_url}
        alt={`${chofer.nombre} ${chofer.apellido || ""}`}
        className={`${className} object-cover`}
      />
    );
  }

  return (
    <div
      className={`${className} bg-gradient-to-br from-slate-100 via-sky-100 to-blue-200 flex flex-col items-center justify-center text-sky-900 select-none`}
    >
      <span className="text-3xl font-black tracking-wider">{iniciales}</span>
      <span className="text-[10px] font-bold uppercase tracking-widest text-sky-700/80 mt-1">
        Sin foto
      </span>
    </div>
  );
}

export default function ChoferesPage() {
  const [choferes, setChoferes] = useState([]);
  const [camiones, setCamiones] = useState([]);
  const [viajes, setViajes] = useState([]);
  const [novedadesPorChofer, setNovedadesPorChofer] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [choferSeleccionadoId, setChoferSeleccionadoId] = useState(null);
  const [busqueda, setBusqueda] = useState("");
  const [mesFiltro, setMesFiltro] = useState(mesActualISO);
  const [inactivosOpen, setInactivosOpen] = useState(false);
  const dropdownInactivosRef = useRef(null);

  const [modalChoferOpen, setModalChoferOpen] = useState(false);
  const [choferEditando, setChoferEditando] = useState(null);
  const [formChofer, setFormChofer] = useState(EMPTY_CHOFER);
  const [guardandoChofer, setGuardandoChofer] = useState(false);
  const [errorChofer, setErrorChofer] = useState("");
  const fileInputRef = useRef(null);

  const [formNovedad, setFormNovedad] = useState(EMPTY_NOVEDAD);
  const [guardandoNovedad, setGuardandoNovedad] = useState(false);

  const cargarDatos = async () => {
    setLoading(true);
    setError("");
    try {
      const [chs, cms, vjs] = await Promise.all([
        apiRequest("/flota/choferes?incluirInactivos=1").catch(() =>
          apiRequest("/flota/choferes"),
        ),
        apiRequest("/flota/camiones").catch(() => []),
        apiRequest("/viajes").catch(() => []),
      ]);
      setChoferes(Array.isArray(chs) ? chs : []);
      setCamiones(Array.isArray(cms) ? cms : []);
      setViajes(Array.isArray(vjs) ? vjs : []);
    } catch (err) {
      setError(err.message || "No se pudieron cargar los choferes");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let activo = true;
    Promise.all([
      apiRequest("/flota/choferes?incluirInactivos=1").catch(() =>
        apiRequest("/flota/choferes"),
      ),
      apiRequest("/flota/camiones").catch(() => []),
      apiRequest("/viajes").catch(() => []),
    ])
      .then(([chs, cms, vjs]) => {
        if (!activo) return;
        setChoferes(Array.isArray(chs) ? chs : []);
        setCamiones(Array.isArray(cms) ? cms : []);
        setViajes(Array.isArray(vjs) ? vjs : []);
      })
      .catch((err) => {
        if (!activo) return;
        setError(err.message || "No se pudieron cargar los choferes");
      })
      .finally(() => {
        if (activo) setLoading(false);
      });

    return () => {
      activo = false;
    };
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

  const choferesActivos = useMemo(
    () => choferes.filter((c) => Number(c.activo ?? 1) === 1),
    [choferes],
  );

  const choferesInactivos = useMemo(
    () => choferes.filter((c) => Number(c.activo ?? 1) === 0),
    [choferes],
  );

  const choferesFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return choferesActivos;
    return choferesActivos.filter((c) => {
      const full = `${c.nombre || ""} ${c.apellido || ""}`.toLowerCase();
      const cuil = String(c.cuil || "").toLowerCase();
      return full.includes(q) || cuil.includes(q);
    });
  }, [choferesActivos, busqueda]);

  const choferActivo = useMemo(
    () =>
      choferes.find((c) => Number(c.id) === Number(choferSeleccionadoId)) ||
      null,
    [choferes, choferSeleccionadoId],
  );

  const mapaCamiones = useMemo(
    () => new Map(camiones.map((cm) => [Number(cm.id), cm])),
    [camiones],
  );

  const viajesChoferMes = useMemo(() => {
    if (!choferActivo) return [];
    return viajes.filter((v) => {
      if (Number(v.chofer_id) !== Number(choferActivo.id)) return false;
      if (!mesFiltro) return true;
      const fechaRef = String(
        v.fecha_inicio_viaje || v.fecha_fin_viaje || "",
      ).slice(0, 7);
      return fechaRef === mesFiltro;
    });
  }, [viajes, choferActivo, mesFiltro]);

  const pagosChoferMes = useMemo(() => {
    if (!mesFiltro) return novedadesPorChofer;
    return novedadesPorChofer.filter(
      (n) => String(n.fecha || "").slice(0, 7) === mesFiltro,
    );
  }, [novedadesPorChofer, mesFiltro]);

  const totalKmMes = useMemo(
    () =>
      viajesChoferMes.reduce(
        (acc, v) => acc + (Number(v.kilometros_totales) || 0),
        0,
      ),
    [viajesChoferMes],
  );

  const totalPagosMes = useMemo(
    () => pagosChoferMes.reduce((acc, n) => acc + (Number(n.monto) || 0), 0),
    [pagosChoferMes],
  );

  const seleccionarChofer = async (choferId) => {
    setChoferSeleccionadoId(choferId);
    setNovedadesPorChofer([]);

    try {
      const detalle = await apiRequest(`/flota/choferes/${choferId}`);
      if (Array.isArray(detalle?.novedades)) {
        setNovedadesPorChofer(detalle.novedades);
      }
      if (Array.isArray(detalle?.viajes)) {
        setViajes((prev) => {
          const otros = prev.filter(
            (v) => Number(v.chofer_id) !== Number(choferId),
          );
          return [...detalle.viajes, ...otros];
        });
      }
    } catch {
      setNovedadesPorChofer([]);
    }
  };

  const abrirNuevoChofer = () => {
    setChoferEditando(null);
    setFormChofer(EMPTY_CHOFER);
    setErrorChofer("");
    setModalChoferOpen(true);
  };

  const abrirEditarChofer = (ch) => {
    setChoferEditando(ch);
    setFormChofer({
      nombre: ch.nombre || "",
      apellido: ch.apellido || "",
      cuil: ch.cuil || "",
      telefono: ch.telefono || "",
      mail: ch.mail || "",
      fecha_ingreso: ch.fecha_ingreso
        ? String(ch.fecha_ingreso).slice(0, 10)
        : "",
      vencimiento_licencia: ch.vencimiento_licencia
        ? String(ch.vencimiento_licencia).slice(0, 10)
        : "",
      banco: ch.banco || "",
      camion_habitual_id: ch.camion_habitual_id
        ? String(ch.camion_habitual_id)
        : "",
      foto_url: ch.foto_url || "",
    });
    setErrorChofer("");
    setModalChoferOpen(true);
  };

  const handleBuscarFotoEnPC = async (e) => {
    const archivo = e.target.files?.[0];
    if (!archivo) return;

    setErrorChofer("");
    try {
      const imagenBase64 = await comprimirFotoDesdePC(archivo);
      setFormChofer((prev) => ({ ...prev, foto_url: imagenBase64 }));
    } catch (err) {
      setErrorChofer(err.message || "No se pudo cargar la foto");
    } finally {
      e.target.value = "";
    }
  };

  const handleGuardarChofer = async (e) => {
    e.preventDefault();
    setErrorChofer("");
    setGuardandoChofer(true);

    try {
      const guardado = choferEditando?.id
        ? await apiRequest(`/flota/choferes/${choferEditando.id}`, {
            method: "PUT",
            body: JSON.stringify(formChofer),
          })
        : await apiRequest("/flota/choferes", {
            method: "POST",
            body: JSON.stringify(formChofer),
          });

      await cargarDatos();
      setModalChoferOpen(false);
      if (guardado?.id && choferSeleccionadoId) {
        setChoferSeleccionadoId(guardado.id);
      }
    } catch (err) {
      setErrorChofer(err.message || "No se pudo guardar el chofer");
    } finally {
      setGuardandoChofer(false);
    }
  };

  const handleCambiarEstadoChofer = async (ch, nuevoActivo) => {
    try {
      await apiRequest(`/flota/choferes/${ch.id}/estado`, {
        method: "PATCH",
        body: JSON.stringify({ activo: nuevoActivo }),
      });

      setChoferes((prev) =>
        prev.map((item) =>
          Number(item.id) === Number(ch.id)
            ? { ...item, activo: nuevoActivo }
            : item,
        ),
      );

      if (nuevoActivo === 0) {
        setModalChoferOpen(false);
        if (Number(choferSeleccionadoId) === Number(ch.id)) {
          setChoferSeleccionadoId(null);
        }
      }
    } catch (err) {
      setError(err.message || "No se pudo actualizar el estado del chofer");
    }
  };

  const handleCrearNovedad = async (e) => {
    e.preventDefault();
    if (!choferActivo) return;
    setGuardandoNovedad(true);
    try {
      const creada = await apiRequest(
        `/flota/choferes/${choferActivo.id}/novedades`,
        {
          method: "POST",
          body: JSON.stringify(formNovedad),
        },
      );
      setNovedadesPorChofer((prev) => [creada, ...prev]);
      setFormNovedad(EMPTY_NOVEDAD);
    } catch (err) {
      setError(err.message || "No se pudo registrar el pago/novedad");
    } finally {
      setGuardandoNovedad(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
          {choferActivo && (
            <button
              type="button"
              onClick={() => setChoferSeleccionadoId(null)}
              className="neuro-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Choferes
            </button>
          )}

          <h1 className="text-2xl sm:text-3xl font-bold text-slate-800 shrink-0">
            {choferActivo
              ? `${choferActivo.nombre} ${choferActivo.apellido || ""}`.trim()
              : "Choferes"}
          </h1>

          {!choferActivo && (
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Buscar chofer o CUIL..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-2xl bg-white border border-slate-200 text-sm shadow-2xs focus:outline-none focus:ring-2 focus:ring-sky-400"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!choferActivo ? (
            <>
              <div className="relative" ref={dropdownInactivosRef}>
                <div className="inline-flex items-center rounded-2xl bg-white border border-slate-200 shadow-2xs overflow-hidden text-xs font-semibold">
                  <span className="px-3 py-2 text-emerald-700 bg-emerald-50/70">
                    {choferesActivos.length}{" "}
                    {choferesActivos.length === 1 ? "activo" : "activos"}
                  </span>

                  <button
                    type="button"
                    onClick={() => setInactivosOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-3 py-2 text-amber-800 bg-amber-50/80 hover:bg-amber-100/80 border-l border-slate-200 transition cursor-pointer"
                  >
                    <span>
                      {choferesInactivos.length}{" "}
                      {choferesInactivos.length === 1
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
                        Choferes inactivos ({choferesInactivos.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setInactivosOpen(false)}
                        className="text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {choferesInactivos.length === 0 ? (
                      <p className="px-4 py-4 text-xs text-slate-500 text-center">
                        No hay choferes inactivos.
                      </p>
                    ) : (
                      <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                        {choferesInactivos.map((ch) => (
                          <div
                            key={ch.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-800 truncate">
                                {ch.nombre} {ch.apellido || ""}
                              </p>
                              {ch.cuil && (
                                <p className="text-[11px] font-mono text-slate-500">
                                  {ch.cuil}
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => handleCambiarEstadoChofer(ch, 1)}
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
                onClick={abrirNuevoChofer}
                className="neuro-btn-add inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-semibold text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Nuevo chofer
              </button>
            </>
          ) : (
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
          )}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* PASO 1: Figuritas del Mundial de Choferes */}
      {!choferActivo ? (
        loading ? (
          <p className="text-sm text-slate-500 py-6">Cargando choferes...</p>
        ) : choferesFiltrados.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-3">
            <p className="text-sm text-slate-500">
              No hay choferes activos para mostrar.
            </p>
            <button
              type="button"
              onClick={abrirNuevoChofer}
              className="neuro-btn-add inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Agregar chofer
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {choferesFiltrados.map((ch, idx) => {
              const camionHab =
                ch.camion_habitual_patente ||
                mapaCamiones.get(Number(ch.camion_habitual_id))?.patente;

              const tieneViajeEnProceso = viajes.some(
                (v) =>
                  Number(v.chofer_id) === Number(ch.id) &&
                  String(v.estado || "").toUpperCase() === "EN_PROCESO",
              );

              const licenciaInfo = estadoVencimientoLicencia(
                ch.vencimiento_licencia,
              );
              const marcoColor =
                ESTILOS_FIGURITA[idx % ESTILOS_FIGURITA.length];

              return (
                <div
                  key={ch.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => seleccionarChofer(ch.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      seleccionarChofer(ch.id);
                    }
                  }}
                  className={`group relative rounded-[28px] p-2 bg-gradient-to-b border-2 shadow-md hover:shadow-xl transform hover:-translate-y-1.5 transition-all duration-300 cursor-pointer flex flex-col ${marcoColor}`}
                >
                  <div className="bg-white rounded-[22px] overflow-hidden flex-1 flex flex-col justify-between shadow-inner">
                    <div>
                      <div className="relative h-48 w-full bg-slate-100 overflow-hidden border-b border-slate-200">
                        <AvatarChofer
                          chofer={ch}
                          className="w-full h-full group-hover:scale-105 transition-transform duration-500"
                        />

                        {tieneViajeEnProceso && (
                          <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-400 text-slate-950 shadow">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-950 animate-ping" />
                            EN RUTA
                          </span>
                        )}

                        <div className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-900/85 backdrop-blur-xs text-white text-xs font-extrabold shadow">
                          <Truck className="w-3.5 h-3.5 text-sky-400" />
                          <span>{camionHab || "Sin camión"}</span>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            abrirEditarChofer(ch);
                          }}
                          title="Editar chofer o foto"
                          className="absolute top-2.5 right-2.5 p-2 rounded-xl bg-white/90 hover:bg-white text-slate-700 shadow-sm opacity-90 hover:opacity-100 transition cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="px-3.5 pt-3 pb-2 text-center border-b border-slate-100">
                        <p className="text-xs font-bold uppercase tracking-wider text-sky-700 truncate">
                          {ch.apellido || "Chofer"}
                        </p>
                        <h2 className="text-lg font-black text-slate-900 leading-tight truncate">
                          {ch.nombre}
                        </h2>
                        {ch.cuil && (
                          <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                            CUIL: {ch.cuil}
                          </p>
                        )}
                      </div>

                      <div className="px-3.5 py-2.5 space-y-1.5 text-xs text-slate-600">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400 flex items-center gap-1 shrink-0">
                            <Phone className="w-3.5 h-3.5 text-sky-600" />
                            Tel:
                          </span>
                          <span className="font-semibold text-slate-800 truncate">
                            {ch.telefono || "-"}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400 flex items-center gap-1 shrink-0">
                            <Mail className="w-3.5 h-3.5 text-sky-600" />
                            Mail:
                          </span>
                          <span className="font-medium text-slate-700 truncate">
                            {ch.mail || "-"}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400 flex items-center gap-1 shrink-0">
                            <Calendar className="w-3.5 h-3.5 text-sky-600" />
                            Ingreso:
                          </span>
                          <span className="font-semibold text-slate-700">
                            {formatearFecha(ch.fecha_ingreso)}
                          </span>
                        </div>

                        {ch.banco && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-400 flex items-center gap-1 shrink-0">
                              <CreditCard className="w-3.5 h-3.5 text-sky-600" />
                              Banco:
                            </span>
                            <span className="font-mono text-[11px] text-slate-700 truncate">
                              {ch.banco}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="p-3 pt-1">
                      <div
                        className={`rounded-2xl border-2 px-3 py-2 flex items-center justify-between gap-2 ${licenciaInfo.boxClass}`}
                      >
                        <div className="min-w-0">
                          <p className="text-[10px] font-extrabold uppercase tracking-wider opacity-75 flex items-center gap-1">
                            {licenciaInfo.vencida ? (
                              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                            )}
                            Venc. Licencia
                          </p>
                          <p className="text-sm font-black tracking-tight mt-0.5">
                            {formatearFecha(ch.vencimiento_licencia)}
                          </p>
                        </div>

                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${licenciaInfo.badgeClass}`}
                        >
                          {licenciaInfo.label}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* PASO 2: Solo Viajes, Kilómetros realizados filtrados por mes y Pagos */
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-3xl bg-gradient-to-br from-sky-600 to-blue-700 text-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-sky-100">
                  Viajes realizados
                </span>
                <Route className="w-5 h-5 text-sky-200" />
              </div>
              <p className="text-3xl font-black mt-2">
                {viajesChoferMes.length}
              </p>
              <p className="text-xs text-sky-100 mt-1">
                {mesFiltro ? `Período ${mesFiltro}` : "Historial completo"}
              </p>
            </div>

            <div className="rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-700 text-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-100">
                  Kilómetros realizados
                </span>
                <Gauge className="w-5 h-5 text-indigo-200" />
              </div>
              <p className="text-3xl font-black mt-2">
                {totalKmMes.toLocaleString("es-AR")} km
              </p>
              <p className="text-xs text-indigo-100 mt-1">
                Suma de viajes del período
              </p>
            </div>

            <div className="rounded-3xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-100">
                  Pagos / Adelantos
                </span>
                <Wallet className="w-5 h-5 text-emerald-200" />
              </div>
              <p className="text-2xl sm:text-3xl font-black mt-2">
                {formatearMoneda(totalPagosMes)}
              </p>
              <p className="text-xs text-emerald-100 mt-1">
                {pagosChoferMes.length}{" "}
                {pagosChoferMes.length === 1
                  ? "movimiento registrado"
                  : "movimientos registrados"}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <Truck className="w-4 h-4 text-sky-600" />
                  Viajes del período ({viajesChoferMes.length})
                </h2>
                <span className="text-xs font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-full">
                  {totalKmMes.toLocaleString("es-AR")} km
                </span>
              </div>

              {viajesChoferMes.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">
                  No hay viajes registrados en este período.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400">
                        <th className="py-2 pr-3">Fecha</th>
                        <th className="py-2 px-3">Cliente / Unidad</th>
                        <th className="py-2 px-3 text-right">Kilómetros</th>
                        <th className="py-2 pl-3 text-right">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                      {viajesChoferMes.map((v) => (
                        <tr key={v.id} className="hover:bg-slate-50">
                          <td className="py-3 pr-3 font-semibold text-slate-800 whitespace-nowrap">
                            {formatearFecha(v.fecha_inicio_viaje)}
                          </td>
                          <td className="py-3 px-3">
                            <p className="font-semibold text-slate-800">
                              {v.cliente_nombre || "Sin cliente"}
                            </p>
                            <p className="text-xs text-slate-500">
                              {v.camion_patente ||
                                (v.camion_id
                                  ? `Camión #${v.camion_id}`
                                  : "Sin unidad")}
                            </p>
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold text-slate-800 whitespace-nowrap">
                            {v.kilometros_totales != null
                              ? `${Number(v.kilometros_totales).toLocaleString("es-AR")} km`
                              : "-"}
                          </td>
                          <td className="py-3 pl-3 text-right whitespace-nowrap">
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-100 text-sky-800">
                              {String(v.estado || "").replace("_", " ")}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="lg:col-span-5 bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-emerald-600" />
                  Pagos del período
                </h2>
                <span className="text-xs font-extrabold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
                  {formatearMoneda(totalPagosMes)}
                </span>
              </div>

              <form
                onSubmit={handleCrearNovedad}
                className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-slate-50 p-3 rounded-2xl border border-slate-200 text-xs"
              >
                <input
                  type="date"
                  required
                  value={formNovedad.fecha}
                  onChange={(e) =>
                    setFormNovedad({ ...formNovedad, fecha: e.target.value })
                  }
                  className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
                />
                <input
                  type="text"
                  required
                  placeholder="Concepto (ej. ADELANTO, SUELDO)"
                  value={formNovedad.tipo}
                  onChange={(e) =>
                    setFormNovedad({ ...formNovedad, tipo: e.target.value })
                  }
                  className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
                />
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="Monto $"
                  value={formNovedad.monto}
                  onChange={(e) =>
                    setFormNovedad({ ...formNovedad, monto: e.target.value })
                  }
                  className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
                />
                <button
                  type="submit"
                  disabled={guardandoNovedad}
                  className="neuro-btn-add px-3 py-1.5 rounded-xl text-white font-semibold cursor-pointer"
                >
                  {guardandoNovedad ? "Guardando..." : "+ Registrar pago"}
                </button>
                <input
                  type="text"
                  placeholder="Observaciones (opcional)"
                  value={formNovedad.observaciones}
                  onChange={(e) =>
                    setFormNovedad({
                      ...formNovedad,
                      observaciones: e.target.value,
                    })
                  }
                  className="sm:col-span-2 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
                />
              </form>

              {pagosChoferMes.length === 0 ? (
                <p className="text-sm text-slate-500 py-4 text-center">
                  No hay pagos registrados en este período.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {pagosChoferMes.map((n) => (
                    <div
                      key={n.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-800 truncate">
                          {n.tipo} · {formatearFecha(n.fecha)}
                        </p>
                        {n.observaciones && (
                          <p className="text-xs text-slate-500 truncate">
                            {n.observaciones}
                          </p>
                        )}
                      </div>
                      <span className="font-extrabold text-emerald-700 shrink-0">
                        {formatearMoneda(n.monto)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Nuevo / Editar Chofer */}
      {modalChoferOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-xl rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-sky-700" />
                {choferEditando ? "Editar chofer" : "Nuevo chofer"}
              </h2>
              <button
                type="button"
                onClick={() => setModalChoferOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleGuardarChofer} className="p-5 space-y-4">
              {errorChofer && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {errorChofer}
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-center gap-4 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="w-24 h-24 rounded-2xl overflow-hidden border-2 border-white shadow-sm shrink-0">
                  <AvatarChofer chofer={formChofer} className="w-full h-full" />
                </div>

                <div className="flex-1 w-full space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleBuscarFotoEnPC}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Buscar foto en PC
                    </button>

                    {formChofer.foto_url && (
                      <button
                        type="button"
                        onClick={() =>
                          setFormChofer((prev) => ({ ...prev, foto_url: "" }))
                        }
                        className="px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        Quitar foto
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    La imagen se optimiza y queda guardada en la base de datos
                    al tocar Guardar.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nombre *
                  </label>
                  <input
                    type="text"
                    required
                    value={formChofer.nombre}
                    onChange={(e) =>
                      setFormChofer({ ...formChofer, nombre: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Apellido
                  </label>
                  <input
                    type="text"
                    value={formChofer.apellido}
                    onChange={(e) =>
                      setFormChofer({ ...formChofer, apellido: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    CUIL
                  </label>
                  <input
                    type="text"
                    value={formChofer.cuil}
                    onChange={(e) =>
                      setFormChofer({ ...formChofer, cuil: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Teléfono
                  </label>
                  <input
                    type="text"
                    value={formChofer.telefono}
                    onChange={(e) =>
                      setFormChofer({ ...formChofer, telefono: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={formChofer.mail}
                    onChange={(e) =>
                      setFormChofer({ ...formChofer, mail: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Fecha de ingreso
                  </label>
                  <input
                    type="date"
                    value={formChofer.fecha_ingreso}
                    onChange={(e) =>
                      setFormChofer({
                        ...formChofer,
                        fecha_ingreso: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-amber-800 mb-1">
                    Vencimiento de licencia
                  </label>
                  <input
                    type="date"
                    value={formChofer.vencimiento_licencia}
                    onChange={(e) =>
                      setFormChofer({
                        ...formChofer,
                        vencimiento_licencia: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border-2 border-amber-300 bg-amber-50/40 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Camión habitual
                  </label>
                  <select
                    value={formChofer.camion_habitual_id}
                    onChange={(e) =>
                      setFormChofer({
                        ...formChofer,
                        camion_habitual_id: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="">Sin asignar...</option>
                    {camiones.map((cm) => (
                      <option key={cm.id} value={cm.id}>
                        {cm.patente}{" "}
                        {cm.marca_modelo ? `· ${cm.marca_modelo}` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Banco / Cuenta / CBU
                </label>
                <input
                  type="text"
                  value={formChofer.banco}
                  onChange={(e) =>
                    setFormChofer({
                      ...formChofer,
                      banco: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                />
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                {choferEditando ? (
                  <button
                    type="button"
                    onClick={() => handleCambiarEstadoChofer(choferEditando, 0)}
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
                    onClick={() => setModalChoferOpen(false)}
                    className="px-4 py-2 rounded-2xl text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardandoChofer}
                    className="neuro-btn-add inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    {guardandoChofer ? "Guardando..." : "Guardar"}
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
