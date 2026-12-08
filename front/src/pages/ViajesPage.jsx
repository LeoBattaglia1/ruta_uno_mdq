import { useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  Trash2,
  MapPin,
  Route,
  Truck,
  Save,
  X,
  Pencil,
  Droplets,
  FileText,
} from "lucide-react";
import { apiRequest } from "../api/client";
import NuevaUbicacionModal from "../components/NuevaUbicacionModal";

const ESTADOS_VIAJE = ["PROGRAMADO", "EN_PROCESO", "FINALIZADO"];
const TIPOS_PARADA = ["SALIDA", "CARGA", "DESCARGA", "REGRESO"];
const PRODUCTOS_SUGERIDOS = [
  "SUPER",
  "V-POWER NAFTA",
  "V-POWER DIESEL",
  "EVOLUX",
  "GASOIL",
  "DIESEL 500",
];

const BADGE_ESTADO = {
  PROGRAMADO: "bg-sky-100 text-sky-800 border-sky-200",
  EN_PROCESO: "bg-amber-100 text-amber-800 border-amber-200",
  FINALIZADO: "bg-emerald-100 text-emerald-800 border-emerald-200",
};

const EMPTY_FORM = {
  fecha_inicio_viaje: new Date().toISOString().slice(0, 10),
  fecha_fin_viaje: "",
  cliente_id: "",
  camion_id: "",
  chofer_id: "",
  numero_orden: "",
  cuenta: "",
  cot: "",
  kilometros_totales: "",
  estado: "PROGRAMADO",
  observaciones: "",
};

function crearCargaVacia() {
  return {
    producto: "",
    litros: "",
    compartimento: "",
  };
}

function crearTramoVacio(orden = 1, tipo = "SALIDA") {
  return {
    orden,
    ubicacion_id: "",
    cliente_id: "",
    tipo_parada: tipo,
    numero_remito: "",
    observaciones: "",
    cargas: tipo === "DESCARGA" ? [crearCargaVacia()] : [],
  };
}

function formatearFecha(f) {
  if (!f) return "-";
  const d = new Date(f);
  if (Number.isNaN(d.getTime())) return String(f).slice(0, 10);
  return d.toLocaleDateString("es-AR");
}

function agruparCargasPorProducto(listaCargas = []) {
  const mapa = new Map();
  for (const c of listaCargas) {
    const prod = String(c.producto || "")
      .trim()
      .toUpperCase();
    const cant = Number(c.litros || 0);
    if (!prod || cant <= 0) continue;
    mapa.set(prod, Number(((mapa.get(prod) || 0) + cant).toFixed(2)));
  }
  return Array.from(mapa.entries()).map(([producto, total]) => ({
    producto,
    total,
  }));
}

async function consultarOpcionesRuta(coordsLatLng) {
  // coordsLatLng: array de [lat, lng]
  if (!Array.isArray(coordsLatLng) || coordsLatLng.length < 2) {
    return { opciones: [], error: "" };
  }

  // OSRM espera lon,lat;lon,lat
  const cadenaCoords = coordsLatLng
    .map(([lat, lng]) => `${Number(lng)},${Number(lat)}`)
    .join(";");

  const url = `https://router.project-osrm.org/route/v1/driving/${cadenaCoords}?overview=full&geometries=geojson&alternatives=true&steps=false`;

  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error("No se pudo calcular la ruta en el servicio de ruteo");
  }

  const data = await resp.json();
  if (
    data.code !== "Ok" ||
    !Array.isArray(data.routes) ||
    data.routes.length === 0
  ) {
    return { opciones: [], error: "No se encontró ruta entre los puntos" };
  }

  const opciones = data.routes.map((rt, idx) => {
    const legsKm = Array.isArray(rt.legs)
      ? rt.legs.map((lg) => Number(((lg.distance || 0) / 1000).toFixed(2)))
      : [];
    const totalKm = Number(((rt.distance || 0) / 1000).toFixed(2));
    const duracionMin = Math.round((rt.duration || 0) / 60);
    const geoLatLng = Array.isArray(rt.geometry?.coordinates)
      ? rt.geometry.coordinates.map(([lng, lat]) => [lat, lng])
      : [];

    return {
      indice: idx,
      etiqueta:
        idx === 0
          ? `Ruta principal (${totalKm} km)`
          : `Ruta alternativa ${idx} (${totalKm} km)`,
      totalKm,
      legsKm,
      duracionMin,
      geoLatLng,
    };
  });

  return { opciones, error: "" };
}

