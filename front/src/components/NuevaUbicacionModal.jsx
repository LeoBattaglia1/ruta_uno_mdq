import { useState } from "react";
import { X, MapPin, Save, Search } from "lucide-react";
import { apiRequest } from "../api/client";
import MapaSelector from "./MapaSelector";

const EMPTY_FORM = {
  nombre: "",
  tipo: "PLANTA_CARGA",
  busqueda: "",
  direccion: "",
  localidad: "",
  latitud: null,
  longitud: null,
};

function extraerLocalidad(address = {}) {
  return (
    address.city ||
    address.town ||
    address.village ||
    address.municipality ||
    address.county ||
    address.state ||
    ""
  );
}

function extraerDireccionCorta(item) {
  const addr = item.address || {};
  const calle = addr.road || addr.pedestrian || addr.suburb || "";
  const numero = addr.house_number ? ` ${addr.house_number}` : "";
  const base = `${calle}${numero}`.trim();
  return base || item.display_name?.split(",")?.[0]?.trim() || "";
}

export default function NuevaUbicacionModal({
  open,
  onClose,
  onSaved,
  ubicacionInicial = null,
}) {
  const esEdicion = Boolean(ubicacionInicial?.id);

  const [form, setForm] = useState(() =>
    ubicacionInicial
      ? {
          nombre: ubicacionInicial.nombre || "",
          tipo: ubicacionInicial.tipo || "PLANTA_CARGA",
          busqueda: ubicacionInicial.direccion || "",
          direccion: ubicacionInicial.direccion || "",
          localidad: ubicacionInicial.localidad || "",
          latitud: ubicacionInicial.latitud ?? null,
          longitud: ubicacionInicial.longitud ?? null,
        }
      : EMPTY_FORM,
  );

  const [sugerencias, setSugerencias] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const [mostrarLista, setMostrarLista] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  if (!open) return null;

  const buscarOpciones = async (texto) => {
    if (texto.trim().length < 3) {
      setSugerencias([]);
      return;
    }
    setBuscando(true);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&countrycodes=ar&q=${encodeURIComponent(
        texto.trim(),
      )}`;
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      const data = await res.json();
      setSugerencias(Array.isArray(data) ? data : []);
    } catch {
      setSugerencias([]);
    } finally {
      setBuscando(false);
    }
  };

  const handleSeleccionarSugerencia = (item) => {
    const direccion = extraerDireccionCorta(item);
    const localidad = extraerLocalidad(item.address);
    const lat = Number(Number(item.lat).toFixed(6));
    const lng = Number(Number(item.lon).toFixed(6));

    setForm((prev) => ({
      ...prev,
      busqueda: item.display_name,
      direccion,
      localidad,
      latitud: lat,
      longitud: lng,
    }));
    setSugerencias([]);
    setMostrarLista(false);
    setError("");
  };

  const handleSelectCoordsFromMap = async (newLat, newLng) => {
    setForm((prev) => ({ ...prev, latitud: newLat, longitud: newLng }));
    setMostrarLista(false);
    setError("");

    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&lat=${newLat}&lon=${newLng}`;
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      const data = await res.json();
      if (data && !data.error) {
        const direccion = extraerDireccionCorta(data);
        const localidad = extraerLocalidad(data.address);
        setForm((prev) => ({
          ...prev,
          busqueda: data.display_name || prev.busqueda,
          direccion: direccion || prev.direccion,
          localidad: localidad || prev.localidad,
        }));
      }
    } catch {
      // Mantiene lat/lng aunque falle la inversa
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setGuardando(true);

    const direccionFinal =
      form.direccion.trim() || form.busqueda.split(",")?.[0]?.trim() || null;

    const payload = {
      nombre: form.nombre.trim(),
      direccion: direccionFinal,
      localidad: form.localidad.trim() || null,
      latitud: form.latitud,
      longitud: form.longitud,
    };

    try {
      const data = esEdicion
        ? await apiRequest(`/catalogos/ubicaciones/${ubicacionInicial.id}`, {
            method: "PUT",
            body: JSON.stringify(payload),
          })
        : await apiRequest("/catalogos/ubicaciones", {
            method: "POST",
            body: JSON.stringify(payload),
          });

      onSaved?.({
        ...ubicacionInicial,
        ...data,
        nombre: payload.nombre,
        tipo: form.tipo,
        direccion: direccionFinal || "",
        localidad: payload.localidad || "",
        latitud: payload.latitud,
        longitud: payload.longitud,
        activo: ubicacionInicial?.activo ?? 1,
      });

      onClose();
    } catch (err) {
      setError(err.message || "No se pudo guardar la ubicación");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="neuro-surface w-full max-w-2xl rounded-3xl border border-sky-200/90 overflow-hidden my-auto">
        <div className="px-5 py-4 border-b border-sky-200/70 flex items-center justify-between bg-white/75">
          <div className="flex items-center gap-2.5">
            <div className="neuro-btn w-9 h-9 rounded-2xl flex items-center justify-center text-sky-600">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800">
                {esEdicion ? "Editar Ubicación" : "Nueva Ubicación"}
              </h2>
              <p className="text-xs text-slate-500">
                Modificá nombre, categoría, dirección o marcá el punto en el
                mapa
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Nombre del lugar *
              </label>
              <input
                type="text"
                required
                placeholder="Ej. Base Ruta Uno / Planta Carga"
                value={form.nombre}
                onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                className="w-full px-3.5 py-2 rounded-2xl bg-white border border-sky-200 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Tipo de ubicación
              </label>
              <select
                value={form.tipo}
                onChange={(e) => setForm({ ...form, tipo: e.target.value })}
                className="w-full px-3.5 py-2 rounded-2xl bg-white border border-sky-200 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
              >
                <option value="BASE">Base operativa</option>
                <option value="PLANTA_CARGA">Planta de carga</option>
                <option value="ESTACION">Estación de servicio</option>
                <option value="OTRO">Otro punto de ruta</option>
              </select>
            </div>

            <div className="sm:col-span-2 relative">
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Buscar dirección o ciudad
              </label>
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-sky-600 absolute left-3.5 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Escribí calle, altura o ciudad"
                  value={form.busqueda}
                  onFocus={() => {
                    setMostrarLista(true);
                    buscarOpciones(form.busqueda);
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    setForm({ ...form, busqueda: val, direccion: val });
                    setMostrarLista(true);
                    buscarOpciones(val);
                  }}
                  className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white border border-sky-200 text-base sm:text-sm shadow-2xs focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>

              {mostrarLista && (buscando || sugerencias.length > 0) && (
                <div className="absolute left-0 right-0 mt-1.5 rounded-2xl bg-white border border-sky-200 shadow-xl z-40 max-h-60 overflow-y-auto divide-y divide-sky-50">
                  {buscando && (
                    <div className="px-4 py-2.5 text-xs text-slate-500">
                      Buscando opciones en el mapa...
                    </div>
                  )}

                  {!buscando &&
                    sugerencias.map((item) => {
                      const titulo = extraerDireccionCorta(item);
                      const ciudad = extraerLocalidad(item.address);
                      return (
                        <button
                          key={item.place_id}
                          type="button"
                          onClick={() => handleSeleccionarSugerencia(item)}
                          className="w-full text-left px-4 py-2.5 hover:bg-sky-50 flex items-start gap-2.5 transition cursor-pointer"
                        >
                          <MapPin className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800 truncate">
                              {titulo}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {ciudad ? `${ciudad} · ` : ""}
                              {item.display_name}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                </div>
              )}
            </div>
          </div>

          {(form.localidad ||
            (form.latitud !== null && form.longitud !== null)) && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-sky-50/90 border border-sky-200/80 text-xs text-sky-900">
              <span>
                <strong>Ubicación:</strong> {form.localidad || "Punto en mapa"}
              </span>
              {form.latitud !== null && form.longitud !== null && (
                <span className="font-mono text-[11px] text-sky-700">
                  {form.latitud}, {form.longitud}
                </span>
              )}
            </div>
          )}

          <MapaSelector
            lat={form.latitud ?? ""}
            lng={form.longitud ?? ""}
            onSelectCoords={handleSelectCoordsFromMap}
            heightClass="h-64"
          />

          <div className="pt-1 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-2xl text-sm font-medium text-slate-600 hover:bg-white/70 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando}
              className="neuro-btn-active flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {guardando
                ? "Guardando..."
                : esEdicion
                  ? "Guardar cambios"
                  : "Guardar ubicación"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
