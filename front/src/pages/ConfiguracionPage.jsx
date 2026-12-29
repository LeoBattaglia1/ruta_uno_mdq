import { useEffect, useMemo, useRef, useState } from "react";
import {
  Users,
  MapPin,
  History,
  Plus,
  Pencil,
  Trash2,
  UserCheck,
  UserX,
  Save,
  X,
  RefreshCw,
  Search,
  SlidersHorizontal,
  ShieldCheck,
  Route,
  Sparkles,
  ChevronDown,
  DollarSign,
  ShieldAlert,
} from "lucide-react";
import { apiRequest } from "../api/client";
import NuevaUbicacionModal from "../components/NuevaUbicacionModal";
import ConfirmarEliminarModal from "../components/ConfirmarEliminarModal";

const EMPTY_USUARIO = {
  nombre: "",
  usuario: "",
  password: "",
  activo: true,
};

const MODULOS_PERMITIDOS = [
  { value: "viajes", label: "viajes" },
  { value: "flota", label: "flota" },
  { value: "choferes", label: "choferes" },
  { value: "clientes", label: "clientes" },
  { value: "proveedores", label: "proveedores" },
  { value: "finanzas", label: "finanzas" },
  { value: "configuracion", label: "configuración" },
];

const TABLA_A_MODULO = {
  viajes: "viajes",
  viaje_recorrido: "viajes",
  viaje_cargas: "viajes",
  distancias: "configuracion",
  precios_viaje: "configuracion",
  seguros_flota: "configuracion",
  camiones: "flota",
  services: "flota",
  consumos_combustible: "flota",
  choferes: "choferes",
  chofer_novedades: "choferes",
  chofer_licencias: "choferes",
  clientes: "clientes",
  proveedores: "proveedores",
  prefacturas: "finanzas",
  cobros_clientes: "finanzas",
  compras_gastos: "finanzas",
  ordenes_pago: "finanzas",
  usuarios: "configuracion",
  ubicaciones: "configuracion",
  estaciones_cliente: "configuracion",
};

const ACCION_ESTILOS = {
  CREAR: "bg-emerald-100 text-emerald-800 border-emerald-200",
  EDITAR: "bg-amber-100 text-amber-800 border-amber-200",
  ELIMINAR: "bg-rose-100 text-rose-800 border-rose-200",
};

const fmtMoneda = (n) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 2,
  }).format(Number(n || 0));

function hoyIso() {
  return new Date().toISOString().slice(0, 10);
}