function MapaRuta({ puntos, rutaGeoLatLng }) {
  const containerRef = useRef(null);
  const mapInstanceRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    const validos = puntos.filter(
      (p) =>
        p.latitud != null &&
        p.longitud != null &&
        !Number.isNaN(Number(p.latitud)) &&
        !Number.isNaN(Number(p.longitud)),
    );

    if (!containerRef.current || validos.length === 0) {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
      return;
    }

    import("leaflet")
      .then((L) => {
        if (!mounted || !containerRef.current) return;

        if (mapInstanceRef.current) {
          mapInstanceRef.current.remove();
          mapInstanceRef.current = null;
        }

        const map = L.map(containerRef.current, { zoomControl: true });
        mapInstanceRef.current = map;

        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap",
          maxZoom: 18,
        }).addTo(map);

        const paradasCoords = validos.map((p) => [
          Number(p.latitud),
          Number(p.longitud),
        ]);

        paradasCoords.forEach((coord, i) => {
          const p = validos[i];
          L.circleMarker(coord, {
            radius: 8,
            color: "#0369a1",
            weight: 2,
            fillColor: i === 0 ? "#10b981" : "#0ea5e9",
            fillOpacity: 0.9,
          })
            .addTo(map)
            .bindPopup(
              `<strong>${i + 1}. ${p.nombre || "Parada"}</strong><br/>${
                p.tipo_parada || ""
              }${p.localidad ? ` · ${p.localidad}` : ""}`,
            );
        });

        const lineaRuta =
          Array.isArray(rutaGeoLatLng) && rutaGeoLatLng.length >= 2
            ? rutaGeoLatLng
            : paradasCoords;

        if (lineaRuta.length >= 2) {
          const poly = L.polyline(lineaRuta, {
            color: "#0284c7",
            weight: 4,
            opacity: 0.85,
          }).addTo(map);
          map.fitBounds(poly.getBounds().pad(0.15));
        } else {
          map.setView(paradasCoords[0], 11);
        }
      })
      .catch(() => {});

    return () => {
      mounted = false;
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [puntos, rutaGeoLatLng]);

  const puntosConCoords = puntos.filter(
    (p) =>
      p.latitud != null &&
      p.longitud != null &&
      !Number.isNaN(Number(p.latitud)) &&
      !Number.isNaN(Number(p.longitud)),
  );

  return (
    <div className="space-y-2">
      <div
        ref={containerRef}
        className="w-full h-64 rounded-2xl border border-slate-200 bg-slate-100 overflow-hidden"
      />
      {puntosConCoords.length === 0 && (
        <p className="text-xs text-slate-500">
          Seleccioná ubicaciones con coordenadas para visualizar la ruta en el
          mapa.
        </p>
      )}
    </div>
  );
}

