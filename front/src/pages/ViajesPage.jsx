import { useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  Trash2,
  Route,
  Truck,
  Save,
  X,
  Pencil,
  ArrowUpCircle,
  ArrowDownCircle,
  ArrowLeft,
  RotateCcw,
  CheckCircle2,
  PackageCheck,
} from "lucide-react";
import { apiRequest } from "../api/client";

const ESTADOS_VIAJE = ["PROGRAMADO", "EN_PROCESO", "FINALIZADO"];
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

const ETIQUETA_TIPO_PARADA = {
  SOLO_SALIDA: "SOLO SALIDA",
  SALIDA_CARGA: "SALIDA / CARGA",
  CARGA: "CARGA",
  DESCARGA: "DESCARGA",
  LLEGADA: "LLEGADA",
};

const ESTILO_NODO_TIMELINE = {
  SOLO_SALIDA: {
    circulo: "bg-amber-500 text-white ring-amber-100",
    tarjeta: "bg-amber-50/80 border-amber-200",
    badge: "bg-amber-100 text-amber-900",
  },
  SALIDA_CARGA: {
    circulo: "bg-amber-600 text-white ring-amber-100",
    tarjeta: "bg-amber-50/90 border-amber-300",
    badge: "bg-amber-200/80 text-amber-950",
  },
  CARGA: {
    circulo: "bg-sky-600 text-white ring-sky-100",
    tarjeta: "bg-sky-50/80 border-sky-200",
    badge: "bg-sky-100 text-sky-900",
  },
  DESCARGA: {
    circulo: "bg-emerald-600 text-white ring-emerald-100",
    tarjeta: "bg-emerald-50/80 border-emerald-200",
    badge: "bg-emerald-100 text-emerald-900",
  },
  LLEGADA: {
    circulo: "bg-violet-600 text-white ring-violet-100",
    tarjeta: "bg-violet-50/80 border-violet-200",
    badge: "bg-violet-100 text-violet-900",
  },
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

function crearItemMovimientoVacio(producto = "", litros = "") {
  return {
    producto,
    litros: litros !== "" ? String(litros) : "",
  };
}

function crearParadaIntermediaVacia() {
  return {
    ubicacion_id: "",
    numero_remito: "",
    observaciones: "",
    cargas: [],
    descargas: [],
  };
}

function formatearFecha(f) {
  if (!f) return "-";
  const d = new Date(f);
  if (Number.isNaN(d.getTime())) return String(f).slice(0, 10);
  return d.toLocaleDateString("es-AR");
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

async function consultarOpcionesTramo(origenCoord, destinoCoord) {
  if (!origenCoord || !destinoCoord) {
    return { opciones: [], error: "" };
  }

  const cadenaCoords = `${Number(origenCoord[1])},${Number(origenCoord[0])};${Number(destinoCoord[1])},${Number(destinoCoord[0])}`;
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
    const km = Number(((rt.distance || 0) / 1000).toFixed(2));
    const duracionMin = Math.round((rt.duration || 0) / 60);
    const geoLatLng = Array.isArray(rt.geometry?.coordinates)
      ? rt.geometry.coordinates.map(([lng, lat]) => [lat, lng])
      : [];

    return {
      indice: idx,
      etiqueta:
        idx === 0 ? `Principal (${km} km)` : `Alternativa ${idx} (${km} km)`,
      km,
      duracionMin,
      geoLatLng,
    };
  });

  return { opciones, error: "" };
}

