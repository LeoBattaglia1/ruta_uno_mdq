import { useEffect, useMemo, useState } from "react";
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

export default function ConfiguracionPage() {
  const [tab, setTab] = useState("usuarios"); // "usuarios" | "ubicaciones" | "movimientos"

  // Usuario en sesión (desde /auth/me o storage)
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

  // Ubicaciones
  const [ubicaciones, setUbicaciones] = useState([]);
  const [estaciones, setEstaciones] = useState([]);
  const [loadingUbicaciones, setLoadingUbicaciones] = useState(true);
  const [modalUbicacionOpen, setModalUbicacionOpen] = useState(false);
  const [ubicacionEditando, setUbicacionEditando] = useState(null);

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
    return ubicaciones.filter((u) => !idsConCliente.has(Number(u.id)));
  }, [ubicaciones, estaciones]);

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
      setUbicaciones((prev) => prev.filter((u) => u.id !== idEliminado));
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
              Ubicaciones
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
              className="neuro-btn-add inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-semibold text-white cursor-pointer"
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
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-slate-800">Ubicaciones</h2>
            <button
              type="button"
              onClick={() => {
                setUbicacionEditando(null);
                setModalUbicacionOpen(true);
              }}
              className="neuro-btn-add inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-semibold text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nueva ubicación
            </button>
          </div>

          {loadingUbicaciones ? (
            <p className="text-sm text-slate-500 py-4">
              Cargando ubicaciones...
            </p>
          ) : ubicacionesSinCliente.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">
              No hay ubicaciones cargadas.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {ubicacionesSinCliente.map((ub) => (
                <div
                  key={ub.id}
                  className="p-4 rounded-2xl bg-slate-50/70 border border-slate-200 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-800 truncate">
                      {ub.nombre}
                    </p>
                    <p className="text-xs text-slate-600 truncate">
                      {ub.direccion || "Sin dirección"}
                      {ub.localidad ? ` · ${ub.localidad}` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setUbicacionEditando(ub);
                        setModalUbicacionOpen(true);
                      }}
                      className="p-2 rounded-xl text-slate-700 hover:bg-slate-200/70 cursor-pointer"
                      title="Editar ubicación"
                    >
                      <Pencil className="w-4 h-4" />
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
                      className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Eliminar ubicación"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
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
                  className="w-full px-3.5 py-2 rounded-2xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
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
                  className="w-full px-3.5 py-2 rounded-2xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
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
                  className="w-full px-3.5 py-2 rounded-2xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formUsuario.activo}
                  onChange={(e) =>
                    setFormUsuario({ ...formUsuario, activo: e.target.checked })
                  }
                  className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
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
                  className="neuro-btn-add inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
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