function sumarMesesIso(fechaIso, meses) {
  const base = new Date(`${fechaIso}T12:00:00`);
  if (Number.isNaN(base.getTime())) return fechaIso;
  base.setMonth(base.getMonth() + meses);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, "0");
  const d = String(base.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function resolverModuloLog(log) {
  if (log.modulo && MODULOS_PERMITIDOS.some((m) => m.value === log.modulo)) {
    return log.modulo;
  }
  const tabla = String(log.tabla_afectada || "").toLowerCase();
  return TABLA_A_MODULO[tabla] || "configuracion";
}

function etiquetaModulo(moduloValue) {
  return (
    MODULOS_PERMITIDOS.find((m) => m.value === moduloValue)?.label ||
    "configuración"
  );
}

function formatearFechaHora(log) {
  const raw = log.created_at_ar || log.created_at || log.fecha;
  if (!raw) return "-";

  if (
    typeof raw === "string" &&
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)
  ) {
    const [fechaPart, horaPart] = raw.split(" ");
    const [y, m, d] = fechaPart.split("-");
    const [hh, mm] = horaPart.split(":");
    return `${d}/${m}/${y} ${hh}:${mm}`;
  }

  let fecha;
  if (
    typeof raw === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(raw) &&
    !raw.endsWith("Z") &&
    !/[+-]\d{2}:?\d{2}$/.test(raw)
  ) {
    fecha = new Date(`${raw}Z`);
  } else {
    fecha = new Date(raw);
  }

  if (Number.isNaN(fecha.getTime())) return String(raw);
  return fecha.toLocaleString("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function limpiarDetalle(detalle) {
  if (!detalle) return "-";
  return String(detalle)
    .replace(/\s*#\d+\b/g, "")
    .replace(/\s*\(\d{4}-\d{2}-\d{2},\s*/g, " · ")
    .replace(/\)\s*$/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function leerUsuarioSesionStorage() {
  try {
    for (const key of ["usuario", "user", "auth_usuario", "ruta_uno_usuario"]) {
      const raw = localStorage.getItem(key) || sessionStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const u = parsed?.usuario || parsed;
      if (u && (u.nombre || u.usuario || u.id != null)) {
        return {
          id: u.id != null ? Number(u.id) : null,
          nombre: String(u.nombre || u.usuario || "").trim(),
          usuario: String(u.usuario || "").trim(),
        };
      }
    }
  } catch {
    // ignorar errores de parseo
  }
  return null;
}

function resolverUsuarioIdLog(log, sesionUsuario) {
  const rawId =
    log?.usuario_id ??
    log?.usuarioId ??
    log?.user_id ??
    log?.creado_por_id ??
    log?.id_usuario ??
    (typeof log?.usuario === "object" ? log?.usuario?.id : null);
  if (rawId !== null && rawId !== undefined && rawId !== "") {
    const num = Number(rawId);
    if (!Number.isNaN(num)) return num;
  }
  return sesionUsuario?.id ?? null;
}

function esEtiquetaSistema(valor) {
  const low = String(valor || "")
    .trim()
    .toLowerCase();
  return !low || low === "sistema" || low === "system" || low === "null";
}

function resolverNombreUsuarioLog(
  log,
  mapaUsuariosPorId,
  mapaUsuariosPorLogin,
  mapaUsuariosPorNombre,
  sesionUsuario,
  usuariosActivos,
) {
  const uid = resolverUsuarioIdLog(log, sesionUsuario);
  if (uid != null && mapaUsuariosPorId.has(uid)) {
    return mapaUsuariosPorId.get(uid);
  }

  const candidatosLogin = [
    log?.usuario_login,
    log?.username,
    log?.usuario_usuario,
    log?.login,
    sesionUsuario?.usuario,
    typeof log?.usuario === "string" ? log.usuario : "",
  ]
    .map((v) =>
      String(v || "")
        .trim()
        .toLowerCase(),
    )
    .filter((v) => !esEtiquetaSistema(v));

  for (const login of candidatosLogin) {
    if (mapaUsuariosPorLogin.has(login)) {
      return mapaUsuariosPorLogin.get(login);
    }
  }

  const candidatosNombre = [
    log?.usuario_nombre,
    log?.nombre_usuario,
    log?.usuario_completo,
    log?.autor,
    typeof log?.usuario === "object"
      ? log?.usuario?.nombre || log?.usuario?.usuario
      : "",
    typeof log?.usuario === "string" ? log.usuario : "",
  ]
    .map((v) => String(v || "").trim())
    .filter((v) => !esEtiquetaSistema(v));

  for (const cand of candidatosNombre) {
    const low = cand.toLowerCase();
    if (mapaUsuariosPorNombre.has(low)) {
      return mapaUsuariosPorNombre.get(low);
    }
    return cand;
  }

  if (sesionUsuario?.nombre && !esEtiquetaSistema(sesionUsuario.nombre)) {
    return sesionUsuario.nombre;
  }

  if (usuariosActivos.length === 1) {
    return String(
      usuariosActivos[0].nombre || usuariosActivos[0].usuario,
    ).trim();
  }

  return Array.from(mapaUsuariosPorId.values())[0] || "Usuario";
}

function calcularDistanciaHaversineKm(lat1, lon1, lat2, lon2) {
  const n1 = Number(lat1);
  const o1 = Number(lon1);
  const n2 = Number(lat2);
  const o2 = Number(lon2);
  if ([n1, o1, n2, o2].some((v) => Number.isNaN(v))) return null;
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(n2 - n1);
  const dLon = toRad(o2 - o1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(n1)) * Math.cos(toRad(n2)) * Math.sin(dLon / 2) ** 2;
  return Number(
    (2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2),
  );
}

function formatearTextoUbicacion(u) {
  if (!u) return "";
  const cliente = u.clienteNombre ? ` (${u.clienteNombre})` : "";
  return `${u.nombre}${cliente}`;
}

function UbicacionAutocomplete({
  label,
  value,
  options,
  placeholder,
  disabled = false,
  onChange,
}) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const containerRef = useRef(null);

  const seleccionada = useMemo(
    () => options.find((o) => String(o.id) === String(value)) || null,
    [options, value],
  );

  useEffect(() => {
    if (seleccionada) {
      setTexto(formatearTextoUbicacion(seleccionada));
    } else if (!value) {
      setTexto("");
    }
  }, [seleccionada, value]);

  useEffect(() => {
    const handleClickAfuera = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setAbierto(false);
        if (seleccionada) {
          setTexto(formatearTextoUbicacion(seleccionada));
        } else {
          setTexto("");
        }
      }
    };
    document.addEventListener("mousedown", handleClickAfuera);
    return () => document.removeEventListener("mousedown", handleClickAfuera);
  }, [seleccionada]);

  const filtradas = useMemo(() => {
    const q = texto.trim().toLowerCase();
    if (!q) return options;
    return options.filter((u) =>
      `${u.nombre} ${u.clienteNombre || ""} ${u.direccion || ""} ${u.localidad || ""}`
        .toLowerCase()
        .includes(q),
    );
  }, [options, texto]);

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      <label className="block text-xs font-bold text-slate-700">{label}</label>
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={texto}
          disabled={disabled}
          placeholder={placeholder}
          onFocus={() => {
            if (!disabled) setAbierto(true);
          }}
          onChange={(e) => {
            const val = e.target.value;
            setTexto(val);
            setAbierto(true);
            if (value) onChange("");
          }}
          className="w-full pl-8 pr-14 py-2 rounded-xl bg-white border border-slate-200 text-sm text-slate-800 disabled:bg-slate-100 disabled:text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-400"
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
          {!disabled && (texto || value) && (
            <button
              type="button"
              onClick={() => {
                setTexto("");
                onChange("");
                setAbierto(true);
              }}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              title="Limpiar"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={() => setAbierto((prev) => !prev)}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 disabled:opacity-40 cursor-pointer"
            tabIndex={-1}
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>
      </div>

      {abierto && !disabled && (
        <div className="absolute z-30 w-full mt-1 max-h-60 overflow-y-auto rounded-2xl bg-white border border-slate-200 shadow-lg divide-y divide-slate-100">
          {filtradas.length === 0 ? (
            <div className="px-3.5 py-3 text-xs text-slate-500">
              No se encontraron ubicaciones para &ldquo;{texto}&rdquo;
            </div>
          ) : (
            filtradas.map((u) => {
              const active = String(u.id) === String(value);
              return (
                <button
                  key={u.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setTexto(formatearTextoUbicacion(u));
                    onChange(String(u.id));
                    setAbierto(false);
                  }}
                  className={`w-full text-left px-3.5 py-2.5 text-sm hover:bg-indigo-50 transition cursor-pointer ${
                    active ? "bg-indigo-50 font-semibold" : ""
                  }`}
                >
                  <div className="font-semibold text-slate-800 truncate">
                    {formatearTextoUbicacion(u)}
                  </div>
                  {(u.direccion || u.localidad) && (
                    <div className="text-[11px] text-slate-500 truncate">
                      {u.direccion || "Sin dirección"}
                      {u.localidad ? ` · ${u.localidad}` : ""}
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

export default function ConfiguracionPage() {
  const [tab, setTab] = useState("usuarios");

  const [sesionUsuario, setSesionUsuario] = useState(() =>
    leerUsuarioSesionStorage(),
  );

  // Usuarios
  const [usuarios, setUsuarios] = useState([]);
  const [loadingUsuarios, setLoadingUsuarios] = useState(true);
  const [modalUsuarioOpen, setModalUsuarioOpen] = useState(false);
  const [usuarioEditando, setUsuarioEditando] = useState(null);
  const [formUsuario, setFormUsuario] = useState(EMPTY_USUARIO);
  const [guardandoUsuario, setGuardandoUsuario] = useState(false);
  const [errorUsuario, setErrorUsuario] = useState("");

  // Ubicaciones y distancias
  const [ubicaciones, setUbicaciones] = useState([]);
  const [estaciones, setEstaciones] = useState([]);
  const [loadingUbicaciones, setLoadingUbicaciones] = useState(true);
  const [modalUbicacionOpen, setModalUbicacionOpen] = useState(false);
  const [ubicacionEditando, setUbicacionEditando] = useState(null);
  const [busquedaUbicacion, setBusquedaUbicacion] = useState("");

  const [distancias, setDistancias] = useState([]);
  const [loadingDistancias, setLoadingDistancias] = useState(true);
  const [desdeId, setDesdeId] = useState("");
  const [hastaId, setHastaId] = useState("");
  const [kmTotalesInput, setKmTotalesInput] = useState("");
  const [kmZonaFriaInput, setKmZonaFriaInput] = useState("0");
  const [observacionesDistancia, setObservacionesDistancia] = useState("");
  const [mostrarZonaFria, setMostrarZonaFria] = useState(false);
  const [mostrarObservaciones, setMostrarObservaciones] = useState(false);
  const [editandoDistanciaId, setEditandoDistanciaId] = useState(null);
  const [sugerenciaMapsKm, setSugerenciaMapsKm] = useState(null);
  const [sugiriendoKm, setSugiriendoKm] = useState(false);
  const [guardandoDistancia, setGuardandoDistancia] = useState(false);
  const [errorDistancia, setErrorDistancia] = useState("");
  const [busquedaDistancia, setBusquedaDistancia] = useState("");

  const formDistanciaRef = useRef(null);
  const kmInputRef = useRef(null);

  // Precios de viaje
  const [preciosViaje, setPreciosViaje] = useState({
    precio_km_ruta: "",
    precio_km_zona_fria: "",
    precio_metro_cubico: "",
    precio_litro: "",
    observaciones: "",
  });
  const [mostrarObsPrecios, setMostrarObsPrecios] = useState(false);
  const [loadingPrecios, setLoadingPrecios] = useState(true);
  const [guardandoPrecios, setGuardandoPrecios] = useState(false);
  const [msgPrecios, setMsgPrecios] = useState({ type: "", text: "" });

  // Seguros de flota (semestral)
  const [seguroActual, setSeguroActual] = useState(null);
  const [montoSemestralInput, setMontoSemestralInput] = useState("");
  const [fechaInicioSeguro, setFechaInicioSeguro] = useState(hoyIso());
  const [observacionesSeguro, setObservacionesSeguro] = useState("");
  const [mostrarObsSeguro, setMostrarObsSeguro] = useState(false);
  const [loadingSeguro, setLoadingSeguro] = useState(true);
  const [guardandoSeguro, setGuardandoSeguro] = useState(false);
  const [msgSeguro, setMsgSeguro] = useState({ type: "", text: "" });

  // Movimientos (auditoria_logs)
  const [logs, setLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [filtroUsuario, setFiltroUsuario] = useState("todos");
  const [filtroAccion, setFiltroAccion] = useState("TODAS");
  const [filtroModulo, setFiltroModulo] = useState("todos");
  const [busquedaLog, setBusquedaLog] = useState("");

  // Eliminación
  const [eliminarCfg, setEliminarCfg] = useState({
    open: false,
    endpoint: "",
    itemId: null,
    itemLabel: "",
    titulo: "",
    tipoEntidad: null,
  });

  const cargarSesionActual = async () => {
    try {
      const data = await apiRequest("/auth/me");
      const u = data?.usuario || data;
      if (u && (u.nombre || u.usuario || u.id != null)) {
        setSesionUsuario({
          id: u.id != null ? Number(u.id) : null,
          nombre: String(u.nombre || u.usuario || "").trim(),
          usuario: String(u.usuario || "").trim(),
        });
      }
    } catch {
      // mantener sesión de storage si existe
    }
  };

  const cargarUsuarios = async () => {
    setLoadingUsuarios(true);
    try {
      const data = await apiRequest("/auth/usuarios");
      setUsuarios(Array.isArray(data) ? data : []);
    } catch {
      setUsuarios([]);
    } finally {
      setLoadingUsuarios(false);
    }
  };

  const cargarUbicacionesYEstaciones = async () => {
    setLoadingUbicaciones(true);
    try {
      const [ubis, ests] = await Promise.all([
        apiRequest("/catalogos/ubicaciones"),
        apiRequest("/catalogos/estaciones-cliente"),
      ]);
      setUbicaciones(Array.isArray(ubis) ? ubis : []);
      setEstaciones(Array.isArray(ests) ? ests : []);
    } catch {
      setUbicaciones([]);
      setEstaciones([]);
    } finally {
      setLoadingUbicaciones(false);
    }
  };

  const cargarDistancias = async () => {
    setLoadingDistancias(true);
    try {
      const data = await apiRequest("/viajes/distancias");
      setDistancias(Array.isArray(data) ? data : []);
    } catch {
      setDistancias([]);
    } finally {
      setLoadingDistancias(false);
    }
  };

  const cargarPreciosViaje = async () => {
    setLoadingPrecios(true);
    try {
      const data = await apiRequest("/catalogos/precios-viaje");
      if (data) {
        const obs = data.observaciones || "";
        setPreciosViaje({
          precio_km_ruta: data.precio_km_ruta ?? "",
          precio_km_zona_fria: data.precio_km_zona_fria ?? "",
          precio_metro_cubico: data.precio_metro_cubico ?? "",
          precio_litro: data.precio_litro ?? "",
          observaciones: obs,
        });
        setMostrarObsPrecios(Boolean(obs.trim()));
      }
    } catch {
      // mantener vacíos
    } finally {
      setLoadingPrecios(false);
    }
  };

  const cargarSeguroFlota = async () => {
    setLoadingSeguro(true);
    try {
      const data = await apiRequest("/catalogos/seguros-flota");
      setSeguroActual(data || null);
      if (data) {
        const obs = data.observaciones || "";
        setMontoSemestralInput(String(data.monto_semestral ?? ""));
        setFechaInicioSeguro(
          String(data.fecha_inicio || hoyIso()).slice(0, 10),
        );
        setObservacionesSeguro(obs);
        setMostrarObsSeguro(Boolean(obs.trim()));
      }
    } catch {
      setSeguroActual(null);
    } finally {
      setLoadingSeguro(false);
    }
  };

  const cargarLogs = async () => {
    setLoadingLogs(true);
    try {
      const data = await apiRequest("/auth/auditoria");
      setLogs(Array.isArray(data) ? data : []);
    } catch {
      setLogs([]);
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    cargarSesionActual();
    cargarUsuarios();
    cargarUbicacionesYEstaciones();
    cargarDistancias();
    cargarPreciosViaje();
    cargarSeguroFlota();
  }, []);

  useEffect(() => {
    if (tab === "movimientos") {
      cargarSesionActual();
      cargarUsuarios();
      cargarLogs();
    }
  }, [tab]);

  const ubicacionesSinCliente = useMemo(() => {
    const idsConCliente = new Set(
      estaciones.map((e) => Number(e.ubicacion_id)).filter((id) => Boolean(id)),
    );
    const q = busquedaUbicacion.trim().toLowerCase();
    return ubicaciones
      .filter((u) => !idsConCliente.has(Number(u.id)))
      .filter((u) => {
        if (!q) return true;
        return `${u.nombre || ""} ${u.direccion || ""} ${u.localidad || ""}`
          .toLowerCase()
          .includes(q);
      });
  }, [ubicaciones, estaciones, busquedaUbicacion]);

  const todasLasUbicaciones = useMemo(() => {
    const map = new Map();

    for (const u of ubicaciones) {
      if (u?.id == null) continue;
      map.set(Number(u.id), {
        id: Number(u.id),
        nombre: u.nombre || `Ubicación #${u.id}`,
        direccion: u.direccion || "",
        localidad: u.localidad || "",
        latitud: u.latitud,
        longitud: u.longitud,
        clienteId: null,
        clienteNombre: "",
      });
    }

    for (const e of estaciones) {
      const ubId = Number(e?.ubicacion_id ?? e?.id);
      if (!ubId) continue;
      const prev = map.get(ubId);
      const clienteId = e?.cliente_id != null ? Number(e.cliente_id) : null;
      const clienteNombre = String(
        e?.cliente_nombre || e?.razon_social || e?.cliente?.nombre || "",
      ).trim();
      const nombreEstacion = String(e?.nombre_estacion || "").trim();

      map.set(ubId, {
        id: ubId,
        nombre:
          nombreEstacion || prev?.nombre || e?.nombre || `Estación #${ubId}`,
        direccion: prev?.direccion || e?.direccion || "",
        localidad: prev?.localidad || e?.localidad || "",
        latitud: prev?.latitud ?? e?.latitud,
        longitud: prev?.longitud ?? e?.longitud,
        clienteId: clienteId ?? prev?.clienteId ?? null,
        clienteNombre: clienteNombre || prev?.clienteNombre || "",
      });
    }

    return Array.from(map.values()).sort((a, b) =>
      formatearTextoUbicacion(a).localeCompare(
        formatearTextoUbicacion(b),
        "es",
      ),
    );
  }, [ubicaciones, estaciones]);

  const origenSeleccionado = useMemo(
    () => todasLasUbicaciones.find((u) => u.id === Number(desdeId)) || null,
    [todasLasUbicaciones, desdeId],
  );

  // Destinos ya cargados en CUALQUIER sentido (A->B o B->A) para el origen elegido
  const paresYaRegistradosParaDesde = useMemo(() => {
    if (!desdeId) return new Set();
    const origenNum = Number(desdeId);
    const set = new Set();

    for (const d of distancias) {
      if (editandoDistanciaId && Number(d.id) === Number(editandoDistanciaId)) {
        continue;
      }
      const o = Number(d.ubicacion_origen_id);
      const dest = Number(d.ubicacion_destino_id);
      if (o === origenNum) set.add(dest);
      if (dest === origenNum) set.add(o);
    }
    return set;
  }, [distancias, desdeId, editandoDistanciaId]);

  const opcionesHasta = useMemo(() => {
    const origenNum = Number(desdeId);
    const clienteOrigenId = origenSeleccionado?.clienteId ?? null;

    return todasLasUbicaciones.filter((u) => {
      if (origenNum && u.id === origenNum) return false;
      if (paresYaRegistradosParaDesde.has(u.id)) return false;

      // Si el origen es estación de un cliente, no mostrar estaciones de OTROS clientes
      if (clienteOrigenId != null && u.clienteId != null) {
        return u.clienteId === clienteOrigenId;
      }
      return true;
    });
  }, [
    todasLasUbicaciones,
    desdeId,
    origenSeleccionado,
    paresYaRegistradosParaDesde,
  ]);

  const distanciasFiltradas = useMemo(() => {
    const q = busquedaDistancia.trim().toLowerCase();
    if (!q) return distancias;
    return distancias.filter((d) =>
      `${d.origen_nombre || ""} ${d.destino_nombre || ""} ${d.observaciones || ""}`
        .toLowerCase()
        .includes(q),
    );
  }, [distancias, busquedaDistancia]);

  const resumenSeguro = useMemo(() => {
    const monto = Number(montoSemestralInput);
    if (Number.isNaN(monto) || monto <= 0) {
      return {
        ivaTotal: 0,
        cuotaMensual: 0,
        montoPrimerMes: 0,
        vencimiento: sumarMesesIso(fechaInicioSeguro || hoyIso(), 6),
      };
    }
    const ivaTotal = Number((monto * 0.21).toFixed(2));
    const cuotaMensual = Number((monto / 6).toFixed(2));
    const montoPrimerMes = Number((cuotaMensual + ivaTotal).toFixed(2));
    return {
      ivaTotal,
      cuotaMensual,
      montoPrimerMes,
      vencimiento: sumarMesesIso(fechaInicioSeguro || hoyIso(), 6),
    };
  }, [montoSemestralInput, fechaInicioSeguro]);

  const alertaRenovacionSeguro = useMemo(() => {
    const refVenc = seguroActual?.fecha_vencimiento
      ? String(seguroActual.fecha_vencimiento).slice(0, 10)
      : resumenSeguro.vencimiento;
    if (!refVenc) return null;
    const hoy = new Date(`${hoyIso()}T12:00:00`);
    const venc = new Date(`${refVenc}T12:00:00`);
    const diasRestantes = Math.ceil((venc - hoy) / (1000 * 60 * 60 * 24));
    if (diasRestantes <= 0) {
      return {
        vencido: true,
        texto: `El seguro semestral venció el ${refVenc.split("-").reverse().join("/")}. Actualizá el monto para el nuevo semestre.`,
      };
    }
    if (diasRestantes <= 20) {
      return {
        vencido: false,
        texto: `Faltan ${diasRestantes} días para cumplir los 6 meses (${refVenc.split("-").reverse().join("/")}). Recordá actualizar el precio del seguro.`,
      };
    }
    return null;
  }, [seguroActual, resumenSeguro.vencimiento]);

  const consultarSugerenciaGoogleMaps = async (
    origenObj,
    destinoObj,
    { sobrescribirKm = true } = {},
  ) => {
    setSugerenciaMapsKm(null);
    if (!origenObj || !destinoObj) return;
    if (
      origenObj.latitud == null ||
      origenObj.longitud == null ||
      destinoObj.latitud == null ||
      destinoObj.longitud == null
    ) {
      return;
    }

    const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
    if (!apiKey) {
      const haversine = calcularDistanciaHaversineKm(
        origenObj.latitud,
        origenObj.longitud,
        destinoObj.latitud,
        destinoObj.longitud,
      );
      if (haversine != null) {
        setSugerenciaMapsKm(haversine);
        if (sobrescribirKm) setKmTotalesInput(String(haversine));
      }
      return;
    }

    setSugiriendoKm(true);
    try {
      const resp = await fetch(
        "https://routes.googleapis.com/directions/v2:computeRoutes",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,
            "X-Goog-FieldMask": "routes.distanceMeters",
          },
          body: JSON.stringify({
            origin: {
              location: {
                latLng: {
                  latitude: Number(origenObj.latitud),
                  longitude: Number(origenObj.longitud),
                },
              },
            },
            destination: {
              location: {
                latLng: {
                  latitude: Number(destinoObj.latitud),
                  longitude: Number(destinoObj.longitud),
                },
              },
            },
            travelMode: "DRIVE",
          }),
        },
      );
      const data = await resp.json();
      const metros = data?.routes?.[0]?.distanceMeters;
      if (typeof metros === "number" && metros > 0) {
        const km = Number((metros / 1000).toFixed(2));
        setSugerenciaMapsKm(km);
        if (sobrescribirKm) setKmTotalesInput(String(km));
      }
    } catch {
      const haversine = calcularDistanciaHaversineKm(
        origenObj.latitud,
        origenObj.longitud,
        destinoObj.latitud,
        destinoObj.longitud,
      );
      if (haversine != null) {
        setSugerenciaMapsKm(haversine);
        if (sobrescribirKm) setKmTotalesInput(String(haversine));
      }
    } finally {
      setSugiriendoKm(false);
    }
  };

  const handleSeleccionarDesde = (nuevoDesde) => {
    setDesdeId(nuevoDesde);
    setHastaId("");
    setSugerenciaMapsKm(null);
    if (!editandoDistanciaId) setKmTotalesInput("");
    setErrorDistancia("");
  };

  const handleSeleccionarHasta = (nuevoHasta) => {
    setHastaId(nuevoHasta);
    setErrorDistancia("");
    if (!nuevoHasta) {
      setSugerenciaMapsKm(null);
      return;
    }
    const origenObj = todasLasUbicaciones.find((u) => u.id === Number(desdeId));
    const destinoObj = todasLasUbicaciones.find(
      (u) => u.id === Number(nuevoHasta),
    );
    consultarSugerenciaGoogleMaps(origenObj, destinoObj, {
      sobrescribirKm: !editandoDistanciaId,
    });
  };

  const limpiarFormularioDistancia = () => {
    setEditandoDistanciaId(null);
    setHastaId("");
    setKmTotalesInput("");
    setKmZonaFriaInput("0");
    setObservacionesDistancia("");
    setMostrarZonaFria(false);
    setMostrarObservaciones(false);
    setSugerenciaMapsKm(null);
    setErrorDistancia("");
  };

  const empezarEditarDistancia = (d) => {
    const tieneZonaFria = Number(d.km_zona_fria || 0) > 0;
    const tieneObs = Boolean(String(d.observaciones || "").trim());

    setEditandoDistanciaId(d.id);
    setDesdeId(String(d.ubicacion_origen_id));
    setHastaId(String(d.ubicacion_destino_id));
    setKmTotalesInput(String(d.km_totales ?? ""));
    setKmZonaFriaInput(String(d.km_zona_fria ?? "0"));
    setObservacionesDistancia(d.observaciones || "");
    setMostrarZonaFria(tieneZonaFria);
    setMostrarObservaciones(tieneObs);
    setErrorDistancia("");

    const origenObj = todasLasUbicaciones.find(
      (u) => u.id === Number(d.ubicacion_origen_id),
    );
    const destinoObj = todasLasUbicaciones.find(
      (u) => u.id === Number(d.ubicacion_destino_id),
    );
    consultarSugerenciaGoogleMaps(origenObj, destinoObj, {
      sobrescribirKm: false,
    });

    setTimeout(() => {
      formDistanciaRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
      kmInputRef.current?.focus();
    }, 50);
  };

  const handleGuardarDistancia = async (e) => {
    e.preventDefault();
    setErrorDistancia("");

    if (!desdeId || !hastaId) {
      setErrorDistancia("Seleccioná origen (Desde) y destino (Hasta).");
      return;
    }
    if (Number(desdeId) === Number(hastaId)) {
      setErrorDistancia("El origen y el destino no pueden ser iguales.");
      return;
    }
    const kmNum = Number(kmTotalesInput);
    if (Number.isNaN(kmNum) || kmNum < 0) {
      setErrorDistancia("Ingresá un kilometraje válido.");
      return;
    }

    const kmFriaFinal = mostrarZonaFria ? Number(kmZonaFriaInput || 0) : 0;
    const obsFinal = mostrarObservaciones
      ? observacionesDistancia.trim() || null
      : null;

    setGuardandoDistancia(true);
    try {
      if (editandoDistanciaId) {
        await apiRequest(`/viajes/distancias/${editandoDistanciaId}`, {
          method: "PUT",
          body: JSON.stringify({
            km_totales: kmNum,
            km_zona_fria: kmFriaFinal,
            observaciones: obsFinal,
          }),
        });
      } else {
        await apiRequest("/viajes/distancias", {
          method: "POST",
          body: JSON.stringify({
            ubicacion_origen_id: Number(desdeId),
            ubicacion_destino_id: Number(hastaId),
            km_totales: kmNum,
            km_zona_fria: kmFriaFinal,
            observaciones: obsFinal,
          }),
        });
      }
      limpiarFormularioDistancia();
      await cargarDistancias();
    } catch (err) {
      setErrorDistancia(err.message || "No se pudo guardar la distancia");
    } finally {
      setGuardandoDistancia(false);
    }
  };

  const handleGuardarPrecios = async (e) => {
    e.preventDefault();
    setMsgPrecios({ type: "", text: "" });
    setGuardandoPrecios(true);
    try {
      const data = await apiRequest("/catalogos/precios-viaje", {
        method: "PUT",
        body: JSON.stringify({
          precio_km_ruta: Number(preciosViaje.precio_km_ruta || 0),
          precio_km_zona_fria: Number(preciosViaje.precio_km_zona_fria || 0),
          precio_metro_cubico: Number(preciosViaje.precio_metro_cubico || 0),
          precio_litro: Number(preciosViaje.precio_litro || 0),
          observaciones: mostrarObsPrecios
            ? preciosViaje.observaciones?.trim() || null
            : null,
        }),
      });
      const obs = data.observaciones || "";
      setPreciosViaje({
        precio_km_ruta: data.precio_km_ruta ?? "",
        precio_km_zona_fria: data.precio_km_zona_fria ?? "",
        precio_metro_cubico: data.precio_metro_cubico ?? "",
        precio_litro: data.precio_litro ?? "",
        observaciones: obs,
      });
      setMostrarObsPrecios(Boolean(obs.trim()));
      setMsgPrecios({ type: "ok", text: "Precios de viaje guardados." });
    } catch (err) {
      setMsgPrecios({
        type: "error",
        text: err.message || "No se pudieron guardar los precios",
      });
    } finally {
      setGuardandoPrecios(false);
    }
  };

  const handleGuardarSeguro = async (e) => {
    e.preventDefault();
    setMsgSeguro({ type: "", text: "" });
    setGuardandoSeguro(true);
    try {
      const data = await apiRequest("/catalogos/seguros-flota", {
        method: "PUT",
        body: JSON.stringify({
          monto_semestral: Number(montoSemestralInput),
          iva_porcentaje: 21,
          fecha_inicio: fechaInicioSeguro,
          observaciones: mostrarObsSeguro
            ? observacionesSeguro.trim() || null
            : null,
        }),
      });
      setSeguroActual(data);
      setMostrarObsSeguro(Boolean(String(data?.observaciones || "").trim()));
      setMsgSeguro({
        type: "ok",
        text: "Seguro semestral de la flota guardado.",
      });
    } catch (err) {
      setMsgSeguro({
        type: "error",
        text: err.message || "No se pudo guardar el seguro",
      });
    } finally {
      setGuardandoSeguro(false);
    }
  };

  const usuariosActivos = useMemo(
    () => usuarios.filter((u) => Boolean(u.activo)),
    [usuarios],
  );

  const { mapaUsuariosPorId, mapaUsuariosPorLogin, mapaUsuariosPorNombre } =
    useMemo(() => {
      const porId = new Map();
      const porLogin = new Map();
      const porNombre = new Map();
      for (const u of usuarios) {
        const nombreVisible = String(u.nombre || u.usuario || "").trim();
        if (!nombreVisible) continue;
        if (u.id != null) {
          porId.set(Number(u.id), nombreVisible);
        }
        if (u.usuario) {
          porLogin.set(String(u.usuario).trim().toLowerCase(), nombreVisible);
        }
        if (u.nombre) {
          porNombre.set(String(u.nombre).trim().toLowerCase(), nombreVisible);
        }
      }
      return {
        mapaUsuariosPorId: porId,
        mapaUsuariosPorLogin: porLogin,
        mapaUsuariosPorNombre: porNombre,
      };
    }, [usuarios]);

  const opcionesUsuarios = useMemo(() => {
    const lista = [...usuarios].sort((a, b) =>
      String(a.nombre || "").localeCompare(String(b.nombre || ""), "es"),
    );
    return lista.map((u) => ({
      id: String(u.id),
      nombre: u.nombre || u.usuario,
    }));
  }, [usuarios]);

  const logsFiltrados = useMemo(() => {
    const q = busquedaLog.trim().toLowerCase();
    return logs.filter((log) => {
      if (filtroUsuario !== "todos") {
        const uid = resolverUsuarioIdLog(log, sesionUsuario);
        if (uid == null || String(uid) !== filtroUsuario) return false;
      }

      const accion = String(log.accion || log.evento || "").toUpperCase();
      if (filtroAccion !== "TODAS" && accion !== filtroAccion) return false;

      const moduloLog = resolverModuloLog(log);
      if (filtroModulo !== "todos" && moduloLog !== filtroModulo) return false;

      if (q) {
        const nombreUsr = resolverNombreUsuarioLog(
          log,
          mapaUsuariosPorId,
          mapaUsuariosPorLogin,
          mapaUsuariosPorNombre,
          sesionUsuario,
          usuariosActivos,
        );
        const texto = [
          nombreUsr,
          moduloLog,
          accion,
          limpiarDetalle(log.detalle || log.descripcion),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!texto.includes(q)) return false;
      }

      return true;
    });
  }, [
    logs,
    filtroUsuario,
    filtroAccion,
    filtroModulo,
    busquedaLog,
    sesionUsuario,
    usuariosActivos,
    mapaUsuariosPorId,
    mapaUsuariosPorLogin,
    mapaUsuariosPorNombre,
  ]);

  const ubicacionModalInicial = useMemo(() => {
    if (ubicacionEditando) return ubicacionEditando;
    return { es_eventual: 0 };
  }, [ubicacionEditando]);

  const abrirNuevoUsuario = () => {
    setUsuarioEditando(null);
    setFormUsuario(EMPTY_USUARIO);
    setErrorUsuario("");
    setModalUsuarioOpen(true);
  };

  const abrirEditarUsuario = (u) => {
    setUsuarioEditando(u);
    setFormUsuario({
      nombre: u.nombre || "",
      usuario: u.usuario || "",
      password: "",
      activo: Boolean(u.activo),
    });
    setErrorUsuario("");
    setModalUsuarioOpen(true);
  };

  const handleGuardarUsuario = async (e) => {
    e.preventDefault();
    setErrorUsuario("");
    setGuardandoUsuario(true);

    try {
      const payload = {
        nombre: formUsuario.nombre.trim(),
        usuario: formUsuario.usuario.trim(),
        activo: formUsuario.activo ? 1 : 0,
      };
      if (formUsuario.password.trim()) {
        payload.password = formUsuario.password.trim();
      }

      if (usuarioEditando?.id) {
        await apiRequest(`/auth/usuarios/${usuarioEditando.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest("/auth/usuarios", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      setModalUsuarioOpen(false);
      await cargarUsuarios();
    } catch (err) {
      setErrorUsuario(err.message || "No se pudo guardar el usuario");
    } finally {
      setGuardandoUsuario(false);
    }
  };

  const handleConfirmDeleted = (idEliminado) => {
    if (eliminarCfg.tipoEntidad === "usuario") {
      setUsuarios((prev) => prev.filter((u) => u.id !== idEliminado));
    } else if (eliminarCfg.tipoEntidad === "ubicacion") {
      const idNum = Number(idEliminado);
      setUbicaciones((prev) => prev.filter((u) => Number(u.id) !== idNum));
      setDistancias((prev) => {
        const restantes = prev.filter(
          (d) =>
            Number(d.ubicacion_origen_id) !== idNum &&
            Number(d.ubicacion_destino_id) !== idNum,
        );
        if (
          editandoDistanciaId &&
          !restantes.some((d) => Number(d.id) === Number(editandoDistanciaId))
        ) {
          limpiarFormularioDistancia();
        }
        return restantes;
      });
    } else if (eliminarCfg.tipoEntidad === "distancia") {
      setDistancias((prev) =>
        prev.filter((d) => Number(d.id) !== Number(idEliminado)),
      );
      if (Number(editandoDistanciaId) === Number(idEliminado)) {
        limpiarFormularioDistancia();
      }
    }
  };

  const limpiarFiltrosLogs = () => {
    setFiltroUsuario("todos");
    setFiltroAccion("TODAS");
    setFiltroModulo("todos");
    setBusquedaLog("");
  };

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <section className="rounded-3xl border border-amber-200/80 bg-gradient-to-r from-amber-50 via-yellow-50/70 to-orange-50/60 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 text-amber-900 text-xs font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              Administración del sistema
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
              Configuración
            </h1>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTab("usuarios")}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-semibold transition cursor-pointer ${
                tab === "usuarios"
                  ? "bg-amber-600 text-white shadow-sm hover:bg-amber-700"
                  : "neuro-btn text-slate-700 hover:text-amber-900"
              }`}
            >
              <Users className="w-4 h-4" />
              Usuarios
            </button>

            <button
              type="button"
              onClick={() => setTab("ubicaciones")}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-semibold transition cursor-pointer ${
                tab === "ubicaciones"
                  ? "bg-amber-600 text-white shadow-sm hover:bg-amber-700"
                  : "neuro-btn text-slate-700 hover:text-amber-900"
              }`}
            >
              <MapPin className="w-4 h-4" />
              Ubicaciones y distancia
            </button>

            <button
              type="button"
              onClick={() => setTab("precios")}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-semibold transition cursor-pointer ${
                tab === "precios"
                  ? "bg-amber-600 text-white shadow-sm hover:bg-amber-700"
                  : "neuro-btn text-slate-700 hover:text-amber-900"
              }`}
            >
              <DollarSign className="w-4 h-4" />
              Precios de viaje
            </button>

            <button
              type="button"
              onClick={() => setTab("seguros")}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-semibold transition cursor-pointer ${
                tab === "seguros"
                  ? "bg-amber-600 text-white shadow-sm hover:bg-amber-700"
                  : "neuro-btn text-slate-700 hover:text-amber-900"
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
              Seguros
              {alertaRenovacionSeguro && (
                <span className="w-2 h-2 rounded-full bg-rose-500" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setTab("movimientos")}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-semibold transition cursor-pointer ${
                tab === "movimientos"
                  ? "bg-amber-600 text-white shadow-sm hover:bg-amber-700"
                  : "neuro-btn text-slate-700 hover:text-amber-900"
              }`}
            >
              <History className="w-4 h-4" />
              Movimientos
            </button>
          </div>
        </div>
      </section>

      {tab === "usuarios" && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-slate-800">Usuarios</h2>
            <button
              type="button"
              onClick={abrirNuevoUsuario}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-semibold bg-sky-700 hover:bg-sky-800 text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nuevo usuario
            </button>
          </div>

          {loadingUsuarios ? (
            <p className="text-sm text-slate-500 py-4">Cargando usuarios...</p>
          ) : usuarios.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">
              No hay usuarios cargados.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2.5 px-3">Nombre</th>
                    <th className="py-2.5 px-3">Usuario</th>
                    <th className="py-2.5 px-3">Estado</th>
                    <th className="py-2.5 px-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {usuarios.map((u) => (
                    <tr key={u.id} className="hover:bg-amber-50/30">
                      <td className="py-3 px-3 font-semibold text-slate-800">
                        {u.nombre}
                      </td>
                      <td className="py-3 px-3 text-slate-600 font-mono text-xs">
                        {u.usuario}
                      </td>
                      <td className="py-3 px-3">
                        {u.activo ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700">
                            <UserCheck className="w-3.5 h-3.5" />
                            Activo
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-200 text-slate-600">
                            <UserX className="w-3.5 h-3.5" />
                            Inactivo
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right space-x-1">
                        <button
                          type="button"
                          onClick={() => abrirEditarUsuario(u)}
                          className="p-2 rounded-xl text-slate-700 hover:bg-slate-100 cursor-pointer"
                          title="Editar usuario"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setEliminarCfg({
                              open: true,
                              endpoint: `/auth/usuarios/${u.id}`,
                              itemId: u.id,
                              itemLabel: `${u.nombre} (${u.usuario})`,
                              titulo: "Eliminar usuario",
                              tipoEntidad: "usuario",
                            })
                          }
                          className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Eliminar usuario"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === "ubicaciones" && (
        <div className="space-y-5">
          {/* Bloque 1: Ubicaciones (verde reservado para Nueva ubicación) */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <h2 className="text-base font-bold text-slate-800">
                  Ubicaciones
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">
                  {ubicacionesSinCliente.length}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={busquedaUbicacion}
                    onChange={(e) => setBusquedaUbicacion(e.target.value)}
                    placeholder="Filtrar ubicación..."
                    className="pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-400"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setUbicacionEditando(null);
                    setModalUbicacionOpen(true);
                  }}
                  className="neuro-btn-add inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-2xl text-xs sm:text-sm font-semibold text-white cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Nueva ubicación
                </button>
              </div>
            </div>

            {loadingUbicaciones ? (
              <p className="text-sm text-slate-500 py-3">
                Cargando ubicaciones...
              </p>
            ) : ubicacionesSinCliente.length === 0 ? (
              <p className="text-sm text-slate-500 py-3">
                No hay ubicaciones cargadas.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto pr-1">
                {ubicacionesSinCliente.map((ub) => (
                  <div
                    key={ub.id}
                    className="px-3.5 py-2.5 rounded-2xl bg-slate-50/80 border border-slate-200 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-800 truncate">
                        {ub.nombre}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {ub.direccion || "Sin dirección"}
                        {ub.localidad ? ` · ${ub.localidad}` : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setUbicacionEditando(ub);
                          setModalUbicacionOpen(true);
                        }}
                        className="p-1.5 rounded-xl text-slate-700 hover:bg-slate-200/70 cursor-pointer"
                        title="Editar ubicación"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEliminarCfg({
                            open: true,
                            endpoint: `/catalogos/ubicaciones/${ub.id}`,
                            itemId: ub.id,
                            itemLabel: ub.nombre,
                            titulo: "Eliminar ubicación",
                            tipoEntidad: "ubicacion",
                          })
                        }
                        className="p-1.5 rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Eliminar ubicación"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Bloque 2: Distancias (Desde -> Hasta) */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="flex items-center gap-2">
                <Route className="w-4 h-4 text-indigo-600" />
                <h2 className="text-base font-bold text-slate-800">
                  Distancias registradas
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-800">
                  {distancias.length}
                </span>
              </div>

              {sugiriendoKm && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700">
                  <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                  Consultando sugerencia en Google Maps...
                </span>
              )}
            </div>

            <form
              ref={formDistanciaRef}
              onSubmit={handleGuardarDistancia}
              className={`p-4 rounded-2xl border-2 space-y-3.5 transition ${
                editandoDistanciaId
                  ? "bg-amber-50 border-amber-400 ring-2 ring-amber-300/60"
                  : "bg-slate-50 border-slate-200"
              }`}
            >
              {editandoDistanciaId && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-amber-400/25 border border-amber-400 text-xs font-bold text-amber-950">
                  <span>
                    MODO EDICIÓN — Estás actualizando los kilómetros de una
                    distancia existente
                  </span>
                  <button
                    type="button"
                    onClick={limpiarFormularioDistancia}
                    className="underline hover:text-slate-950 cursor-pointer"
                  >
                    Salir de edición
                  </button>
                </div>
              )}

              {errorDistancia && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {errorDistancia}
                </div>
              )}

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-end">
                <div className="xl:col-span-4">
                  <UbicacionAutocomplete
                    label="Desde"
                    value={desdeId}
                    options={todasLasUbicaciones}
                    disabled={Boolean(editandoDistanciaId)}
                    placeholder="Buscar ubicación o estación..."
                    onChange={handleSeleccionarDesde}
                  />
                </div>

                <div className="xl:col-span-4">
                  <UbicacionAutocomplete
                    label="Hasta"
                    value={hastaId}
                    options={opcionesHasta}
                    disabled={!desdeId || Boolean(editandoDistanciaId)}
                    placeholder={
                      desdeId
                        ? opcionesHasta.length === 0
                          ? "Sin destinos disponibles (ya cargados o de otro cliente)"
                          : "Mismo cliente o sin cliente..."
                        : "Primero elegí Desde"
                    }
                    onChange={handleSeleccionarHasta}
                  />
                </div>

                <div className="xl:col-span-2">
                  <div className="flex items-center justify-between gap-1 mb-1.5">
                    <label className="text-xs font-bold text-slate-700">
                      KM *
                    </label>
                    {sugerenciaMapsKm != null && !editandoDistanciaId && (
                      <button
                        type="button"
                        onClick={() =>
                          setKmTotalesInput(String(sugerenciaMapsKm))
                        }
                        className="text-[11px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                        title="Usar sugerencia de Google Maps"
                      >
                        {sugerenciaMapsKm} km
                      </button>
                    )}
                  </div>
                  <input
                    ref={kmInputRef}
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={kmTotalesInput}
                    onChange={(e) => setKmTotalesInput(e.target.value)}
                    placeholder="Ej: 145.50"
                    className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-400"
                  />
                </div>

                <div className="xl:col-span-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (mostrarZonaFria) {
                        setMostrarZonaFria(false);
                        setKmZonaFriaInput("0");
                      } else {
                        setMostrarZonaFria(true);
                      }
                    }}
                    className={`flex-1 inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      mostrarZonaFria
                        ? "bg-cyan-50 border-cyan-300 text-cyan-900"
                        : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {mostrarZonaFria ? "Zona fría activa" : "Agregar zona fría"}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="flex flex-wrap items-center gap-3">
                  {mostrarZonaFria && (
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-semibold text-cyan-900">
                        KM zona fría:
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={kmZonaFriaInput}
                        onChange={(e) => setKmZonaFriaInput(e.target.value)}
                        className="w-28 px-2.5 py-1.5 rounded-xl bg-white border border-cyan-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-cyan-400"
                      />
                    </div>
                  )}

                  {!mostrarObservaciones ? (
                    <button
                      type="button"
                      onClick={() => setMostrarObservaciones(true)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Agregar observación
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={observacionesDistancia}
                        onChange={(e) =>
                          setObservacionesDistancia(e.target.value)
                        }
                        placeholder="Observación opcional..."
                        className="w-64 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setMostrarObservaciones(false);
                          setObservacionesDistancia("");
                        }}
                        className="text-xs text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        Quitar
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {editandoDistanciaId && (
                    <button
                      type="button"
                      onClick={limpiarFormularioDistancia}
                      className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-amber-200/70 cursor-pointer"
                    >
                      Cancelar
                    </button>
                  )}

                  <button
                    type="submit"
                    disabled={guardandoDistancia}
                    className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold shadow-xs disabled:opacity-60 cursor-pointer ${
                      editandoDistanciaId
                        ? "bg-amber-500 hover:bg-amber-600 text-slate-950 border border-amber-600"
                        : "bg-indigo-600 hover:bg-indigo-700 text-white"
                    }`}
                  >
                    <Save className="w-4 h-4" />
                    {guardandoDistancia
                      ? "Guardando..."
                      : editandoDistanciaId
                        ? "Actualizar km"
                        : "Guardar"}
                  </button>
                </div>
              </div>
            </form>

            <div className="flex items-center justify-between gap-2">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={busquedaDistancia}
                  onChange={(e) => setBusquedaDistancia(e.target.value)}
                  placeholder="Buscar distancia guardada..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-400"
                />
              </div>
            </div>

            {loadingDistancias ? (
              <p className="text-sm text-slate-500 py-3">
                Cargando distancias...
              </p>
            ) : distanciasFiltradas.length === 0 ? (
              <p className="text-sm text-slate-500 py-3">
                No hay distancias registradas.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <th className="py-2 px-3">Desde</th>
                      <th className="py-2 px-3">Hasta</th>
                      <th className="py-2 px-3">KM</th>
                      <th className="py-2 px-3">Zona fría</th>
                      <th className="py-2 px-3">Observaciones</th>
                      <th className="py-2 px-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {distanciasFiltradas.map((d) => {
                      const estaEditando =
                        Number(editandoDistanciaId) === Number(d.id);
                      return (
                        <tr
                          key={d.id}
                          className={
                            estaEditando
                              ? "bg-amber-100/80 font-medium"
                              : "hover:bg-indigo-50/30"
                          }
                        >
                          <td className="py-2.5 px-3 font-semibold text-slate-800">
                            {d.origen_nombre}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-800">
                            {d.destino_nombre}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-xs font-bold text-slate-900">
                            {Number(d.km_totales).toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-xs text-cyan-800">
                            {Number(d.km_zona_fria || 0).toFixed(2)}
                          </td>
                          <td className="py-2.5 px-3 text-xs text-slate-500">
                            {d.observaciones || "-"}
                          </td>
                          <td className="py-2.5 px-3 text-right space-x-1 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => empezarEditarDistancia(d)}
                              className="p-1.5 rounded-xl text-amber-800 hover:bg-amber-100 cursor-pointer"
                              title="Editar kilómetros"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEliminarCfg({
                                  open: true,
                                  endpoint: `/viajes/distancias/${d.id}`,
                                  itemId: d.id,
                                  itemLabel: `${d.origen_nombre} → ${d.destino_nombre}`,
                                  titulo: "Eliminar distancia",
                                  tipoEntidad: "distancia",
                                })
                              }
                              className="p-1.5 rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Eliminar distancia"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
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
      )}

      {tab === "precios" && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-800">
                Precios de viaje
              </h2>
              <p className="text-xs text-slate-500">
                Tarifas base para cargar o editar cuando lo necesites.
              </p>
            </div>
          </div>

          {msgPrecios.text && (
            <div
              className={`p-3 rounded-2xl border text-xs font-semibold ${
                msgPrecios.type === "ok"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                  : "bg-rose-50 border-rose-200 text-rose-700"
              }`}
            >
              {msgPrecios.text}
            </div>
          )}

          {loadingPrecios ? (
            <p className="text-sm text-slate-500 py-4">Cargando precios...</p>
          ) : (
            <form onSubmit={handleGuardarPrecios} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Precio por kilómetro ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={preciosViaje.precio_km_ruta}
                    onChange={(e) =>
                      setPreciosViaje({
                        ...preciosViaje,
                        precio_km_ruta: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    KM zona fría ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={preciosViaje.precio_km_zona_fria}
                    onChange={(e) =>
                      setPreciosViaje({
                        ...preciosViaje,
                        precio_km_zona_fria: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Precio por metro cúbico ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={preciosViaje.precio_metro_cubico}
                    onChange={(e) =>
                      setPreciosViaje({
                        ...preciosViaje,
                        precio_metro_cubico: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Precio por litro ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={preciosViaje.precio_litro}
                    onChange={(e) =>
                      setPreciosViaje({
                        ...preciosViaje,
                        precio_litro: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                {!mostrarObsPrecios ? (
                  <button
                    type="button"
                    onClick={() => setMostrarObsPrecios(true)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Agregar observación
                  </button>
                ) : (
                  <div className="flex-1 min-w-[240px] max-w-lg flex items-center gap-2">
                    <input
                      type="text"
                      value={preciosViaje.observaciones}
                      onChange={(e) =>
                        setPreciosViaje({
                          ...preciosViaje,
                          observaciones: e.target.value,
                        })
                      }
                      placeholder="Observación opcional..."
                      className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setMostrarObsPrecios(false);
                        setPreciosViaje((prev) => ({
                          ...prev,
                          observaciones: "",
                        }));
                      }}
                      className="text-xs text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                    >
                      Quitar
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={guardandoPrecios}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-sm font-semibold bg-sky-700 hover:bg-sky-800 text-white disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {guardandoPrecios ? "Guardando..." : "Guardar precios"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {tab === "seguros" && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-800">
                Seguro semestral de la flota
              </h2>
              <p className="text-xs text-slate-500">
                Póliza única para toda la flota en 6 cuotas mensuales. En el 1°
                mes se suma el IVA total (21%).
              </p>
            </div>
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-900 self-start sm:self-auto">
              Vigencia 6 meses
            </span>
          </div>

          {alertaRenovacionSeguro && (
            <div
              className={`p-3.5 rounded-2xl border text-xs sm:text-sm font-semibold flex items-center gap-2.5 ${
                alertaRenovacionSeguro.vencido
                  ? "bg-rose-50 border-rose-200 text-rose-800"
                  : "bg-amber-50 border-amber-300 text-amber-900"
              }`}
            >
              <ShieldAlert className="w-4 h-4 shrink-0" />
              {alertaRenovacionSeguro.texto}
            </div>
          )}

          {msgSeguro.text && (
            <div
              className={`p-3 rounded-2xl border text-xs font-semibold ${
                msgSeguro.type === "ok"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                  : "bg-rose-50 border-rose-200 text-rose-700"
              }`}
            >
              {msgSeguro.text}
            </div>
          )}

          {loadingSeguro ? (
            <p className="text-sm text-slate-500 py-4">Cargando seguro...</p>
          ) : (
            <form onSubmit={handleGuardarSeguro} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Precio semestral de la flota ($) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={montoSemestralInput}
                    onChange={(e) => setMontoSemestralInput(e.target.value)}
                    placeholder="Ej: 30000000"
                    className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Fecha de inicio del semestre *
                  </label>
                  <input
                    type="date"
                    required
                    value={fechaInicioSeguro}
                    onChange={(e) => setFechaInicioSeguro(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>

                <div className="px-4 py-2.5 rounded-2xl bg-amber-50 border border-amber-300 flex flex-col justify-center">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-amber-800">
                    Fecha de vencimiento
                  </span>
                  <span className="text-xl sm:text-2xl font-extrabold font-mono text-amber-950 leading-tight">
                    {resumenSeguro.vencimiento.split("-").reverse().join("/")}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                  <p className="text-[11px] font-semibold uppercase text-slate-500">
                    IVA total (21%)
                  </p>
                  <p className="text-lg font-bold font-mono text-slate-900 mt-0.5">
                    {fmtMoneda(resumenSeguro.ivaTotal)}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                  <p className="text-[11px] font-semibold uppercase text-slate-500">
                    Cuota mensual (÷ 6)
                  </p>
                  <p className="text-lg font-bold font-mono text-slate-900 mt-0.5">
                    {fmtMoneda(resumenSeguro.cuotaMensual)}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200">
                  <p className="text-[11px] font-semibold uppercase text-amber-800">
                    1° mes (cuota + IVA total)
                  </p>
                  <p className="text-lg font-bold font-mono text-amber-950 mt-0.5">
                    {fmtMoneda(resumenSeguro.montoPrimerMes)}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                {!mostrarObsSeguro ? (
                  <button
                    type="button"
                    onClick={() => setMostrarObsSeguro(true)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Agregar observación
                  </button>
                ) : (
                  <div className="flex-1 min-w-[240px] max-w-lg flex items-center gap-2">
                    <input
                      type="text"
                      value={observacionesSeguro}
                      onChange={(e) => setObservacionesSeguro(e.target.value)}
                      placeholder="Observación opcional..."
                      className="w-full px-3.5 py-2 rounded-2xl bg-slate-50 border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setMostrarObsSeguro(false);
                        setObservacionesSeguro("");
                      }}
                      className="text-xs text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                    >
                      Quitar
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={guardandoSeguro}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-sm font-semibold bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {guardandoSeguro ? "Guardando..." : "Guardar seguro"}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {tab === "movimientos" && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h2 className="text-base font-bold text-slate-800">
              Movimientos del sistema
            </h2>

            <button
              type="button"
              onClick={() => {
                cargarSesionActual();
                cargarUsuarios();
                cargarLogs();
              }}
              disabled={loadingLogs}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 text-xs sm:text-sm font-semibold hover:bg-amber-100 disabled:opacity-60 cursor-pointer self-start sm:self-auto"
            >
              <RefreshCw
                className={`w-4 h-4 ${loadingLogs ? "animate-spin" : ""}`}
              />
              Actualizar
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={busquedaLog}
                onChange={(e) => setBusquedaLog(e.target.value)}
                placeholder="Buscar detalle o usuario..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
            </div>

            <select
              value={filtroUsuario}
              onChange={(e) => setFiltroUsuario(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              <option value="todos">Todos los usuarios</option>
              {opcionesUsuarios.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.nombre}
                </option>
              ))}
            </select>

            <select
              value={filtroModulo}
              onChange={(e) => setFiltroModulo(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              <option value="todos">Todos los módulos</option>
              {MODULOS_PERMITIDOS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={filtroAccion}
                  onChange={(e) => setFiltroAccion(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-white border border-slate-200 text-xs sm:text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-400"
                >
                  <option value="TODAS">Todas las acciones</option>
                  <option value="CREAR">CREAR</option>
                  <option value="EDITAR">EDITAR</option>
                  <option value="ELIMINAR">ELIMINAR</option>
                </select>
              </div>

              {(filtroUsuario !== "todos" ||
                filtroAccion !== "TODAS" ||
                filtroModulo !== "todos" ||
                busquedaLog.trim()) && (
                <button
                  type="button"
                  onClick={limpiarFiltrosLogs}
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70 cursor-pointer"
                  title="Limpiar filtros"
                >
                  Limpiar
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>
              Mostrando{" "}
              <strong className="text-slate-700">{logsFiltrados.length}</strong>{" "}
              de <strong className="text-slate-700">{logs.length}</strong>{" "}
              movimientos
            </span>
          </div>

          {loadingLogs ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              Cargando movimientos...
            </p>
          ) : logsFiltrados.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              {logs.length === 0
                ? "Sin registros en auditoría todavía."
                : "No hay movimientos que coincidan con los filtros."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2.5 px-3">Fecha</th>
                    <th className="py-2.5 px-3">Usuario</th>
                    <th className="py-2.5 px-3">Acción</th>
                    <th className="py-2.5 px-3">Módulo</th>
                    <th className="py-2.5 px-3">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logsFiltrados.map((log, i) => {
                    const accion = String(
                      log.accion || log.evento || "",
                    ).toUpperCase();
                    const badgeClass =
                      ACCION_ESTILOS[accion] ||
                      "bg-slate-100 text-slate-700 border-slate-200";
                    const usuarioTexto = resolverNombreUsuarioLog(
                      log,
                      mapaUsuariosPorId,
                      mapaUsuariosPorLogin,
                      mapaUsuariosPorNombre,
                      sesionUsuario,
                      usuariosActivos,
                    );
                    const moduloTexto = etiquetaModulo(resolverModuloLog(log));
                    const detalleTexto = limpiarDetalle(
                      log.detalle || log.descripcion,
                    );

                    return (
                      <tr key={log.id ?? i} className="hover:bg-amber-50/30">
                        <td className="py-2.5 px-3 text-xs text-slate-500 font-mono whitespace-nowrap">
                          {formatearFechaHora(log)}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap font-semibold text-slate-800">
                          {usuarioTexto}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badgeClass}`}
                          >
                            {accion || "-"}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap font-medium text-slate-700">
                          {moduloTexto}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 text-xs max-w-xl">
                          {detalleTexto}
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

      {modalUsuarioOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-800">
                {usuarioEditando ? "Editar usuario" : "Nuevo usuario"}
              </h2>
              <button
                type="button"
                onClick={() => setModalUsuarioOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleGuardarUsuario} className="p-5 space-y-4">
              {errorUsuario && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {errorUsuario}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nombre completo *
                </label>
                <input
                  type="text"
                  required
                  value={formUsuario.nombre}
                  onChange={(e) =>
                    setFormUsuario({ ...formUsuario, nombre: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-2xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Usuario (login) *
                </label>
                <input
                  type="text"
                  required
                  value={formUsuario.usuario}
                  onChange={(e) =>
                    setFormUsuario({ ...formUsuario, usuario: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-2xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Contraseña{" "}
                  {usuarioEditando ? "(dejar en blanco para no cambiar)" : "*"}
                </label>
                <input
                  type="password"
                  required={!usuarioEditando}
                  value={formUsuario.password}
                  onChange={(e) =>
                    setFormUsuario({ ...formUsuario, password: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-2xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formUsuario.activo}
                  onChange={(e) =>
                    setFormUsuario({ ...formUsuario, activo: e.target.checked })
                  }
                  className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                />
                Usuario activo
              </label>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalUsuarioOpen(false)}
                  className="px-4 py-2 rounded-2xl text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoUsuario}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold bg-sky-700 hover:bg-sky-800 text-white disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {guardandoUsuario ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <NuevaUbicacionModal
        key={ubicacionEditando?.id || "nueva-ubicacion-config"}
        open={modalUbicacionOpen}
        onClose={() => setModalUbicacionOpen(false)}
        ubicacionInicial={ubicacionModalInicial}
        esEventualInicial={ubicacionEditando ? undefined : 0}
        forzarEsEventual={!ubicacionEditando}
        onSaved={() => {
          cargarUbicacionesYEstaciones();
          cargarDistancias();
        }}
      />

      <ConfirmarEliminarModal
        open={eliminarCfg.open}
        onClose={() => setEliminarCfg((prev) => ({ ...prev, open: false }))}
        endpoint={eliminarCfg.endpoint}
        itemId={eliminarCfg.itemId}
        itemLabel={eliminarCfg.itemLabel}
        titulo={eliminarCfg.titulo}
        onDeleted={handleConfirmDeleted}
      />
    </div>
  );
}