function TimelineHorizontalRecorrido({ pasos = [], tramos = [] }) {
  if (!Array.isArray(pasos) || pasos.length === 0) return null;

  return (
    <div className="rounded-2xl bg-slate-50/90 border border-slate-200 p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
          Línea de tiempo del recorrido
        </span>
        <span className="text-[11px] font-semibold text-slate-500">
          {pasos.length} puntos
        </span>
      </div>

      <div className="overflow-x-auto pb-2">
        <div className="flex items-stretch min-w-max">
          {pasos.map((paso, idx) => {
            const esUltimo = idx === pasos.length - 1;
            const tramoSiguiente = !esUltimo ? tramos[idx] : null;
            const tipoParada = String(paso.tipoParada || "").toUpperCase();
            const estilo = ESTILO_NODO_TIMELINE[tipoParada] || {
              circulo: "bg-slate-600 text-white ring-slate-100",
              tarjeta: "bg-white border-slate-200",
              badge: "bg-slate-100 text-slate-700",
            };

            const cargasValidas = (paso.cargas || []).filter(
              (c) =>
                String(c.producto || "").trim() && Number(c.litros || 0) > 0,
            );
            const descargasValidas = (paso.descargas || []).filter(
              (d) =>
                String(d.producto || "").trim() && Number(d.litros || 0) > 0,
            );

            return (
              <div key={paso.numero || idx} className="flex items-center">
                {/* Tarjeta / Nodo del punto */}
                <div
                  className={`w-48 shrink-0 rounded-2xl border p-3 flex flex-col justify-between gap-2 shadow-2xs ${estilo.tarjeta}`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold ring-2 ${estilo.circulo}`}
                    >
                      {paso.numero}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide truncate ${estilo.badge}`}
                    >
                      {ETIQUETA_TIPO_PARADA[tipoParada] || tipoParada}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <p
                      className="text-xs font-bold text-slate-800 truncate"
                      title={paso.nombre || "Sin seleccionar"}
                    >
                      {paso.nombre || "Sin seleccionar"}
                    </p>
                    {paso.localidad && (
                      <p className="text-[11px] text-slate-500 truncate">
                        {paso.localidad}
                      </p>
                    )}
                    {paso.numeroRemito && (
                      <p className="text-[10px] font-mono text-slate-600 mt-0.5 truncate">
                        Rem. {paso.numeroRemito}
                      </p>
                    )}
                  </div>

                  {(cargasValidas.length > 0 ||
                    descargasValidas.length > 0) && (
                    <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-200/70">
                      {cargasValidas.map((c, i) => (
                        <span
                          key={`c-${i}`}
                          className="px-1.5 py-0.5 rounded-lg bg-sky-100/90 text-sky-950 text-[10px] font-semibold"
                        >
                          +{Number(c.litros)}L {c.producto}
                        </span>
                      ))}
                      {descargasValidas.map((d, i) => (
                        <span
                          key={`d-${i}`}
                          className="px-1.5 py-0.5 rounded-lg bg-emerald-100/90 text-emerald-950 text-[10px] font-semibold"
                        >
                          -{Number(d.litros)}L {d.producto}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Conector horizontal entre nodos */}
                {!esUltimo && (
                  <div className="flex flex-col items-center justify-center w-20 shrink-0 px-1">
                    <span className="text-[10px] font-mono font-bold text-sky-800 mb-1">
                      {tramoSiguiente && tramoSiguiente.kmTramo > 0
                        ? `${tramoSiguiente.kmTramo} km`
                        : "—"}
                    </span>
                    <div className="relative w-full flex items-center">
                      <div className="h-0.5 w-full bg-slate-300" />
                      <div className="w-2 h-2 border-t-2 border-r-2 border-slate-400 rotate-45 -ml-1.5 shrink-0" />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function MapaTramos({ puntos, tramosConRuta, onSeleccionarRutaTramo }) {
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

        let boundsTarget = null;

        for (const tr of tramosConRuta) {
          const activa = tr.opcionActiva;
          const alternativas = (tr.opciones || []).filter(
            (op) => op.indice !== (activa?.indice ?? 0),
          );

          alternativas.forEach((alt) => {
            if (Array.isArray(alt.geoLatLng) && alt.geoLatLng.length >= 2) {
              const polyAlt = L.polyline(alt.geoLatLng, {
                color: "#64748b",
                weight: 3,
                opacity: 0.55,
                dashArray: "6 6",
              }).addTo(map);
              polyAlt.bindTooltip(
                `Tramo ${tr.numero} · ${alt.etiqueta} (~${alt.duracionMin} min)`,
                { sticky: true },
              );
              if (onSeleccionarRutaTramo) {
                polyAlt.on("click", () =>
                  onSeleccionarRutaTramo(tr.numero - 1, alt.indice),
                );
              }
            }
          });

          const lineaTramo =
            Array.isArray(activa?.geoLatLng) && activa.geoLatLng.length >= 2
              ? activa.geoLatLng
              : tr.coordOrigen && tr.coordDestino
                ? [tr.coordOrigen, tr.coordDestino]
                : [];

          if (lineaTramo.length >= 2) {
            const polyActiva = L.polyline(lineaTramo, {
              color: "#0284c7",
              weight: 5,
              opacity: 0.9,
            }).addTo(map);
            boundsTarget = boundsTarget
              ? boundsTarget.extend(polyActiva.getBounds())
              : polyActiva.getBounds();
          }
        }

        paradasCoords.forEach((coord, i) => {
          const p = validos[i];
          const numeroPunto = p.numero || i + 1;
          const colorFondo =
            p.rol === "SALIDA"
              ? "#d97706"
              : p.rol === "LLEGADA"
                ? "#7c3aed"
                : "#0284c7";

          const iconoNumerado = L.divIcon({
            className: "custom-route-marker",
            html: `<div style="background:${colorFondo};color:#fff;width:26px;height:26px;border-radius:9999px;border:2px solid #fff;box-shadow:0 2px 6px rgba(15,23,42,0.35);display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;">${numeroPunto}</div>`,
            iconSize: [26, 26],
            iconAnchor: [13, 13],
          });

          L.marker(coord, { icon: iconoNumerado })
            .addTo(map)
            .bindPopup(
              `<strong>${numeroPunto}. ${p.nombre || "Ubicación"}</strong>${
                p.localidad ? `<br/>${p.localidad}` : ""
              }`,
            );
        });

        if (boundsTarget && boundsTarget.isValid()) {
          map.fitBounds(boundsTarget.pad(0.15));
        } else if (paradasCoords.length === 1) {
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
  }, [puntos, tramosConRuta, onSeleccionarRutaTramo]);

  const puntosConCoords = puntos.filter(
    (p) =>
      p.latitud != null &&
      p.longitud != null &&
      !Number.isNaN(Number(p.latitud)) &&
      !Number.isNaN(Number(p.longitud)),
  );

  return (
    <div className="relative z-0 space-y-2">
      <div
        ref={containerRef}
        className="relative z-0 w-full h-64 rounded-2xl border border-slate-200 bg-slate-100 overflow-hidden"
      />
      {puntosConCoords.length === 0 && (
        <p className="text-xs text-slate-500">
          Seleccioná ubicaciones con coordenadas para visualizar las rutas en el
          mapa.
        </p>
      )}
    </div>
  );
}

export default function ViajesPage() {
  const [viajes, setViajes] = useState([]);
  const [ubicaciones, setUbicaciones] = useState([]);
  const [estacionesCliente, setEstacionesCliente] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [camiones, setCamiones] = useState([]);
  const [choferes, setChoferes] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("TODOS");

  const [vistaFormulario, setVistaFormulario] = useState(false);
  const [editandoId, setEditandoId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const [salida, setSalida] = useState({
    ubicacion_id: "",
    observaciones: "",
    cargas: [],
  });
  const [intermedias, setIntermedias] = useState([
    crearParadaIntermediaVacia(),
  ]);
  const [llegada, setLlegada] = useState({
    ubicacion_id: "",
    observaciones: "",
  });

  const [cargaFinalizadaManual, setCargaFinalizadaManual] = useState(false);

  const [rutasPorTramo, setRutasPorTramo] = useState({});
  const [calculandoRuta, setCalculandoRuta] = useState(false);
  const [editandoKmTotales, setEditandoKmTotales] = useState(false);

  // Modal de resumen previo a guardar
  const [resumenPendiente, setResumenPendiente] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [errorForm, setErrorForm] = useState("");

  const cargarTodo = async () => {
    setLoading(true);
    setError("");
    try {
      const [vjs, ubs, ests, clis, cms, chs] = await Promise.all([
        apiRequest("/viajes"),
        apiRequest("/catalogos/ubicaciones"),
        apiRequest("/catalogos/estaciones-cliente").catch(() => []),
        apiRequest("/catalogos/clientes"),
        apiRequest("/flota/camiones").catch(() => []),
        apiRequest("/flota/choferes").catch(() => []),
      ]);
      setViajes(Array.isArray(vjs) ? vjs : []);
      setUbicaciones(Array.isArray(ubs) ? ubs : []);
      setEstacionesCliente(Array.isArray(ests) ? ests : []);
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

  const ubicacionesEmpresa = useMemo(() => {
    const idsEstaciones = new Set(
      estacionesCliente.map((ec) => Number(ec.ubicacion_id)),
    );
    const propias = ubicaciones.filter((u) => !idsEstaciones.has(Number(u.id)));
    return propias.length > 0 ? propias : ubicaciones;
  }, [ubicaciones, estacionesCliente]);

  const estacionesDelCliente = useMemo(() => {
    const clienteIdNum = Number(form.cliente_id || 0);
    if (!clienteIdNum) {
      const idsEstaciones = new Set(
        estacionesCliente.map((ec) => Number(ec.ubicacion_id)),
      );
      const filtradas = ubicaciones.filter((u) =>
        idsEstaciones.has(Number(u.id)),
      );
      return filtradas.length > 0 ? filtradas : ubicaciones;
    }

    const idsDelCliente = new Set(
      estacionesCliente
        .filter((ec) => Number(ec.cliente_id) === clienteIdNum)
        .map((ec) => Number(ec.ubicacion_id)),
    );
    return ubicaciones.filter((u) => idsDelCliente.has(Number(u.id)));
  }, [ubicaciones, estacionesCliente, form.cliente_id]);

  const idsUbicacionesEmpresa = useMemo(
    () => new Set(ubicacionesEmpresa.map((u) => Number(u.id))),
    [ubicacionesEmpresa],
  );

  const idsEstacionesCliente = useMemo(
    () => new Set(estacionesDelCliente.map((u) => Number(u.id))),
    [estacionesDelCliente],
  );

  const esUbicacionPropiaEmpresa = (ubId) => {
    if (!ubId) return false;
    return idsUbicacionesEmpresa.has(Number(ubId));
  };

  const esEstacionDeCliente = (ubId) => {
    if (!ubId) return false;
    return idsEstacionesCliente.has(Number(ubId));
  };

  const hayCargaValidaRegistrada = useMemo(() => {
    const tieneCargaEnSalida = (salida.cargas || []).some(
      (c) => String(c.producto || "").trim() && Number(c.litros || 0) > 0,
    );
    if (tieneCargaEnSalida) return true;

    return intermedias.some((p) =>
      (p.cargas || []).some(
        (c) => String(c.producto || "").trim() && Number(c.litros || 0) > 0,
      ),
    );
  }, [salida.cargas, intermedias]);

  const tieneAlgunaDescarga = useMemo(
    () =>
      intermedias.some((p) =>
        (p.descargas || []).some(
          (d) => String(d.producto || "").trim() && Number(d.litros || 0) > 0,
        ),
      ),
    [intermedias],
  );

  const cargaCompletada =
    (hayCargaValidaRegistrada && cargaFinalizadaManual) || tieneAlgunaDescarga;

  const mapaUbicaciones = useMemo(
    () => new Map(ubicaciones.map((u) => [Number(u.id), u])),
    [ubicaciones],
  );

  const puntosSecuencia = useMemo(() => {
    const tieneCargaSalida = (salida.cargas || []).some(
      (c) => String(c.producto || "").trim() && Number(c.litros || 0) > 0,
    );

    const lista = [
      {
        numero: 1,
        rol: "SALIDA",
        tipoParada: tieneCargaSalida ? "SALIDA_CARGA" : "SOLO_SALIDA",
        etiqueta: "Punto #1 · Salida",
        ubicacion_id: salida.ubicacion_id,
        ubicacion: mapaUbicaciones.get(Number(salida.ubicacion_id)) || null,
        numero_remito: "",
        observaciones: salida.observaciones || "",
        cargas: salida.cargas || [],
        descargas: [],
      },
    ];

    intermedias.forEach((p, idx) => {
      const tieneCarga = (p.cargas || []).some(
        (c) => String(c.producto || "").trim() && Number(c.litros || 0) > 0,
      );
      lista.push({
        numero: idx + 2,
        rol: "INTERMEDIA",
        tipoParada: tieneCarga ? "CARGA" : "DESCARGA",
        etiqueta: `Punto #${idx + 2}`,
        ubicacion_id: p.ubicacion_id,
        ubicacion: mapaUbicaciones.get(Number(p.ubicacion_id)) || null,
        numero_remito: p.numero_remito || "",
        observaciones: p.observaciones || "",
        cargas: p.cargas || [],
        descargas: p.descargas || [],
      });
    });

    const numeroLlegada = lista.length + 1;
    lista.push({
      numero: numeroLlegada,
      rol: "LLEGADA",
      tipoParada: "LLEGADA",
      etiqueta: `Punto #${numeroLlegada} · Llegada`,
      ubicacion_id: llegada.ubicacion_id,
      ubicacion: mapaUbicaciones.get(Number(llegada.ubicacion_id)) || null,
      numero_remito: "",
      observaciones: llegada.observaciones || "",
      cargas: [],
      descargas: [],
    });

    return lista;
  }, [salida, intermedias, llegada, mapaUbicaciones]);

  const { mapaCargadoPorProducto, mapaDisponiblePorProducto } = useMemo(() => {
    const cargado = new Map();
    for (const c of salida.cargas || []) {
      const prod = String(c.producto || "")
        .trim()
        .toUpperCase();
      const lit = Number(c.litros || 0);
      if (prod && lit > 0) {
        cargado.set(prod, Number(((cargado.get(prod) || 0) + lit).toFixed(2)));
      }
    }
    for (const p of intermedias) {
      for (const c of p.cargas || []) {
        const prod = String(c.producto || "")
          .trim()
          .toUpperCase();
        const lit = Number(c.litros || 0);
        if (prod && lit > 0) {
          cargado.set(
            prod,
            Number(((cargado.get(prod) || 0) + lit).toFixed(2)),
          );
        }
      }
    }

    const descargado = new Map();
    for (const p of intermedias) {
      for (const d of p.descargas || []) {
        const prod = String(d.producto || "")
          .trim()
          .toUpperCase();
        const lit = Number(d.litros || 0);
        if (prod && lit > 0) {
          descargado.set(
            prod,
            Number(((descargado.get(prod) || 0) + lit).toFixed(2)),
          );
        }
      }
    }

    const disponible = new Map();
    for (const [prod, totalCargado] of cargado.entries()) {
      const yaDescargado = descargado.get(prod) || 0;
      disponible.set(
        prod,
        Math.max(0, Number((totalCargado - yaDescargado).toFixed(2))),
      );
    }

    return {
      mapaCargadoPorProducto: cargado,
      mapaDisponiblePorProducto: disponible,
    };
  }, [salida.cargas, intermedias]);

  const productosCargadosLista = useMemo(
    () => Array.from(mapaCargadoPorProducto.keys()),
    [mapaCargadoPorProducto],
  );

  const getMaxDescargaParaItem = (pIdx, dIdx) => {
    const actual = intermedias[pIdx]?.descargas?.[dIdx];
    const prod = String(actual?.producto || "")
      .trim()
      .toUpperCase();
    if (!prod) return 0;

    const totalCargado = mapaCargadoPorProducto.get(prod) || 0;
    let descargadoEnOtros = 0;

    intermedias.forEach((p, idxP) => {
      (p.descargas || []).forEach((d, idxD) => {
        if (idxP === pIdx && idxD === dIdx) return;
        if (
          String(d.producto || "")
            .trim()
            .toUpperCase() === prod
        ) {
          descargadoEnOtros = Number(
            (descargadoEnOtros + Number(d.litros || 0)).toFixed(2),
          );
        }
      });
    });

    return Math.max(0, Number((totalCargado - descargadoEnOtros).toFixed(2)));
  };

  const paresTramosCoords = useMemo(() => {
    const pares = [];
    for (let i = 1; i < puntosSecuencia.length; i++) {
      const origUb = puntosSecuencia[i - 1]?.ubicacion;
      const destUb = puntosSecuencia[i]?.ubicacion;
      const c1 =
        origUb?.latitud != null &&
        origUb?.longitud != null &&
        !Number.isNaN(Number(origUb.latitud)) &&
        !Number.isNaN(Number(origUb.longitud))
          ? [Number(origUb.latitud), Number(origUb.longitud)]
          : null;
      const c2 =
        destUb?.latitud != null &&
        destUb?.longitud != null &&
        !Number.isNaN(Number(destUb.latitud)) &&
        !Number.isNaN(Number(destUb.longitud))
          ? [Number(destUb.latitud), Number(destUb.longitud)]
          : null;

      pares.push({
        tramoIdx: i - 1,
        numero: i,
        origen: puntosSecuencia[i - 1],
        destino: puntosSecuencia[i],
        coordOrigen: c1,
        coordDestino: c2,
      });
    }
    return pares;
  }, [puntosSecuencia]);

  const claveParesCoords = useMemo(
    () =>
      paresTramosCoords
        .map(
          (pt) =>
            `${pt.coordOrigen ? pt.coordOrigen.join(",") : ""}>${
              pt.coordDestino ? pt.coordDestino.join(",") : ""
            }`,
        )
        .join("|"),
    [paresTramosCoords],
  );

  useEffect(() => {
    if (!vistaFormulario) return;

    let cancelado = false;
    setCalculandoRuta(true);

    Promise.all(
      paresTramosCoords.map(async (pt) => {
        if (!pt.coordOrigen || !pt.coordDestino) {
          return {
            tramoIdx: pt.tramoIdx,
            opciones: [],
            seleccionadaIdx: 0,
            error: "",
          };
        }
        try {
          const { opciones, error: errMsg } = await consultarOpcionesTramo(
            pt.coordOrigen,
            pt.coordDestino,
          );
          return {
            tramoIdx: pt.tramoIdx,
            opciones,
            seleccionadaIdx: 0,
            error: errMsg,
          };
        } catch (err) {
          return {
            tramoIdx: pt.tramoIdx,
            opciones: [],
            seleccionadaIdx: 0,
            error: err.message || "Error al calcular tramo",
          };
        }
      }),
    )
      .then((resultados) => {
        if (cancelado) return;
        const nuevoEstado = {};
        for (const res of resultados) {
          nuevoEstado[res.tramoIdx] = {
            opciones: res.opciones,
            seleccionadaIdx: res.seleccionadaIdx,
            error: res.error,
          };
        }
        setRutasPorTramo(nuevoEstado);
      })
      .finally(() => {
        if (!cancelado) setCalculandoRuta(false);
      });

    return () => {
      cancelado = true;
    };
  }, [vistaFormulario, claveParesCoords]);

  const handleSeleccionarRutaTramo = (tramoIdx, nuevaIdx) => {
    setRutasPorTramo((prev) => ({
      ...prev,
      [tramoIdx]: {
        ...(prev[tramoIdx] || { opciones: [], error: "" }),
        seleccionadaIdx: nuevaIdx,
      },
    }));
  };

  const tramosConRuta = useMemo(() => {
    return paresTramosCoords.map((pt) => {
      const info = rutasPorTramo[pt.tramoIdx] || {
        opciones: [],
        seleccionadaIdx: 0,
        error: "",
      };
      const opcionActiva =
        info.opciones[info.seleccionadaIdx] || info.opciones[0] || null;
      const kmTramo = opcionActiva ? Number(opcionActiva.km || 0) : 0;

      return {
        ...pt,
        opciones: info.opciones,
        seleccionadaIdx: info.seleccionadaIdx,
        errorRuta: info.error,
        opcionActiva,
        kmTramo,
      };
    });
  }, [paresTramosCoords, rutasPorTramo]);

  const sumaKmTramos = useMemo(
    () =>
      Number(
        tramosConRuta
          .reduce((acc, tr) => acc + Number(tr.kmTramo || 0), 0)
          .toFixed(2),
      ),
    [tramosConRuta],
  );

  useEffect(() => {
    if (!editandoKmTotales) {
      setForm((prev) => ({
        ...prev,
        kilometros_totales: String(sumaKmTramos),
      }));
    }
  }, [sumaKmTramos, editandoKmTotales]);

  const kmTotalesFinales = useMemo(() => {
    if (editandoKmTotales || form.kilometros_totales !== "") {
      const n = Number(form.kilometros_totales);
      return Number.isNaN(n) ? sumaKmTramos : Number(n.toFixed(2));
    }
    return sumaKmTramos;
  }, [editandoKmTotales, form.kilometros_totales, sumaKmTramos]);

  const resumenCargaTotal = useMemo(() => {
    const todasCargas = puntosSecuencia.flatMap((p) =>
      p.rol === "LLEGADA" ? [] : p.cargas || [],
    );
    return agruparProductos(todasCargas);
  }, [puntosSecuencia]);

  const pasosTimelineForm = useMemo(
    () =>
      puntosSecuencia.map((p) => ({
        numero: p.numero,
        tipoParada: p.tipoParada,
        nombre: p.ubicacion?.nombre || "",
        localidad: p.ubicacion?.localidad || "",
        numeroRemito: p.numero_remito || "",
        cargas: p.cargas || [],
        descargas: p.descargas || [],
      })),
    [puntosSecuencia],
  );

  const puntosMapaForm = useMemo(
    () =>
      puntosSecuencia
        .filter((p) => p.ubicacion)
        .map((p) => ({
          numero: p.numero,
          rol: p.rol,
          etiqueta: p.etiqueta,
          nombre: p.ubicacion.nombre,
          localidad: p.ubicacion.localidad,
          latitud: p.ubicacion.latitud,
          longitud: p.ubicacion.longitud,
        })),
    [puntosSecuencia],
  );

  const viajesFiltrados = useMemo(() => {
    if (filtroEstado === "TODOS") return viajes;
    return viajes.filter((v) => v.estado === filtroEstado);
  }, [viajes, filtroEstado]);

  const abrirNuevoViaje = () => {
    setEditandoId(null);
    setForm({ ...EMPTY_FORM, estado: "PROGRAMADO", kilometros_totales: "0" });
    setSalida({ ubicacion_id: "", observaciones: "", cargas: [] });
    setIntermedias([crearParadaIntermediaVacia()]);
    setLlegada({ ubicacion_id: "", observaciones: "" });
    setCargaFinalizadaManual(false);
    setRutasPorTramo({});
    setEditandoKmTotales(false);
    setResumenPendiente(null);
    setErrorForm("");
    setVistaFormulario(true);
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
          : "0",
      estado: viaje.estado || "PROGRAMADO",
      observaciones: viaje.observaciones || "",
    });

    const rec = Array.isArray(viaje.recorrido) ? viaje.recorrido : [];
    const cargasViaje = Array.isArray(viaje.cargas) ? viaje.cargas : [];

    if (rec.length >= 2) {
      const primero = rec[0];
      const ultimo = rec[rec.length - 1];
      const medio = rec.slice(1, -1);

      const cargasPrimero = cargasViaje
        .filter(
          (cg) =>
            Number(cg.viaje_recorrido_id) === Number(primero.id) &&
            (!cg.tipo || String(cg.tipo).toUpperCase() === "CARGA"),
        )
        .map((cg) => ({
          producto: cg.producto || "",
          litros: cg.litros != null ? String(cg.litros) : "",
        }));

      setSalida({
        ubicacion_id: primero.ubicacion_id ? String(primero.ubicacion_id) : "",
        observaciones: primero.observaciones || "",
        cargas: cargasPrimero,
      });

      const intermediasArmadas =
        medio.length > 0
          ? medio.map((r) => {
              const items = cargasViaje.filter(
                (cg) => Number(cg.viaje_recorrido_id) === Number(r.id),
              );
              const tieneTipoExplicito = items.some((it) => Boolean(it.tipo));

              if (tieneTipoExplicito) {
                return {
                  ubicacion_id: r.ubicacion_id ? String(r.ubicacion_id) : "",
                  numero_remito: r.numero_remito || "",
                  observaciones: r.observaciones || "",
                  cargas: items
                    .filter((it) => String(it.tipo).toUpperCase() === "CARGA")
                    .map((it) => ({
                      producto: it.producto || "",
                      litros: it.litros != null ? String(it.litros) : "",
                    })),
                  descargas: items
                    .filter(
                      (it) => String(it.tipo).toUpperCase() === "DESCARGA",
                    )
                    .map((it) => ({
                      producto: it.producto || "",
                      litros: it.litros != null ? String(it.litros) : "",
                    })),
                };
              }

              const esDescarga =
                String(r.tipo_parada || "").toUpperCase() === "DESCARGA" ||
                Boolean(r.numero_remito);
              return {
                ubicacion_id: r.ubicacion_id ? String(r.ubicacion_id) : "",
                numero_remito: r.numero_remito || "",
                observaciones: r.observaciones || "",
                cargas: esDescarga
                  ? []
                  : items.map((it) => ({
                      producto: it.producto || "",
                      litros: it.litros != null ? String(it.litros) : "",
                    })),
                descargas: esDescarga
                  ? items.map((it) => ({
                      producto: it.producto || "",
                      litros: it.litros != null ? String(it.litros) : "",
                    }))
                  : [],
              };
            })
          : [crearParadaIntermediaVacia()];

      setIntermedias(intermediasArmadas);

      setLlegada({
        ubicacion_id: ultimo.ubicacion_id ? String(ultimo.ubicacion_id) : "",
        observaciones: ultimo.observaciones || "",
      });

      const hayDescargasEnEdicion = intermediasArmadas.some(
        (p) => (p.descargas || []).length > 0,
      );
      setCargaFinalizadaManual(hayDescargasEnEdicion);
    } else {
      setSalida({ ubicacion_id: "", observaciones: "", cargas: [] });
      setIntermedias([crearParadaIntermediaVacia()]);
      setLlegada({ ubicacion_id: "", observaciones: "" });
      setCargaFinalizadaManual(false);
    }

    setRutasPorTramo({});
    setEditandoKmTotales(false);
    setResumenPendiente(null);
    setErrorForm("");
    setVistaFormulario(true);
  };

  const handleChoferChange = (nuevoChoferId) => {
    const chofer = choferes.find((c) => Number(c.id) === Number(nuevoChoferId));
    setForm((prev) => ({
      ...prev,
      chofer_id: nuevoChoferId,
      camion_id: chofer?.camion_habitual_id
        ? String(chofer.camion_habitual_id)
        : prev.camion_id,
    }));
  };

  const handleAgregarCargaSalida = () => {
    if (cargaCompletada || !esUbicacionPropiaEmpresa(salida.ubicacion_id)) {
      return;
    }
    setSalida((prev) => ({
      ...prev,
      cargas: [...(prev.cargas || []), crearItemMovimientoVacio()],
    }));
  };

  const handleActualizarCargaSalida = (idx, campo, valor) => {
    setSalida((prev) => ({
      ...prev,
      cargas: (prev.cargas || []).map((c, i) =>
        i === idx ? { ...c, [campo]: valor } : c,
      ),
    }));
  };

  const handleQuitarCargaSalida = (idx) => {
    setSalida((prev) => ({
      ...prev,
      cargas: (prev.cargas || []).filter((_, i) => i !== idx),
    }));
  };

  const handleAgregarIntermedia = () => {
    setIntermedias((prev) => [...prev, crearParadaIntermediaVacia()]);
  };

  const handleQuitarIntermedia = (idx) => {
    if (intermedias.length <= 1) return;
    setIntermedias((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleActualizarIntermedia = (idx, campo, valor) => {
    setIntermedias((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, [campo]: valor } : p)),
    );
  };

  const handleAgregarCargaIntermedia = (pIdx) => {
    const parada = intermedias[pIdx];
    if (cargaCompletada || !esUbicacionPropiaEmpresa(parada?.ubicacion_id)) {
      return;
    }
    setIntermedias((prev) =>
      prev.map((p, i) =>
        i === pIdx
          ? { ...p, cargas: [...(p.cargas || []), crearItemMovimientoVacio()] }
          : p,
      ),
    );
  };

  const handleActualizarCargaIntermedia = (pIdx, cIdx, campo, valor) => {
    setIntermedias((prev) =>
      prev.map((p, i) => {
        if (i !== pIdx) return p;
        return {
          ...p,
          cargas: (p.cargas || []).map((c, ii) =>
            ii === cIdx ? { ...c, [campo]: valor } : c,
          ),
        };
      }),
    );
  };

  const handleQuitarCargaIntermedia = (pIdx, cIdx) => {
    setIntermedias((prev) =>
      prev.map((p, i) => {
        if (i !== pIdx) return p;
        return {
          ...p,
          cargas: (p.cargas || []).filter((_, ii) => ii !== cIdx),
        };
      }),
    );
  };

  const handleAgregarDescargaIntermedia = (pIdx) => {
    const parada = intermedias[pIdx];
    if (
      !hayCargaValidaRegistrada ||
      !esEstacionDeCliente(parada?.ubicacion_id)
    ) {
      return;
    }
    setCargaFinalizadaManual(true);
    const candidato = productosCargadosLista.find(
      (prod) => (mapaDisponiblePorProducto.get(prod) || 0) > 0,
    );
    const prodInicial = candidato || productosCargadosLista[0] || "";
    const dispInicial = prodInicial
      ? mapaDisponiblePorProducto.get(prodInicial) || 0
      : "";

    setIntermedias((prev) =>
      prev.map((p, i) =>
        i === pIdx
          ? {
              ...p,
              descargas: [
                ...(p.descargas || []),
                crearItemMovimientoVacio(prodInicial, dispInicial),
              ],
            }
          : p,
      ),
    );
  };

  const handleActualizarDescargaIntermedia = (pIdx, dIdx, campo, valor) => {
    setIntermedias((prev) =>
      prev.map((p, i) => {
        if (i !== pIdx) return p;

        const actualizada = (p.descargas || []).map((d, ii) => {
          if (ii !== dIdx) return d;
          if (campo === "producto") {
            const prodUpper = String(valor || "").toUpperCase();
            const totalProd = mapaCargadoPorProducto.get(prodUpper) || 0;
            let usadoEnOtros = 0;
            prev.forEach((pp, ip) => {
              (pp.descargas || []).forEach((dd, idd) => {
                if (ip === pIdx && idd === dIdx) return;
                if (
                  String(dd.producto || "")
                    .trim()
                    .toUpperCase() === prodUpper
                ) {
                  usadoEnOtros = Number(
                    (usadoEnOtros + Number(dd.litros || 0)).toFixed(2),
                  );
                }
              });
            });
            const maxDisponible = Math.max(
              0,
              Number((totalProd - usadoEnOtros).toFixed(2)),
            );
            const litrosActuales = Number(d.litros || 0);
            const litrosAjustados =
              litrosActuales > maxDisponible
                ? String(maxDisponible)
                : d.litros || String(maxDisponible || "");

            return {
              ...d,
              producto: valor,
              litros: litrosAjustados,
            };
          }

          if (campo === "litros") {
            const prodActual = String(d.producto || "")
              .trim()
              .toUpperCase();
            const totalProd = mapaCargadoPorProducto.get(prodActual) || 0;
            let usadoEnOtros = 0;
            prev.forEach((pp, ip) => {
              (pp.descargas || []).forEach((dd, idd) => {
                if (ip === pIdx && idd === dIdx) return;
                if (
                  String(dd.producto || "")
                    .trim()
                    .toUpperCase() === prodActual
                ) {
                  usadoEnOtros = Number(
                    (usadoEnOtros + Number(dd.litros || 0)).toFixed(2),
                  );
                }
              });
            });
            const maxDisponible = Math.max(
              0,
              Number((totalProd - usadoEnOtros).toFixed(2)),
            );
            const numValor = Number(valor);
            if (
              valor !== "" &&
              !Number.isNaN(numValor) &&
              numValor > maxDisponible
            ) {
              return { ...d, litros: String(maxDisponible) };
            }
            return { ...d, litros: valor };
          }

          return { ...d, [campo]: valor };
        });

        return { ...p, descargas: actualizada };
      }),
    );
  };

  const handleQuitarDescargaIntermedia = (pIdx, dIdx) => {
    setIntermedias((prev) =>
      prev.map((p, i) => {
        if (i !== pIdx) return p;
        const filtrada = (p.descargas || []).filter((_, ii) => ii !== dIdx);
        return {
          ...p,
          descargas: filtrada,
          numero_remito: filtrada.length === 0 ? "" : p.numero_remito,
        };
      }),
    );
  };

  const handlePrepararResumen = (e) => {
    e.preventDefault();
    setErrorForm("");

    if (!salida.ubicacion_id || !llegada.ubicacion_id) {
      setErrorForm("Seleccioná la ubicación de salida y la de llegada");
      return;
    }

    const intermediasValidas = intermedias.filter((p) => p.ubicacion_id);
    if (intermediasValidas.length === 0) {
      setErrorForm("Seleccioná al menos una parada entre medio");
      return;
    }

    const acumuladoDescargaPorProd = new Map();
    for (const p of intermediasValidas) {
      for (const d of p.descargas || []) {
        const prod = String(d.producto || "")
          .trim()
          .toUpperCase();
        const lit = Number(d.litros || 0);
        if (!prod || lit <= 0) continue;
        const totalCargadoProd = mapaCargadoPorProducto.get(prod) || 0;
        const nuevoAcum = Number(
          ((acumuladoDescargaPorProd.get(prod) || 0) + lit).toFixed(2),
        );
        if (nuevoAcum > totalCargadoProd) {
          setErrorForm(
            `No podés descargar más de lo cargado para ${prod} (cargado: ${totalCargadoProd} L)`,
          );
          return;
        }
        acumuladoDescargaPorProd.set(prod, nuevoAcum);
      }
    }

    const tieneCargasSalida = (salida.cargas || []).some(
      (c) => String(c.producto || "").trim() && Number(c.litros || 0) > 0,
    );

    const secuenciaFinal = [
      {
        rol: "SALIDA",
        tipo_parada: tieneCargasSalida ? "SALIDA_CARGA" : "SOLO_SALIDA",
        ubicacion_id: Number(salida.ubicacion_id),
        numero_remito: null,
        observaciones: salida.observaciones || null,
        cargas: salida.cargas || [],
        descargas: [],
      },
      ...intermediasValidas.map((p) => {
        const tieneCargas = (p.cargas || []).some(
          (c) => String(c.producto || "").trim() && Number(c.litros || 0) > 0,
        );
        const tieneDescargas = (p.descargas || []).some(
          (d) => String(d.producto || "").trim() && Number(d.litros || 0) > 0,
        );

        return {
          rol: "INTERMEDIA",
          tipo_parada: tieneCargas ? "CARGA" : "DESCARGA",
          ubicacion_id: Number(p.ubicacion_id),
          numero_remito: tieneDescargas ? p.numero_remito || null : null,
          observaciones: p.observaciones || null,
          cargas: p.cargas || [],
          descargas: p.descargas || [],
        };
      }),
      {
        rol: "LLEGADA",
        tipo_parada: "LLEGADA",
        ubicacion_id: Number(llegada.ubicacion_id),
        numero_remito: null,
        observaciones: llegada.observaciones || null,
        cargas: [],
        descargas: [],
      },
    ];

    const recorridoPayload = secuenciaFinal.map((p, idx) => ({
      orden: idx + 1,
      ubicacion_id: p.ubicacion_id,
      cliente_id: form.cliente_id ? Number(form.cliente_id) : null,
      tipo_parada: p.tipo_parada,
      numero_remito: p.numero_remito,
      observaciones: p.observaciones,
    }));

    const cargasPayload = secuenciaFinal.flatMap((p, idx) => {
      if (p.rol === "LLEGADA") return [];

      const cargasLimpias = (p.cargas || [])
        .filter(
          (c) => String(c.producto || "").trim() && Number(c.litros || 0) > 0,
        )
        .map((c) => ({
          tramo_index: idx,
          tipo: "CARGA",
          producto: c.producto.trim().toUpperCase(),
          litros: Number(c.litros),
        }));

      const descargasLimpias = (p.descargas || [])
        .filter(
          (d) => String(d.producto || "").trim() && Number(d.litros || 0) > 0,
        )
        .map((d) => ({
          tramo_index: idx,
          tipo: "DESCARGA",
          producto: d.producto.trim().toUpperCase(),
          litros: Number(d.litros),
        }));

      return [...cargasLimpias, ...descargasLimpias];
    });

    const payload = {
      ...form,
      estado: editandoId ? form.estado || "PROGRAMADO" : "PROGRAMADO",
      cliente_id: form.cliente_id ? Number(form.cliente_id) : null,
      camion_id: Number(form.camion_id),
      chofer_id: Number(form.chofer_id),
      kilometros_totales: kmTotalesFinales,
      recorrido: recorridoPayload,
      cargas: cargasPayload,
    };

    const clienteSel = clientes.find(
      (c) => Number(c.id) === Number(form.cliente_id),
    );
    const camionSel = camiones.find(
      (cm) => Number(cm.id) === Number(form.camion_id),
    );
    const choferSel = choferes.find(
      (ch) => Number(ch.id) === Number(form.chofer_id),
    );

    const pasosResumen = recorridoPayload.map((r, idx) => {
      const ub = mapaUbicaciones.get(Number(r.ubicacion_id));
      const movs = cargasPayload.filter((cp) => cp.tramo_index === idx);
      return {
        numero: r.orden,
        tipoParada: r.tipo_parada,
        nombre: ub?.nombre || `Ubicación #${r.ubicacion_id}`,
        localidad: ub?.localidad || "",
        numeroRemito: r.numero_remito || "",
        cargas: movs.filter((m) => m.tipo === "CARGA"),
        descargas: movs.filter((m) => m.tipo === "DESCARGA"),
      };
    });

    setResumenPendiente({
      payload,
      cabecera: {
        fechaInicio: form.fecha_inicio_viaje,
        cliente: clienteSel?.nombre || "-",
        camion: camionSel?.patente || "-",
        chofer: choferSel
          ? `${choferSel.nombre} ${choferSel.apellido || ""}`.trim()
          : "-",
        numeroOrden: form.numero_orden || "-",
        cuenta: form.cuenta || "-",
        cot: form.cot || "-",
        kmTotales: kmTotalesFinales,
        estado: payload.estado,
      },
      pasosResumen,
    });
  };

  const handleConfirmarGuardado = async () => {
    if (!resumenPendiente?.payload) return;
    setGuardando(true);
    setErrorForm("");
    try {
      if (editandoId) {
        await apiRequest(`/viajes/${editandoId}`, {
          method: "PUT",
          body: JSON.stringify(resumenPendiente.payload),
        });
      } else {
        await apiRequest("/viajes", {
          method: "POST",
          body: JSON.stringify(resumenPendiente.payload),
        });
      }

      setResumenPendiente(null);
      setVistaFormulario(false);
      await cargarTodo();
    } catch (err) {
      setErrorForm(err.message || "No se pudo guardar el viaje");
      setResumenPendiente(null);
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

  if (vistaFormulario) {
    const mostrarAgregarCargaSalida =
      !cargaCompletada && esUbicacionPropiaEmpresa(salida.ubicacion_id);

    const ultimoIdIntermedia =
      [...intermedias].reverse().find((item) => item.ubicacion_id)
        ?.ubicacion_id || "";
    const excluirEnLlegada = String(
      ultimoIdIntermedia || salida.ubicacion_id || "",
    );
    const opcionesLlegada = ubicacionesEmpresa.filter(
      (u) =>
        String(u.id) !== excluirEnLlegada ||
        String(u.id) === String(llegada.ubicacion_id),
    );

    return (
      <div className="space-y-6">
        <datalist id="productos-combustible-list">
          {PRODUCTOS_SUGERIDOS.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>

        <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-3xl border border-slate-200 px-5 py-4 shadow-xs">
          <div className="flex items-center gap-2.5">
            <Route className="w-5 h-5 text-sky-700" />
            <h1 className="text-xl sm:text-2xl font-bold text-slate-800">
              {editandoId ? `Editar viaje #${editandoId}` : "Nuevo viaje"}
            </h1>
          </div>

          {hayCargaValidaRegistrada && !tieneAlgunaDescarga && (
            <button
              type="button"
              onClick={() => setCargaFinalizadaManual((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-2xl text-xs font-semibold border transition cursor-pointer ${
                cargaFinalizadaManual
                  ? "bg-amber-50 text-amber-900 border-amber-300"
                  : "bg-sky-50 text-sky-900 border-sky-200 hover:bg-sky-100"
              }`}
            >
              <PackageCheck className="w-4 h-4" />
              {cargaFinalizadaManual
                ? "Seguir cargando productos"
                : "Finalizar carga"}
            </button>
          )}
        </div>

        <form
          id="form-viaje-completo"
          onSubmit={handlePrepararResumen}
          className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-6"
        >
          {errorForm && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs sm:text-sm font-semibold text-rose-700">
              {errorForm}
            </div>
          )}

          {/* Cabecera */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Fecha de inicio *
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
                    {cm.patente} {cm.marca_modelo ? `· ${cm.marca_modelo}` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Cliente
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
                Cuenta
              </label>
              <input
                type="text"
                value={form.cuenta}
                onChange={(e) => setForm({ ...form, cuenta: e.target.value })}
                className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-sm"
              />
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
                COT
              </label>
              <input
                type="text"
                value={form.cot}
                onChange={(e) => setForm({ ...form, cot: e.target.value })}
                className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-sm"
              />
            </div>

            {editandoId && (
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Estado
                </label>
                <select
                  value={form.estado}
                  onChange={(e) => setForm({ ...form, estado: e.target.value })}
                  className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-sm bg-white"
                >
                  {ESTADOS_VIAJE.map((st) => (
                    <option key={st} value={st}>
                      {st.replace("_", " ")}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Timeline horizontal en vivo */}
          <TimelineHorizontalRecorrido
            pasos={pasosTimelineForm}
            tramos={tramosConRuta}
          />

          {/* Recorrido + Mapa y tramos */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-3.5">
              <h2 className="text-sm font-bold text-slate-800">
                Recorrido ({puntosSecuencia.length} puntos)
              </h2>

              {/* Punto #1: Salida */}
              <div className="p-4 rounded-2xl bg-amber-50/70 border-2 border-amber-300/90 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wide text-amber-900">
                    Punto #1 · Salida
                  </span>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-200/80 text-amber-950">
                    {(salida.cargas || []).some(
                      (c) =>
                        String(c.producto || "").trim() &&
                        Number(c.litros || 0) > 0,
                    )
                      ? "SALIDA / CARGA"
                      : "SOLO SALIDA"}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-amber-900 mb-0.5">
                      Ubicación de salida *
                    </label>
                    <select
                      required
                      value={salida.ubicacion_id}
                      onChange={(e) =>
                        setSalida((prev) => ({
                          ...prev,
                          ubicacion_id: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-2xl bg-white border border-amber-300 text-xs sm:text-sm"
                    >
                      <option value="">Seleccionar ubicación...</option>
                      {ubicacionesEmpresa.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.nombre}
                          {u.direccion ? ` · ${u.direccion}` : ""}
                          {u.localidad ? ` (${u.localidad})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-amber-900 mb-0.5">
                      Observaciones
                    </label>
                    <input
                      type="text"
                      value={salida.observaciones}
                      onChange={(e) =>
                        setSalida((prev) => ({
                          ...prev,
                          observaciones: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-2xl bg-white border border-amber-200 text-xs sm:text-sm"
                    />
                  </div>
                </div>

                {(mostrarAgregarCargaSalida ||
                  (salida.cargas || []).length > 0) && (
                  <div className="pt-2 border-t border-amber-200/90 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-sky-900 flex items-center gap-1">
                        <ArrowUpCircle className="w-3.5 h-3.5 text-sky-700" />
                        Carga ({salida.cargas?.length || 0})
                      </span>
                      {mostrarAgregarCargaSalida && (
                        <button
                          type="button"
                          onClick={handleAgregarCargaSalida}
                          className="text-xs font-semibold text-sky-800 hover:text-sky-950 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Agregar carga
                        </button>
                      )}
                    </div>

                    {(salida.cargas || []).map((cg, cIdx) => (
                      <div
                        key={cIdx}
                        className="grid grid-cols-12 gap-2 items-end"
                      >
                        <div className="col-span-6">
                          {cIdx === 0 && (
                            <span className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                              Producto
                            </span>
                          )}
                          <input
                            type="text"
                            list="productos-combustible-list"
                            value={cg.producto}
                            onChange={(e) =>
                              handleActualizarCargaSalida(
                                cIdx,
                                "producto",
                                e.target.value,
                              )
                            }
                            className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs"
                          />
                        </div>
                        <div className="col-span-5">
                          {cIdx === 0 && (
                            <span className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                              Litros
                            </span>
                          )}
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={cg.litros}
                            onChange={(e) =>
                              handleActualizarCargaSalida(
                                cIdx,
                                "litros",
                                e.target.value,
                              )
                            }
                            className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleQuitarCargaSalida(cIdx)}
                          className="col-span-1 p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg flex justify-center cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Paradas intermedias */}
              {intermedias.map((p, idx) => {
                const tieneDescargas = (p.descargas || []).length > 0;
                const ubicacionAnteriorId =
                  idx === 0
                    ? salida.ubicacion_id
                    : intermedias[idx - 1]?.ubicacion_id || "";

                const baseUbicaciones = !cargaCompletada
                  ? ubicacionesEmpresa
                  : estacionesDelCliente;

                const opcionesUbicacionParada = baseUbicaciones.filter(
                  (u) =>
                    String(u.id) !== String(ubicacionAnteriorId) ||
                    String(u.id) === String(p.ubicacion_id),
                );

                const mostrarAgregarCargaParada =
                  !cargaCompletada && esUbicacionPropiaEmpresa(p.ubicacion_id);

                const mostrarAgregarDescargaParada =
                  hayCargaValidaRegistrada &&
                  esEstacionDeCliente(p.ubicacion_id);

                return (
                  <div
                    key={idx}
                    className="p-4 rounded-2xl bg-slate-50/90 border border-slate-200 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-sky-800">
                        Punto #{idx + 2} · Parada
                      </span>

                      {intermedias.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleQuitarIntermedia(idx)}
                          className="p-1 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          Ubicación *
                        </label>
                        <select
                          required
                          value={p.ubicacion_id}
                          onChange={(e) =>
                            handleActualizarIntermedia(
                              idx,
                              "ubicacion_id",
                              e.target.value,
                            )
                          }
                          className="w-full px-3 py-2 rounded-2xl bg-white border border-slate-200 text-xs sm:text-sm"
                        >
                          <option value="">Seleccionar ubicación...</option>
                          {opcionesUbicacionParada.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.nombre}
                              {u.direccion ? ` · ${u.direccion}` : ""}
                              {u.localidad ? ` (${u.localidad})` : ""}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">
                          Observaciones
                        </label>
                        <input
                          type="text"
                          value={p.observaciones}
                          onChange={(e) =>
                            handleActualizarIntermedia(
                              idx,
                              "observaciones",
                              e.target.value,
                            )
                          }
                          className="w-full px-3 py-2 rounded-2xl bg-white border border-slate-200 text-xs sm:text-sm"
                        />
                      </div>
                    </div>

                    {(mostrarAgregarCargaParada ||
                      (p.cargas || []).length > 0) && (
                      <div className="pt-2 border-t border-slate-200/80 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase tracking-wide text-sky-800 flex items-center gap-1">
                            <ArrowUpCircle className="w-3.5 h-3.5" />
                            Carga ({p.cargas?.length || 0})
                          </span>
                          {mostrarAgregarCargaParada && (
                            <button
                              type="button"
                              onClick={() => handleAgregarCargaIntermedia(idx)}
                              className="text-xs font-semibold text-sky-700 hover:text-sky-900 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Agregar carga
                            </button>
                          )}
                        </div>

                        {(p.cargas || []).map((cg, cIdx) => (
                          <div
                            key={cIdx}
                            className="grid grid-cols-12 gap-2 items-end"
                          >
                            <div className="col-span-6">
                              {cIdx === 0 && (
                                <span className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                                  Producto
                                </span>
                              )}
                              <input
                                type="text"
                                list="productos-combustible-list"
                                value={cg.producto}
                                onChange={(e) =>
                                  handleActualizarCargaIntermedia(
                                    idx,
                                    cIdx,
                                    "producto",
                                    e.target.value,
                                  )
                                }
                                className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs"
                              />
                            </div>
                            <div className="col-span-5">
                              {cIdx === 0 && (
                                <span className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                                  Litros
                                </span>
                              )}
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={cg.litros}
                                onChange={(e) =>
                                  handleActualizarCargaIntermedia(
                                    idx,
                                    cIdx,
                                    "litros",
                                    e.target.value,
                                  )
                                }
                                className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                handleQuitarCargaIntermedia(idx, cIdx)
                              }
                              className="col-span-1 p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg flex justify-center cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {(mostrarAgregarDescargaParada ||
                      (p.descargas || []).length > 0) && (
                      <div className="pt-2 border-t border-slate-200/80 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase tracking-wide text-emerald-800 flex items-center gap-1">
                            <ArrowDownCircle className="w-3.5 h-3.5" />
                            Descarga ({p.descargas?.length || 0})
                          </span>
                          {mostrarAgregarDescargaParada && (
                            <button
                              type="button"
                              onClick={() =>
                                handleAgregarDescargaIntermedia(idx)
                              }
                              className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              Agregar descarga
                            </button>
                          )}
                        </div>

                        {tieneDescargas && (
                          <div className="space-y-2">
                            <div className="max-w-xs">
                              <label className="block text-[10px] font-semibold text-emerald-900 mb-0.5">
                                Remito de descarga (opcional)
                              </label>
                              <input
                                type="text"
                                value={p.numero_remito}
                                onChange={(e) =>
                                  handleActualizarIntermedia(
                                    idx,
                                    "numero_remito",
                                    e.target.value,
                                  )
                                }
                                className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-emerald-200 text-xs"
                              />
                            </div>

                            {(p.descargas || []).map((dg, dIdx) => {
                              const maxLitros = getMaxDescargaParaItem(
                                idx,
                                dIdx,
                              );
                              const prodUpper = String(dg.producto || "")
                                .trim()
                                .toUpperCase();
                              const opcionesProd = Array.from(
                                new Set([
                                  ...productosCargadosLista,
                                  ...(prodUpper ? [prodUpper] : []),
                                ]),
                              );

                              return (
                                <div
                                  key={dIdx}
                                  className="grid grid-cols-12 gap-2 items-end"
                                >
                                  <div className="col-span-6">
                                    {dIdx === 0 && (
                                      <span className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                                        Producto cargado
                                      </span>
                                    )}
                                    <select
                                      value={dg.producto}
                                      onChange={(e) =>
                                        handleActualizarDescargaIntermedia(
                                          idx,
                                          dIdx,
                                          "producto",
                                          e.target.value,
                                        )
                                      }
                                      className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs"
                                    >
                                      <option value="">
                                        {opcionesProd.length > 0
                                          ? "Seleccionar producto..."
                                          : "Cargá litros primero"}
                                      </option>
                                      {opcionesProd.map((pr) => (
                                        <option key={pr} value={pr}>
                                          {pr} (cargado:{" "}
                                          {mapaCargadoPorProducto.get(pr) || 0}{" "}
                                          L)
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                  <div className="col-span-5">
                                    {dIdx === 0 && (
                                      <span className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                                        Litros (máx. {maxLitros} L)
                                      </span>
                                    )}
                                    <input
                                      type="number"
                                      step="0.01"
                                      min="0"
                                      max={maxLitros}
                                      value={dg.litros}
                                      onChange={(e) =>
                                        handleActualizarDescargaIntermedia(
                                          idx,
                                          dIdx,
                                          "litros",
                                          e.target.value,
                                        )
                                      }
                                      className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs"
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleQuitarDescargaIntermedia(idx, dIdx)
                                    }
                                    className="col-span-1 p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg flex justify-center cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="flex justify-start">
                <button
                  type="button"
                  onClick={handleAgregarIntermedia}
                  className="neuro-btn-add inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-2xl text-xs font-semibold text-white cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Agregar parada
                </button>
              </div>

              {/* Punto Final: Llegada */}
              <div className="p-4 rounded-2xl bg-violet-50/70 border-2 border-violet-300/90 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wide text-violet-900">
                    Punto #{puntosSecuencia.length} · Llegada
                  </span>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-violet-200/80 text-violet-950">
                    LLEGADA
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-violet-900 mb-0.5">
                      Ubicación de llegada *
                    </label>
                    <select
                      required
                      value={llegada.ubicacion_id}
                      onChange={(e) =>
                        setLlegada((prev) => ({
                          ...prev,
                          ubicacion_id: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-2xl bg-white border border-violet-300 text-xs sm:text-sm"
                    >
                      <option value="">Seleccionar ubicación...</option>
                      {opcionesLlegada.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.nombre}
                          {u.direccion ? ` · ${u.direccion}` : ""}
                          {u.localidad ? ` (${u.localidad})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-violet-900 mb-0.5">
                      Observaciones
                    </label>
                    <input
                      type="text"
                      value={llegada.observaciones}
                      onChange={(e) =>
                        setLlegada((prev) => ({
                          ...prev,
                          observaciones: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-2xl bg-white border border-violet-200 text-xs sm:text-sm"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Columna derecha: Mapa + Tramos + Total km + Total carga */}
            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-800">
                  Rutas y tramos
                </h2>
                {calculandoRuta && (
                  <span className="text-xs font-semibold text-sky-700">
                    Calculando...
                  </span>
                )}
              </div>

              <MapaTramos
                puntos={puntosMapaForm}
                tramosConRuta={tramosConRuta}
                onSeleccionarRutaTramo={handleSeleccionarRutaTramo}
              />

              <div className="space-y-2.5">
                {tramosConRuta.map((tr) => (
                  <div
                    key={tr.numero}
                    className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-800 truncate">
                        Tramo {tr.numero}:{" "}
                        {tr.origen.ubicacion?.nombre || tr.origen.etiqueta} →{" "}
                        {tr.destino.ubicacion?.nombre || tr.destino.etiqueta}
                      </span>
                      <span className="font-mono font-bold text-sky-800 shrink-0">
                        {tr.kmTramo} km
                      </span>
                    </div>

                    {tr.errorRuta && (
                      <p className="text-[11px] text-amber-700">
                        {tr.errorRuta}
                      </p>
                    )}

                    {tr.opciones.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {tr.opciones.map((op) => {
                          const activa =
                            op.indice === (tr.opcionActiva?.indice ?? 0);
                          return (
                            <button
                              key={op.indice}
                              type="button"
                              onClick={() =>
                                handleSeleccionarRutaTramo(
                                  tr.tramoIdx,
                                  op.indice,
                                )
                              }
                              className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition cursor-pointer ${
                                activa
                                  ? "bg-sky-700 text-white border-sky-700"
                                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                              }`}
                            >
                              {op.etiqueta} · ~{op.duracionMin} min
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
                <div className="pt-1 flex items-center justify-between gap-2 font-bold text-slate-900">
                  <span>KM TOTALES</span>

                  <div className="flex items-center gap-2">
                    {editandoKmTotales ? (
                      <>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={form.kilometros_totales}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              kilometros_totales: e.target.value,
                            }))
                          }
                          className="w-24 px-2 py-1 rounded-xl bg-white border border-sky-300 text-xs font-mono text-right"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setEditandoKmTotales(false);
                            setForm((prev) => ({
                              ...prev,
                              kilometros_totales: String(sumaKmTramos),
                            }));
                          }}
                          title="Volver a suma automática"
                          className="p-1 rounded-lg text-slate-600 hover:bg-slate-200/70 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="font-mono text-sky-800">
                          {kmTotalesFinales} km
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditandoKmTotales(true)}
                          className="px-2.5 py-1 rounded-xl bg-white border border-slate-200 text-[11px] font-semibold text-sky-800 hover:bg-sky-50 cursor-pointer"
                        >
                          Modificar
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-200 space-y-1.5">
                  <span className="block font-bold text-slate-900">
                    TOTAL DE CARGA
                  </span>
                  {resumenCargaTotal.length === 0 ? (
                    <span className="text-slate-500">Sin carga</span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {resumenCargaTotal.map((item) => (
                        <span
                          key={item.producto}
                          className="px-2.5 py-0.5 rounded-xl bg-white border border-sky-200 font-bold text-slate-800"
                        >
                          {item.total} L · {item.producto}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Botones Atrás y Guardar viaje al final del formulario */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setVistaFormulario(false)}
              className="neuro-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-sm font-semibold text-slate-700 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Atrás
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

        {/* Modal de resumen previo a guardar */}
        {resumenPendiente && (
          <div className="fixed inset-0 z-[9999] bg-slate-900/50 backdrop-blur-2xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-sky-700" />
                  <h2 className="text-lg font-bold text-slate-800">
                    Resumen del viaje antes de guardar
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setResumenPendiente(null)}
                  className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-slate-50 p-4 rounded-2xl border border-slate-200">
                <div>
                  <span className="text-slate-500 block">Fecha inicio</span>
                  <strong className="text-slate-800">
                    {formatearFecha(resumenPendiente.cabecera.fechaInicio)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Chofer</span>
                  <strong className="text-slate-800">
                    {resumenPendiente.cabecera.chofer}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Camión</span>
                  <strong className="text-slate-800">
                    {resumenPendiente.cabecera.camion}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Cliente</span>
                  <strong className="text-slate-800">
                    {resumenPendiente.cabecera.cliente}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">
                    Orden / Cuenta / COT
                  </span>
                  <strong className="text-slate-800">
                    {resumenPendiente.cabecera.numeroOrden} ·{" "}
                    {resumenPendiente.cabecera.cuenta} ·{" "}
                    {resumenPendiente.cabecera.cot}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">KM Totales</span>
                  <strong className="font-mono text-sky-800">
                    {resumenPendiente.cabecera.kmTotales} km
                  </strong>
                </div>
              </div>

              <TimelineHorizontalRecorrido
                pasos={resumenPendiente.pasosResumen}
                tramos={tramosConRuta}
              />

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setResumenPendiente(null)}
                  disabled={guardando}
                  className="neuro-btn px-4 py-2 rounded-2xl text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmarGuardado}
                  disabled={guardando}
                  className="neuro-btn-add inline-flex items-center gap-1.5 px-5 py-2 rounded-2xl text-xs sm:text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {guardando ? "Guardando..." : "Aceptar"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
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
            const resumenProductos = agruparProductos(v.cargas);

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
                      {v.cliente_nombre
                        ? ` · Cliente: ${v.cliente_nombre}`
                        : ""}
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
                    <span className="text-xs font-bold text-slate-500">
                      Combustible:
                    </span>
                    {resumenProductos.map((item) => (
                      <span
                        key={item.producto}
                        className="px-2.5 py-1 rounded-xl bg-sky-50/80 border border-sky-200/80 text-xs font-semibold text-sky-900"
                      >
                        {item.total} L · {item.producto}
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
                          #{idx + 1}
                        </span>
                        <span className="font-semibold text-slate-800">
                          {r.ubicacion_nombre || `Ubicación #${r.ubicacion_id}`}
                        </span>
                        {r.numero_remito && (
                          <span className="text-[11px] font-mono text-slate-600">
                            [Rem. {r.numero_remito}]
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
