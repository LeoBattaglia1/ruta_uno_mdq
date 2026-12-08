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

export default function ConfiguracionPage() {
  const [tab, setTab] = useState("usuarios"); // "usuarios" | "ubicaciones" | "movimientos"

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

  // Eliminación
  const [eliminarCfg, setEliminarCfg] = useState({
    open: false,
    endpoint: "",
    itemId: null,
    itemLabel: "",
    titulo: "",
    tipoEntidad: null,
  });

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
    cargarUsuarios();
    cargarUbicacionesYEstaciones();
  }, []);

  useEffect(() => {
    if (tab === "movimientos") {
      cargarLogs();
    }
  }, [tab]);

  const ubicacionesSinCliente = useMemo(() => {
    const idsConCliente = new Set(
      estaciones.map((e) => Number(e.ubicacion_id)).filter((id) => Boolean(id)),
    );
    return ubicaciones.filter((u) => !idsConCliente.has(Number(u.id)));
  }, [ubicaciones, estaciones]);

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

  return (
    <div className="p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-800">
          Configuración
        </h1>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab("usuarios")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold transition cursor-pointer ${
              tab === "usuarios"
                ? "neuro-btn-active text-white"
                : "neuro-btn text-slate-700"
            }`}
          >
            <Users className="w-4 h-4" />
            Usuarios
          </button>

          <button
            type="button"
            onClick={() => setTab("ubicaciones")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold transition cursor-pointer ${
              tab === "ubicaciones"
                ? "neuro-btn-active text-white"
                : "neuro-btn text-slate-700"
            }`}
          >
            <MapPin className="w-4 h-4" />
            Ubicaciones
          </button>

          <button
            type="button"
            onClick={() => setTab("movimientos")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold transition cursor-pointer ${
              tab === "movimientos"
                ? "neuro-btn-active text-white"
                : "neuro-btn text-slate-700"
            }`}
          >
            <History className="w-4 h-4" />
            Movimientos
          </button>
        </div>
      </div>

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
                    <tr key={u.id} className="hover:bg-slate-50">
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
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-800">Movimientos</h2>
          {loadingLogs ? (
            <p className="text-sm text-slate-500 py-4">
              Cargando movimientos...
            </p>
          ) : logs.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">
              Sin registros en auditoría todavía.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="py-2.5 px-3">Fecha</th>
                    <th className="py-2.5 px-3">Usuario</th>
                    <th className="py-2.5 px-3">Acción</th>
                    <th className="py-2.5 px-3">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((log, i) => (
                    <tr key={log.id ?? i} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 text-xs text-slate-500 font-mono">
                        {log.created_at || log.fecha || "-"}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-800">
                        {log.usuario ||
                          log.usuario_nombre ||
                          log.usuario_id ||
                          "-"}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        {log.accion || log.evento || "-"}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 text-xs">
                        {log.detalle || log.descripcion || "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modal Usuario */}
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
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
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
        ubicacionInicial={ubicacionEditando}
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