export default function ViajesPage() {
  const [viajes, setViajes] = useState([]);
  const [ubicaciones, setUbicaciones] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [camiones, setCamiones] = useState([]);
  const [choferes, setChoferes] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("TODOS");

  // Modal Crear / Editar Viaje por tramos
  const [modalOpen, setModalOpen] = useState(false);
  const [editandoId, setEditandoId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [tramos, setTramos] = useState([
    crearTramoVacio(1, "SALIDA"),
    crearTramoVacio(2, "DESCARGA"),
  ]);

  // Opciones de ruta por carretera
  const [opcionesRuta, setOpcionesRuta] = useState([]);
  const [rutaSeleccionadaIdx, setRutaSeleccionadaIdx] = useState(0);
  const [calculandoRuta, setCalculandoRuta] = useState(false);
  const [errorRuta, setErrorRuta] = useState("");

  const [guardando, setGuardando] = useState(false);
  const [errorForm, setErrorForm] = useState("");

  // Modal Nueva Ubicación al vuelo para un tramo específico
  const [modalUbicacionOpen, setModalUbicacionOpen] = useState(false);
  const [tramoDestinoUbicacion, setTramoDestinoUbicacion] = useState(null);

  const cargarTodo = async () => {
    setLoading(true);
    setError("");
    try {
      const [vjs, ubs, clis, cms, chs] = await Promise.all([
        apiRequest("/viajes"),
        apiRequest("/catalogos/ubicaciones"),
        apiRequest("/catalogos/clientes"),
        apiRequest("/flota/camiones").catch(() => []),
        apiRequest("/flota/choferes").catch(() => []),
      ]);
      setViajes(Array.isArray(vjs) ? vjs : []);
      setUbicaciones(Array.isArray(ubs) ? ubs : []);
      setClientes(Array.isArray(clis) ? clis : []);
      setCamiones(Array.isArray(cms) ? cms : []);
      setChoferes(Array.isArray(chs) ? chs : []);
    } catch (err) {
      setError(err.message || "No se pudieron cargar los viajes");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargarTodo();
  }, []);

  const mapaUbicaciones = useMemo(
    () => new Map(ubicaciones.map((u) => [Number(u.id), u])),
    [ubicaciones],
  );

  const tramosConUbicacion = useMemo(
    () =>
      tramos.map((t, idx) => ({
        ...t,
        orden: idx + 1,
        ubicacion: mapaUbicaciones.get(Number(t.ubicacion_id)) || null,
      })),
    [tramos, mapaUbicaciones],
  );

  const coordsSecuencia = useMemo(() => {
    const lista = [];
    for (const t of tramosConUbicacion) {
      if (
        t.ubicacion &&
        t.ubicacion.latitud != null &&
        t.ubicacion.longitud != null &&
        !Number.isNaN(Number(t.ubicacion.latitud)) &&
        !Number.isNaN(Number(t.ubicacion.longitud))
      ) {
        lista.push([Number(t.ubicacion.latitud), Number(t.ubicacion.longitud)]);
      }
    }
    return lista;
  }, [tramosConUbicacion]);

  const claveCoords = useMemo(
    () => coordsSecuencia.map(([lat, lng]) => `${lat},${lng}`).join("|"),
    [coordsSecuencia],
  );

  useEffect(() => {
    if (!modalOpen) return;
    if (coordsSecuencia.length < 2) {
      setOpcionesRuta([]);
      setRutaSeleccionadaIdx(0);
      setErrorRuta("");
      return;
    }

    let cancelado = false;
    setCalculandoRuta(true);
    setErrorRuta("");

    consultarOpcionesRuta(coordsSecuencia)
      .then(({ opciones, error: errMsg }) => {
        if (cancelado) return;
        setOpcionesRuta(opciones);
        setRutaSeleccionadaIdx(0);
        setErrorRuta(errMsg);
      })
      .catch((err) => {
        if (cancelado) return;
        setOpcionesRuta([]);
        setErrorRuta(err.message || "Error al consultar rutas");
      })
      .finally(() => {
        if (!cancelado) setCalculandoRuta(false);
      });

    return () => {
      cancelado = true;
    };
  }, [modalOpen, claveCoords]);

  const rutaActiva =
    opcionesRuta[rutaSeleccionadaIdx] || opcionesRuta[0] || null;

  const tramosConKm = useMemo(() => {
    let acumulador = 0;
    return tramosConUbicacion.map((t, idx) => {
      const kmTramo = idx > 0 ? Number(rutaActiva?.legsKm?.[idx - 1] ?? 0) : 0;
      acumulador = Number((acumulador + kmTramo).toFixed(2));
      return {
        ...t,
        kmTramo,
        kmAcumulado: acumulador,
      };
    });
  }, [tramosConUbicacion, rutaActiva]);

  const kmRutaTotal = rutaActiva ? rutaActiva.totalKm : 0;

  const resumenCargaTotal = useMemo(() => {
    const todas = tramos.flatMap((t) => t.cargas || []);
    return agruparCargasPorProducto(todas);
  }, [tramos]);

  const puntosMapaForm = useMemo(
    () =>
      tramosConUbicacion
        .filter((t) => t.ubicacion)
        .map((t) => ({
          nombre: t.ubicacion.nombre,
          localidad: t.ubicacion.localidad,
          latitud: t.ubicacion.latitud,
          longitud: t.ubicacion.longitud,
          tipo_parada: t.tipo_parada,
        })),
    [tramosConUbicacion],
  );

  const viajesFiltrados = useMemo(() => {
    if (filtroEstado === "TODOS") return viajes;
    return viajes.filter((v) => v.estado === filtroEstado);
  }, [viajes, filtroEstado]);

  const abrirNuevoViaje = () => {
    setEditandoId(null);
    setForm(EMPTY_FORM);
    setTramos([crearTramoVacio(1, "SALIDA"), crearTramoVacio(2, "DESCARGA")]);
    setOpcionesRuta([]);
    setRutaSeleccionadaIdx(0);
    setErrorForm("");
    setModalOpen(true);
  };

  const abrirEditarViaje = (viaje) => {
    setEditandoId(viaje.id);
    setForm({
      fecha_inicio_viaje: viaje.fecha_inicio_viaje
        ? String(viaje.fecha_inicio_viaje).slice(0, 10)
        : "",
      fecha_fin_viaje: viaje.fecha_fin_viaje
        ? String(viaje.fecha_fin_viaje).slice(0, 10)
        : "",
      cliente_id: viaje.cliente_id ? String(viaje.cliente_id) : "",
      camion_id: viaje.camion_id ? String(viaje.camion_id) : "",
      chofer_id: viaje.chofer_id ? String(viaje.chofer_id) : "",
      numero_orden: viaje.numero_orden || "",
      cuenta: viaje.cuenta || "",
      cot: viaje.cot || "",
      kilometros_totales:
        viaje.kilometros_totales != null
          ? String(viaje.kilometros_totales)
          : "",
      estado: viaje.estado || "PROGRAMADO",
      observaciones: viaje.observaciones || "",
    });

    const rec = Array.isArray(viaje.recorrido) ? viaje.recorrido : [];
    const cargasViaje = Array.isArray(viaje.cargas) ? viaje.cargas : [];

    if (rec.length > 0) {
      const tramosArmados = rec.map((r, idx) => {
        const cargasDeEsteTramo = cargasViaje
          .filter((cg) => Number(cg.viaje_recorrido_id) === Number(r.id))
          .map((cg) => ({
            producto: cg.producto || "",
            litros: cg.litros != null ? String(cg.litros) : "",
            compartimento:
              cg.compartimento != null ? String(cg.compartimento) : "",
          }));

        return {
          orden: r.orden || idx + 1,
          ubicacion_id: r.ubicacion_id ? String(r.ubicacion_id) : "",
          cliente_id: r.cliente_id ? String(r.cliente_id) : "",
          tipo_parada: r.tipo_parada || "DESCARGA",
          numero_remito: r.numero_remito || "",
          observaciones: r.observaciones || "",
          cargas: cargasDeEsteTramo,
        };
      });

      const sinTramo = cargasViaje.filter((cg) => !cg.viaje_recorrido_id);
      if (sinTramo.length > 0) {
        const idxDestino = Math.max(
          0,
          tramosArmados.findIndex((t) => t.tipo_parada === "DESCARGA"),
        );
        tramosArmados[idxDestino].cargas.push(
          ...sinTramo.map((cg) => ({
            producto: cg.producto || "",
            litros: cg.litros != null ? String(cg.litros) : "",
            compartimento:
              cg.compartimento != null ? String(cg.compartimento) : "",
          })),
        );
      }

      setTramos(tramosArmados);
    } else {
      setTramos([crearTramoVacio(1, "SALIDA"), crearTramoVacio(2, "DESCARGA")]);
    }

    setErrorForm("");
    setModalOpen(true);
  };

  const handleChoferChange = (nuevoChoferId) => {
    const chofer = choferes.find((c) => Number(c.id) === Number(nuevoChoferId));
    setForm((prev) => ({
      ...prev,
      chofer_id: nuevoChoferId,
      camion_id:
        !prev.camion_id && chofer?.camion_habitual_id
          ? String(chofer.camion_habitual_id)
          : prev.camion_id,
    }));
  };

  const handleAgregarTramo = () => {
    setTramos((prev) => [
      ...prev,
      crearTramoVacio(prev.length + 1, "DESCARGA"),
    ]);
  };

  const handleQuitarTramo = (index) => {
    if (tramos.length <= 2) return;
    setTramos((prev) =>
      prev
        .filter((_, i) => i !== index)
        .map((t, idx) => ({ ...t, orden: idx + 1 })),
    );
  };

  const handleActualizarTramo = (index, campo, valor) => {
    setTramos((prev) =>
      prev.map((t, i) => (i === index ? { ...t, [campo]: valor } : t)),
    );
  };

  const handleAgregarCargaTramo = (tramoIndex) => {
    setTramos((prev) =>
      prev.map((t, i) =>
        i === tramoIndex
          ? { ...t, cargas: [...(t.cargas || []), crearCargaVacia()] }
          : t,
      ),
    );
  };

  const handleActualizarCargaTramo = (tramoIndex, cargaIndex, campo, valor) => {
    setTramos((prev) =>
      prev.map((t, i) => {
        if (i !== tramoIndex) return t;
        const nuevasCargas = (t.cargas || []).map((cg, ci) =>
          ci === cargaIndex ? { ...cg, [campo]: valor } : cg,
        );
        return { ...t, cargas: nuevasCargas };
      }),
    );
  };

  const handleQuitarCargaTramo = (tramoIndex, cargaIndex) => {
    setTramos((prev) =>
      prev.map((t, i) => {
        if (i !== tramoIndex) return t;
        return {
          ...t,
          cargas: (t.cargas || []).filter((_, ci) => ci !== cargaIndex),
        };
      }),
    );
  };

  const handleUbicacionCreadaAlVuelo = async (nuevaUb) => {
    const ubsActualizadas = await apiRequest("/catalogos/ubicaciones");
    setUbicaciones(Array.isArray(ubsActualizadas) ? ubsActualizadas : []);
    if (nuevaUb?.id && tramoDestinoUbicacion != null) {
      handleActualizarTramo(
        tramoDestinoUbicacion,
        "ubicacion_id",
        String(nuevaUb.id),
      );
    }
    setTramoDestinoUbicacion(null);
  };

  const handleGuardarViaje = async (e) => {
    e.preventDefault();
    setErrorForm("");

    const validos = tramosConKm.filter((t) => t.ubicacion_id);
    if (validos.length < 2) {
      setErrorForm("Seleccioná al menos 2 ubicaciones para armar el recorrido");
      return;
    }

    setGuardando(true);
    try {
      const recorridoPayload = validos.map((t, idx) => ({
        orden: idx + 1,
        ubicacion_id: Number(t.ubicacion_id),
        cliente_id: t.cliente_id
          ? Number(t.cliente_id)
          : form.cliente_id
            ? Number(form.cliente_id)
            : null,
        tipo_parada: t.tipo_parada,
        numero_remito: t.numero_remito || null,
        observaciones: t.observaciones || null,
        km_tramo: idx > 0 ? t.kmTramo : 0,
      }));

      const cargasPayload = validos.flatMap((t, idx) =>
        (t.cargas || [])
          .filter((cg) => cg.producto.trim() && Number(cg.litros) > 0)
          .map((cg) => ({
            tramo_index: idx,
            producto: cg.producto.trim().toUpperCase(),
            litros: Number(cg.litros),
            compartimento:
              cg.compartimento !== "" ? Number(cg.compartimento) : null,
          })),
      );

      const payload = {
        ...form,
        cliente_id: form.cliente_id ? Number(form.cliente_id) : null,
        camion_id: Number(form.camion_id),
        chofer_id: Number(form.chofer_id),
        kilometros_totales:
          form.kilometros_totales !== ""
            ? Number(form.kilometros_totales)
            : kmRutaTotal,
        recorrido: recorridoPayload,
        cargas: cargasPayload,
      };

      if (editandoId) {
        await apiRequest(`/viajes/${editandoId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest("/viajes", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      setModalOpen(false);
      await cargarTodo();
    } catch (err) {
      setErrorForm(err.message || "No se pudo guardar el viaje");
    } finally {
      setGuardando(false);
    }
  };

  const handleCambiarEstado = async (viajeId, nuevoEstado) => {
    try {
      await apiRequest(`/viajes/${viajeId}/estado`, {
        method: "PATCH",
        body: JSON.stringify({ estado: nuevoEstado }),
      });
      setViajes((prev) =>
        prev.map((v) =>
          Number(v.id) === Number(viajeId) ? { ...v, estado: nuevoEstado } : v,
        ),
      );
    } catch (err) {
      setError(err.message || "No se pudo cambiar el estado");
    }
  };

  return (
    <div className="space-y-6">
      <datalist id="productos-combustible-list">
        {PRODUCTOS_SUGERIDOS.map((p) => (
          <option key={p} value={p} />
        ))}
      </datalist>

      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-800">
          Viajes
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          {["TODOS", ...ESTADOS_VIAJE].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFiltroEstado(st)}
              className={`px-3 py-1.5 rounded-2xl text-xs font-semibold transition cursor-pointer ${
                filtroEstado === st
                  ? "neuro-btn-active text-white"
                  : "neuro-btn text-slate-700"
              }`}
            >
              {st.replace("_", " ")}
            </button>
          ))}

          <button
            type="button"
            onClick={abrirNuevoViaje}
            className="neuro-btn-add inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-semibold text-white cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Nuevo viaje
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* Listado de viajes */}
      {loading ? (
        <p className="text-sm text-slate-500">Cargando viajes...</p>
      ) : viajesFiltrados.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-3">
          <p className="text-sm text-slate-500">
            No hay viajes para el filtro seleccionado.
          </p>
          <button
            type="button"
            onClick={abrirNuevoViaje}
            className="neuro-btn-add inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold text-white cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Nuevo viaje
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {viajesFiltrados.map((v) => {
            const resumenProductos = agruparCargasPorProducto(v.cargas);

            return (
              <div
                key={v.id}
                className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-extrabold text-slate-800">
                        {v.numero_orden
                          ? `Orden Nº ${v.numero_orden}`
                          : `Viaje #${v.id}`}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                          BADGE_ESTADO[v.estado] ||
                          "bg-slate-100 text-slate-700 border-slate-200"
                        }`}
                      >
                        {String(v.estado || "").replace("_", " ")}
                      </span>
                      <span className="text-xs font-semibold text-sky-700 bg-sky-50 px-2.5 py-0.5 rounded-full">
                        {Number(v.kilometros_totales || 0)} km
                      </span>
                    </div>

                    <p className="text-xs text-slate-600">
                      <strong>Fecha:</strong>{" "}
                      {formatearFecha(v.fecha_inicio_viaje)}
                      {v.fecha_fin_viaje
                        ? ` → ${formatearFecha(v.fecha_fin_viaje)}`
                        : ""}
                      {v.cliente_nombre ? ` · Emisor: ${v.cliente_nombre}` : ""}
                    </p>

                    <p className="text-xs text-slate-500 flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <Truck className="w-3.5 h-3.5 text-sky-600" />
                        {v.camion_patente || `Camión #${v.camion_id}`}
                      </span>
                      <span>
                        Chofer:{" "}
                        {v.chofer_nombre
                          ? `${v.chofer_nombre} ${v.chofer_apellido || ""}`
                          : `#${v.chofer_id}`}
                      </span>
                      {v.cuenta && <span>Cuenta: {v.cuenta}</span>}
                      {v.cot && <span>COT: {v.cot}</span>}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={v.estado}
                      onChange={(e) =>
                        handleCambiarEstado(v.id, e.target.value)
                      }
                      className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      {ESTADOS_VIAJE.map((st) => (
                        <option key={st} value={st}>
                          {st.replace("_", " ")}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => abrirEditarViaje(v)}
                      className="neuro-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Editar
                    </button>
                  </div>
                </div>

                {resumenProductos.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-500 inline-flex items-center gap-1">
                      <Droplets className="w-3.5 h-3.5 text-sky-600" />
                      Carga total:
                    </span>
                    {resumenProductos.map((item) => (
                      <span
                        key={item.producto}
                        className="px-2.5 py-1 rounded-xl bg-sky-50/80 border border-sky-200/80 text-xs font-semibold text-sky-900"
                      >
                        {item.total} · {item.producto}
                      </span>
                    ))}
                  </div>
                )}

                {Array.isArray(v.recorrido) && v.recorrido.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
                    {v.recorrido.map((r, idx) => (
                      <div
                        key={r.id || idx}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs"
                      >
                        <span className="font-bold text-sky-700">
                          {idx + 1}.
                        </span>
                        <span className="font-semibold text-slate-800">
                          {r.ubicacion_nombre || `Ubicación #${r.ubicacion_id}`}
                        </span>
                        {r.numero_remito && (
                          <span className="text-[11px] font-mono text-slate-600">
                            [Rem. {r.numero_remito}]
                          </span>
                        )}
                        <span className="text-[11px] text-slate-500">
                          ({r.tipo_parada})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Armar / Editar Viaje por Tramos y Cargas */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-6xl rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto max-h-[93vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70 shrink-0">
              <div className="flex items-center gap-2">
                <Route className="w-5 h-5 text-sky-700" />
                <h2 className="text-base sm:text-lg font-bold text-slate-800">
                  {editandoId
                    ? `Editar viaje #${editandoId}`
                    : "Nuevo viaje por tramos"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleGuardarViaje}
              className="p-6 overflow-y-auto space-y-6"
            >
              {errorForm && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {errorForm}
                </div>
              )}

              {/* Cabecera */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Fecha de carga *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.fecha_inicio_viaje}
                    onChange={(e) =>
                      setForm({ ...form, fecha_inicio_viaje: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Cuenta
                  </label>
                  <input
                    type="text"
                    value={form.cuenta}
                    onChange={(e) =>
                      setForm({ ...form, cuenta: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Emisor / Cliente
                  </label>
                  <select
                    value={form.cliente_id}
                    onChange={(e) =>
                      setForm({ ...form, cliente_id: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="">Seleccionar...</option>
                    {clientes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Orden Nº
                  </label>
                  <input
                    type="text"
                    value={form.numero_orden}
                    onChange={(e) =>
                      setForm({ ...form, numero_orden: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Camión *
                  </label>
                  <select
                    required
                    value={form.camion_id}
                    onChange={(e) =>
                      setForm({ ...form, camion_id: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="">Seleccionar...</option>
                    {camiones.map((cm) => (
                      <option key={cm.id} value={cm.id}>
                        {cm.patente}{" "}
                        {cm.marca_modelo ? `· ${cm.marca_modelo}` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Chofer *
                  </label>
                  <select
                    required
                    value={form.chofer_id}
                    onChange={(e) => handleChoferChange(e.target.value)}
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="">Seleccionar...</option>
                    {choferes.map((ch) => (
                      <option key={ch.id} value={ch.id}>
                        {ch.nombre} {ch.apellido || ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    COT
                  </label>
                  <input
                    type="text"
                    value={form.cot}
                    onChange={(e) => setForm({ ...form, cot: e.target.value })}
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Estado
                  </label>
                  <select
                    value={form.estado}
                    onChange={(e) =>
                      setForm({ ...form, estado: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-sm bg-white"
                  >
                    {ESTADOS_VIAJE.map((st) => (
                      <option key={st} value={st}>
                        {st.replace("_", " ")}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Resumen de carga total del viaje + Km por ruta */}
              <div className="p-3.5 rounded-2xl bg-sky-50/70 border border-sky-200/80 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-sky-900 inline-flex items-center gap-1.5">
                    <Droplets className="w-4 h-4 text-sky-700" />
                    CARGA TOTAL DEL VIAJE:
                  </span>
                  {resumenCargaTotal.length === 0 ? (
                    <span className="text-xs text-slate-500">
                      Sin productos cargados en los tramos
                    </span>
                  ) : (
                    resumenCargaTotal.map((item) => (
                      <span
                        key={item.producto}
                        className="px-2.5 py-1 rounded-xl bg-white border border-sky-200 text-xs font-bold text-slate-800"
                      >
                        {item.total} · {item.producto}
                      </span>
                    ))
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <label className="text-xs font-semibold text-slate-600">
                    Km totales:
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={
                      form.kilometros_totales !== ""
                        ? form.kilometros_totales
                        : kmRutaTotal || ""
                    }
                    onChange={(e) =>
                      setForm({ ...form, kilometros_totales: e.target.value })
                    }
                    className="w-28 px-2.5 py-1 rounded-xl bg-white border border-slate-200 text-xs font-semibold"
                  />
                </div>
              </div>

              {/* Tramos + Mapa y opciones de ruta */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-7 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-800">
                      Tramos ({tramosConKm.length})
                    </h3>
                    <button
                      type="button"
                      onClick={handleAgregarTramo}
                      className="neuro-btn-add inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl text-xs font-semibold text-white cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Agregar tramo
                    </button>
                  </div>

                  <div className="space-y-3.5">
                    {tramosConKm.map((t, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-sky-800">
                            Parada #{idx + 1}
                            {idx > 0
                              ? ` · ${t.kmTramo} km por ruta`
                              : " · Inicio"}
                          </span>

                          <div className="flex items-center gap-2">
                            <select
                              value={t.tipo_parada}
                              onChange={(e) =>
                                handleActualizarTramo(
                                  idx,
                                  "tipo_parada",
                                  e.target.value,
                                )
                              }
                              className="px-2.5 py-1 rounded-xl bg-white border border-slate-200 text-xs font-semibold"
                            >
                              {TIPOS_PARADA.map((tp) => (
                                <option key={tp} value={tp}>
                                  {tp}
                                </option>
                              ))}
                            </select>

                            {tramos.length > 2 && (
                              <button
                                type="button"
                                onClick={() => handleQuitarTramo(idx)}
                                className="p-1 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-2">
                          <select
                            required
                            value={t.ubicacion_id}
                            onChange={(e) =>
                              handleActualizarTramo(
                                idx,
                                "ubicacion_id",
                                e.target.value,
                              )
                            }
                            className="flex-1 px-3 py-2 rounded-2xl bg-white border border-slate-200 text-xs sm:text-sm"
                          >
                            <option value="">Seleccionar ubicación...</option>
                            {ubicaciones.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.nombre}
                                {u.direccion ? ` · ${u.direccion}` : ""}
                                {u.localidad ? ` (${u.localidad})` : ""}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() => {
                              setTramoDestinoUbicacion(idx);
                              setModalUbicacionOpen(true);
                            }}
                            className="neuro-btn inline-flex items-center justify-center gap-1 px-3 py-2 rounded-2xl text-xs font-semibold text-sky-800 shrink-0 cursor-pointer"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            Nueva ubicación
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <select
                            value={t.cliente_id}
                            onChange={(e) =>
                              handleActualizarTramo(
                                idx,
                                "cliente_id",
                                e.target.value,
                              )
                            }
                            className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs"
                          >
                            <option value="">Destinatario</option>
                            {clientes.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.nombre}
                              </option>
                            ))}
                          </select>

                          <input
                            type="text"
                            aria-label="Remito"
                            value={t.numero_remito}
                            onChange={(e) =>
                              handleActualizarTramo(
                                idx,
                                "numero_remito",
                                e.target.value,
                              )
                            }
                            className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs"
                          />

                          <input
                            type="text"
                            aria-label="Observaciones"
                            value={t.observaciones}
                            onChange={(e) =>
                              handleActualizarTramo(
                                idx,
                                "observaciones",
                                e.target.value,
                              )
                            }
                            className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs"
                          />
                        </div>

                        {/* Cargas del tramo */}
                        <div className="pt-2 border-t border-slate-200/80 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center gap-1">
                              <FileText className="w-3 h-3 text-sky-600" />
                              Carga ({t.cargas?.length || 0})
                            </span>
                            <button
                              type="button"
                              onClick={() => handleAgregarCargaTramo(idx)}
                              className="text-xs font-semibold text-sky-700 hover:text-sky-900 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Agregar producto
                            </button>
                          </div>

                          {(t.cargas || []).map((cg, cIdx) => (
                            <div
                              key={cIdx}
                              className="grid grid-cols-12 gap-2 items-center"
                            >
                              <input
                                type="text"
                                list="productos-combustible-list"
                                aria-label="Producto"
                                value={cg.producto}
                                onChange={(e) =>
                                  handleActualizarCargaTramo(
                                    idx,
                                    cIdx,
                                    "producto",
                                    e.target.value,
                                  )
                                }
                                className="col-span-5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs"
                              />
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                aria-label="Cantidad o litros"
                                value={cg.litros}
                                onChange={(e) =>
                                  handleActualizarCargaTramo(
                                    idx,
                                    cIdx,
                                    "litros",
                                    e.target.value,
                                  )
                                }
                                className="col-span-4 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs"
                              />
                              <input
                                type="number"
                                min="1"
                                aria-label="Compartimento"
                                value={cg.compartimento}
                                onChange={(e) =>
                                  handleActualizarCargaTramo(
                                    idx,
                                    cIdx,
                                    "compartimento",
                                    e.target.value,
                                  )
                                }
                                className="col-span-2 px-2 py-1.5 rounded-xl bg-white border border-slate-200 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  handleQuitarCargaTramo(idx, cIdx)
                                }
                                className="col-span-1 p-1 text-rose-600 hover:bg-rose-50 rounded-lg flex justify-center cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Columna derecha: Opciones de ruta + Mapa + Km por tramo */}
                <div className="lg:col-span-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-800">
                      Ruta y distancias
                    </h3>
                    <span className="text-xs font-bold text-sky-800 bg-sky-50 px-2.5 py-1 rounded-full">
                      {calculandoRuta
                        ? "Calculando..."
                        : `Ruta: ${kmRutaTotal} km`}
                    </span>
                  </div>

                  {opcionesRuta.length > 1 && (
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-600">
                        Opción de ruta a tomar
                      </label>
                      <select
                        value={rutaSeleccionadaIdx}
                        onChange={(e) =>
                          setRutaSeleccionadaIdx(Number(e.target.value))
                        }
                        className="w-full px-3 py-2 rounded-2xl bg-white border border-slate-200 text-xs font-semibold text-slate-800"
                      >
                        {opcionesRuta.map((op) => (
                          <option key={op.indice} value={op.indice}>
                            {op.etiqueta} · ~{op.duracionMin} min
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {errorRuta && (
                    <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                      {errorRuta}
                    </p>
                  )}

                  <MapaRuta
                    puntos={puntosMapaForm}
                    rutaGeoLatLng={rutaActiva?.geoLatLng}
                  />

                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                    {tramosConKm.slice(1).map((t, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between text-slate-700"
                      >
                        <span className="truncate">
                          Tramo {i + 1} → {i + 2}:{" "}
                          <strong>
                            {t.ubicacion?.nombre || "Sin ubicación"}
                          </strong>
                        </span>
                        <span className="font-mono font-semibold text-sky-800 shrink-0 ml-2">
                          {t.kmTramo} km
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-2xl text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardando}
                  className="neuro-btn-add inline-flex items-center gap-2 px-5 py-2 rounded-2xl text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {guardando ? "Guardando..." : "Guardar viaje"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal para crear ubicación no registrada previamente */}
      <NuevaUbicacionModal
        key={
          tramoDestinoUbicacion != null
            ? `ub-tramo-${tramoDestinoUbicacion}`
            : "ub-nueva"
        }
        open={modalUbicacionOpen}
        onClose={() => {
          setModalUbicacionOpen(false);
          setTramoDestinoUbicacion(null);
        }}
        defaultTipo="ESTACION"
        tituloPersonalizado="Nueva ubicación"
        onSaved={handleUbicacionCreadaAlVuelo}
      />
    </div>
  );
}
