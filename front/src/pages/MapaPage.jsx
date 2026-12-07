import { useState, useMemo, useEffect } from "react";
import { Plus, Eye, EyeOff, Pencil, Trash2 } from "lucide-react";
import NuevaUbicacionModal from "../components/NuevaUbicacionModal";
import ConfirmarEliminarModal from "../components/ConfirmarEliminarModal";
import MapaSelector, {
  TIPO_ESTILOS,
  getTipoEstilo,
} from "../components/MapaSelector";
import { apiRequest } from "../api/client";

export default function MapaPage() {
  const [ubicaciones, setUbicaciones] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState("");
  const [foco, setFoco] = useState({ lat: "", lng: "" });

  const [modalFormOpen, setModalFormOpen] = useState(false);
  const [ubicacionEditando, setUbicacionEditando] = useState(null);
  const [ubicacionAEliminar, setUbicacionAEliminar] = useState(null);

  useEffect(() => {
    let active = true;

    async function cargarUbicaciones() {
      setCargando(true);
      setErrorCarga("");
      try {
        const data = await apiRequest("/catalogos/ubicaciones");
        if (active) {
          setUbicaciones(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        if (active) {
          setErrorCarga(
            err.message || "No se pudieron cargar las ubicaciones.",
          );
        }
      } finally {
        if (active) {
          setCargando(false);
        }
      }
    }

    cargarUbicaciones();
    return () => {
      active = false;
    };
  }, []);

  const ubicacionesOrdenadas = useMemo(() => {
    return [...ubicaciones].sort((a, b) => {
      const aActiva = a.activo === 0 || a.activo === false ? 0 : 1;
      const bActiva = b.activo === 0 || b.activo === false ? 0 : 1;
      if (aActiva !== bActiva) return bActiva - aActiva;
      return (b.id || 0) - (a.id || 0);
    });
  }, [ubicaciones]);

  const marcadoresActivos = useMemo(
    () =>
      ubicacionesOrdenadas.filter(
        (u) => !(u.activo === 0 || u.activo === false),
      ),
    [ubicacionesOrdenadas],
  );

  const handleToggleVisible = async (e, ubi) => {
    e.stopPropagation();
    const esActiva = !(ubi.activo === 0 || ubi.activo === false);
    const nuevoEstado = esActiva ? 0 : 1;

    setUbicaciones((prev) =>
      prev.map((item) =>
        item === ubi ? { ...item, activo: nuevoEstado } : item,
      ),
    );

    if (ubi.id) {
      try {
        await apiRequest(`/catalogos/ubicaciones/${ubi.id}/estado`, {
          method: "PATCH",
          body: JSON.stringify({ activo: Boolean(nuevoEstado) }),
        });
      } catch {
        setUbicaciones((prev) =>
          prev.map((item) =>
            item === ubi ? { ...item, activo: esActiva ? 1 : 0 } : item,
          ),
        );
      }
    }
  };

  const handleAbrirEditar = (e, ubi) => {
    e.stopPropagation();
    setUbicacionEditando(ubi);
    setModalFormOpen(true);
  };

  const handleAbrirEliminar = (e, ubi) => {
    e.stopPropagation();
    setUbicacionAEliminar(ubi);
  };

  const handleSavedUbicacion = (guardada) => {
    setUbicaciones((prev) => {
      const existe = prev.some(
        (item) =>
          (guardada.id && item.id === guardada.id) ||
          item === ubicacionEditando,
      );
      if (existe) {
        return prev.map((item) =>
          (guardada.id && item.id === guardada.id) || item === ubicacionEditando
            ? guardada
            : item,
        );
      }
      return [guardada, ...prev];
    });

    if (guardada.latitud != null && guardada.longitud != null) {
      setFoco({ lat: guardada.latitud, lng: guardada.longitud });
    }
  };

  const handleDeletedUbicacion = (idEliminado) => {
    setUbicaciones((prev) => prev.filter((item) => item.id !== idEliminado));
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
      <div className="xl:col-span-2 neuro-surface rounded-3xl p-4 border border-sky-200/70 space-y-3">
        <MapaSelector
          lat={foco.lat}
          lng={foco.lng}
          marcadores={marcadoresActivos}
          onSelectCoords={(lat, lng) => setFoco({ lat, lng })}
          onResetView={() => setFoco({ lat: "", lng: "" })}
          heightClass="h-[26rem]"
        />

        <div className="flex flex-wrap items-center gap-3 px-2 text-xs text-slate-600">
          {Object.entries(TIPO_ESTILOS).map(([key, cfg]) => (
            <span
              key={key}
              className="inline-flex items-center gap-1.5 font-medium"
            >
              <span className={`w-3 h-3 rounded-full ${cfg.dot}`} />
              {cfg.label}
            </span>
          ))}
        </div>
      </div>

      <div className="neuro-surface rounded-3xl p-5 border border-sky-200/70 flex flex-col">
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <h3 className="text-sm font-bold text-slate-800">
            Ubicaciones ({ubicacionesOrdenadas.length})
          </h3>

          <button
            type="button"
            onClick={() => {
              setUbicacionEditando(null);
              setModalFormOpen(true);
            }}
            className="neuro-btn-add inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            Agregar
          </button>
        </div>

        {cargando ? (
          <p className="text-xs text-slate-500">Cargando...</p>
        ) : errorCarga ? (
          <p className="text-xs font-medium text-rose-600">{errorCarga}</p>
        ) : ubicacionesOrdenadas.length === 0 ? (
          <p className="text-xs text-slate-500">Sin ubicaciones cargadas.</p>
        ) : (
          <ul className="space-y-2.5 max-h-[25rem] overflow-y-auto pr-1">
            {ubicacionesOrdenadas.map((u, idx) => {
              const estilo = getTipoEstilo(u.tipo);
              const esActiva = !(u.activo === 0 || u.activo === false);

              return (
                <li
                  key={u.id ?? `tmp-${idx}`}
                  onClick={() => {
                    if (esActiva && u.latitud != null && u.longitud != null) {
                      setFoco({ lat: u.latitud, lng: u.longitud });
                    }
                  }}
                  className={`p-3 rounded-2xl border text-xs transition ${
                    esActiva
                      ? "bg-white/90 hover:bg-sky-50/80 border-sky-100 cursor-pointer"
                      : "bg-slate-100/70 border-slate-200/80 opacity-50 select-none"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-bold text-slate-800 flex items-center gap-1.5">
                          <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${estilo.dot}`}
                          />
                          {u.nombre}
                        </p>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${estilo.badge}`}
                        >
                          {estilo.label}
                        </span>
                        {!esActiva && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-200 text-slate-600">
                            Oculta
                          </span>
                        )}
                      </div>
                      <p className="text-slate-600 mt-1 truncate">
                        {u.direccion || "Sin dirección"}
                      </p>
                      <p className="text-slate-400 mt-0.5">
                        {u.localidad || "Sin localidad"}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => handleToggleVisible(e, u)}
                        title={esActiva ? "Ocultar" : "Mostrar"}
                        className="p-1.5 rounded-xl text-slate-400 hover:text-sky-600 hover:bg-sky-50 transition cursor-pointer"
                      >
                        {esActiva ? (
                          <Eye className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleAbrirEditar(e, u)}
                        title="Editar"
                        className="p-1.5 rounded-xl text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={(e) => handleAbrirEliminar(e, u)}
                        title="Eliminar"
                        className="p-1.5 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <NuevaUbicacionModal
        key={
          ubicacionEditando
            ? `edit-${ubicacionEditando.id || ubicacionEditando.nombre}`
            : `new-${modalFormOpen}`
        }
        open={modalFormOpen}
        ubicacionInicial={ubicacionEditando}
        onClose={() => {
          setModalFormOpen(false);
          setUbicacionEditando(null);
        }}
        onSaved={handleSavedUbicacion}
      />

      <ConfirmarEliminarModal
        open={Boolean(ubicacionAEliminar)}
        ubicacion={ubicacionAEliminar}
        onClose={() => setUbicacionAEliminar(null)}
        onDeleted={handleDeletedUbicacion}
      />
    </div>
  );
}
