import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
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
  Check,
  DollarSign,
  MessageSquarePlus,
  Compass,
} from "lucide-react";
import { apiRequest } from "../api/client";
import NuevaUbicacionModal from "../components/NuevaUbicacionModal";

const ESTADOS_VIAJE = ["PROGRAMADO", "EN_PROCESO", "FINALIZADO"];
const PRIORIDAD_ESTADO = {
  PROGRAMADO: 0,
  EN_PROCESO: 1,
  FINALIZADO: 2,
};

const PRODUCTOS_VALIDOS = [
  "SUPER",
  "V-POWER NAFTA",
  "V- POWER DIESEL",
  "EVOLUX",
];

const IVA_PORCENTAJE_DEFAULT = 21;

const PRECIOS_DEFAULT = {
  precio_km_ruta: "",
  precio_km_zona_fria: "",
  precio_litro: "37.16",
  precio_metro_cubico: "110000",
};

// Referencia aproximada del cruce del Río Colorado hacia el sur (zona fría)
const LATITUD_RIO_COLORADO = -39.85;

// Trazado aproximado del Río Colorado (oeste -> este hacia el Atlántico)
const TRAZADO_RIO_COLORADO = [
  [-36.55, -70.05],
  [-37.1, -69.55],
  [-37.55, -68.45],
  [-37.9, -67.35],
  [-38.45, -66.15],
  [-38.95, -65.25],
  [-39.35, -64.45],
  [-39.85, -64.08],
  [-39.82, -63.15],
  [-39.78, -62.25],
];

const ESTILO_TARJETA_VIAJE = {
  PROGRAMADO:
    "bg-sky-50/60 border-sky-300 hover:border-sky-500 hover:bg-sky-50/95 hover:shadow-md hover:-translate-y-0.5",
  EN_PROCESO:
    "bg-amber-100/60 border-amber-400 hover:border-amber-600 hover:bg-amber-100/85 hover:shadow-md hover:-translate-y-0.5",
  FINALIZADO:
    "bg-emerald-100/55 border-emerald-400 hover:border-emerald-600 hover:bg-emerald-100/80 hover:shadow-md hover:-translate-y-0.5",
};

const BADGE_ESTADO = {
  PROGRAMADO: "bg-sky-600 text-white border-sky-700",
  EN_PROCESO: "bg-amber-600 text-white border-amber-700",
  FINALIZADO: "bg-emerald-700 text-white border-emerald-800",
};

const ETIQUETA_TIPO_PARADA = {
  SALIDA: "SALIDA",
  SOLO_SALIDA: "SOLO SALIDA",
  SALIDA_CARGA: "SALIDA / CARGA",
  CARGA: "CARGA",
  DESCARGA: "DESCARGA",
  LLEGADA: "LLEGADA",
};

const ESTILO_SALIDA_Y_CARGA = {
  circulo: "bg-amber-500 text-white ring-amber-100",
  tarjeta: "bg-amber-50/90 border-amber-300",
  activa: "ring-2 ring-amber-500 border-amber-500 shadow-xs",
  badge: "bg-amber-200/80 text-amber-950",
};

const ESTILO_NODO_TIMELINE = {
  SALIDA: ESTILO_SALIDA_Y_CARGA,
  SOLO_SALIDA: ESTILO_SALIDA_Y_CARGA,
  CARGA: ESTILO_SALIDA_Y_CARGA,
  SALIDA_CARGA: {
    circulo: "bg-amber-600 text-white ring-amber-100",
    tarjeta: "bg-amber-50/95 border-amber-300",
    activa: "ring-2 ring-amber-600 border-amber-500 shadow-xs",
    badge: "bg-amber-200 text-amber-950",
  },
  DESCARGA: {
    circulo: "bg-emerald-600 text-white ring-emerald-100",
    tarjeta: "bg-emerald-50/90 border-emerald-400",
    activa: "ring-2 ring-emerald-600 border-emerald-500 shadow-xs",
    badge: "bg-emerald-200/85 text-emerald-950",
  },
  LLEGADA: {
    circulo: "bg-violet-600 text-white ring-violet-100",
    tarjeta: "bg-violet-50/90 border-violet-300",
    activa: "ring-2 ring-violet-600 border-violet-500 shadow-xs",
    badge: "bg-violet-200/80 text-violet-950",
  },
};

const EMPTY_FORM = {
  fecha_inicio_viaje: new Date().toISOString().slice(0, 10),
  fecha_fin_viaje: "",
  cliente_id: "",
  camion_id: "",
  chofer_id: "",
  numero_orden: "",
  kilometros_totales: "",
  estado: "PROGRAMADO",
  observaciones: "",
};

const EMPTY_PAGO = {
  tipo_cobro: "KILOMETRO",
  precio_km_ruta: PRECIOS_DEFAULT.precio_km_ruta,
  precio_km_zona_fria: PRECIOS_DEFAULT.precio_km_zona_fria,
  precio_litro: PRECIOS_DEFAULT.precio_litro,
  precio_metro_cubico: PRECIOS_DEFAULT.precio_metro_cubico,
  iva_porcentaje: IVA_PORCENTAJE_DEFAULT,
};

function normalizarTipoCobro(valor) {
  const upper = String(valor || "KILOMETRO").toUpperCase();
  if (upper === "LITRO") return "LITRO";
  if (upper === "METRO_CUBICO") return "METRO_CUBICO";
  return "KILOMETRO";
}

function crearItemMovimientoVacio(producto = "", litros = "") {
  return {
    producto,
    litros: litros !== "" ? String(litros) : "",
  };
}

function crearParadaDescargaVacia() {
  return {
    esCargaAutomatica: false,
    ubicacion_id: "",
    numero_remito: "",
    observaciones: "",
    mostrarObservacion: false,
    cargas: [],
    descargas: [crearItemMovimientoVacio()],
  };
}

function crearParadaCargaAutomaticaVacia() {
  return {
    esCargaAutomatica: true,
    ubicacion_id: "",
    numero_remito: "",
    observaciones: "",
    mostrarObservacion: false,
    cargas: [crearItemMovimientoVacio()],
    descargas: [],
  };
}

function formatearFecha(f) {
  if (!f) return "-";
  const d = new Date(f);
  if (Number.isNaN(d.getTime())) return String(f).slice(0, 10);
  return d.toLocaleDateString("es-AR");
}

function formatearMoneda(valor) {
  const num = Number(valor || 0);
  return num.toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 2,
  });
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

function distanciaHaversineKm(coordA, coordB) {
  if (!coordA || !coordB) return 0;
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(Number(coordB[0]) - Number(coordA[0]));
  const dLon = toRad(Number(coordB[1]) - Number(coordA[1]));
  const lat1 = toRad(Number(coordA[0]));
  const lat2 = toRad(Number(coordB[0]));

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function calcularKmZonaFriaDeGeometria(geoLatLng = []) {
  if (!Array.isArray(geoLatLng) || geoLatLng.length < 2) return 0;
  let kmFrios = 0;

  for (let i = 1; i < geoLatLng.length; i++) {
    const p1 = geoLatLng[i - 1];
    const p2 = geoLatLng[i];
    const latMedia = (Number(p1[0]) + Number(p2[0])) / 2;
    if (latMedia < LATITUD_RIO_COLORADO) {
      kmFrios += distanciaHaversineKm(p1, p2);
    }
  }

  return Number(kmFrios.toFixed(2));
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
    const kmZonaFria = calcularKmZonaFriaDeGeometria(geoLatLng);

    return {
      indice: idx,
      etiqueta:
        idx === 0 ? `Principal (${km} km)` : `Alternativa ${idx} (${km} km)`,
      km,
      kmZonaFria,
      duracionMin,
      geoLatLng,
    };
  });

  return { opciones, error: "" };
}

function TimelineHorizontalRecorrido({
  pasos = [],
  tramos = [],
  puntoSeleccionado = null,
  onSeleccionarPunto = null,
}) {
  if (!Array.isArray(pasos) || pasos.length === 0) return null;

  return (
    <div className="overflow-x-auto pb-1.5">
      <div className="flex items-center min-w-max">
        {pasos.map((paso, idx) => {
          const esUltimo = idx === pasos.length - 1;
          const tramoSiguiente = !esUltimo ? tramos[idx] : null;
          const tipoParada = String(paso.tipoParada || "").toUpperCase();
          const estilo = ESTILO_NODO_TIMELINE[tipoParada] || {
            circulo: "bg-slate-600 text-white ring-slate-100",
            tarjeta: "bg-white border-slate-200",
            activa: "ring-2 ring-slate-600 border-slate-400 shadow-xs",
            badge: "bg-slate-100 text-slate-700",
          };

          const esSeleccionado =
            onSeleccionarPunto &&
            Number(puntoSeleccionado) === Number(paso.numero);

          const cargasValidas = (paso.cargas || []).filter(
            (c) => String(c.producto || "").trim() && Number(c.litros || 0) > 0,
          );
          const descargasValidas = (paso.descargas || []).filter(
            (d) => String(d.producto || "").trim() && Number(d.litros || 0) > 0,
          );

          const CardTag = onSeleccionarPunto ? "button" : "div";

          return (
            <div key={paso.numero || idx} className="flex items-center">
              <CardTag
                type={onSeleccionarPunto ? "button" : undefined}
                onClick={
                  onSeleccionarPunto
                    ? () => onSeleccionarPunto(paso.numero)
                    : undefined
                }
                className={`w-36 shrink-0 rounded-xl border px-2.5 py-2 flex flex-col gap-1 text-left transition ${
                  onSeleccionarPunto ? "cursor-pointer" : ""
                } ${estilo.tarjeta} ${esSeleccionado ? estilo.activa : ""}`}
              >
                <div className="flex items-center justify-between gap-1 w-full">
                  <span
                    className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold ring-2 ${estilo.circulo}`}
                  >
                    {paso.numero}
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-tight truncate ${estilo.badge}`}
                  >
                    {ETIQUETA_TIPO_PARADA[tipoParada] || tipoParada}
                  </span>
                </div>

                <div className="min-w-0 w-full">
                  <p
                    className="text-[11px] font-bold text-slate-800 truncate"
                    title={paso.nombre || "Sin seleccionar"}
                  >
                    {paso.nombre || "Sin seleccionar"}
                  </p>
                  {paso.localidad && (
                    <p className="text-[10px] text-slate-500 truncate">
                      {paso.localidad}
                    </p>
                  )}
                  {paso.observaciones && (
                    <p
                      className="text-[10px] text-slate-600 truncate"
                      title={paso.observaciones}
                    >
                      Obs: {paso.observaciones}
                    </p>
                  )}
                  {paso.numeroRemito && (
                    <p className="text-[10px] font-mono font-semibold text-emerald-800 truncate">
                      Rem. {paso.numeroRemito}
                    </p>
                  )}
                </div>

                {(cargasValidas.length > 0 || descargasValidas.length > 0) && (
                  <div className="flex flex-wrap gap-1 pt-0.5 border-t border-slate-200/70 w-full">
                    {cargasValidas.map((c, i) => (
                      <span
                        key={`c-${i}`}
                        className="px-1 py-0.5 rounded bg-amber-100 text-amber-950 text-[9px] font-semibold"
                      >
                        +{Number(c.litros)}L {c.producto}
                      </span>
                    ))}
                    {descargasValidas.map((d, i) => (
                      <span
                        key={`d-${i}`}
                        className="px-1 py-0.5 rounded bg-emerald-100 text-emerald-950 text-[9px] font-semibold"
                      >
                        -{Number(d.litros)}L {d.producto}
                      </span>
                    ))}
                  </div>
                )}
              </CardTag>

              {!esUltimo && (
                <div className="flex flex-col items-center justify-center w-14 shrink-0 px-0.5">
                  <span className="text-[9px] font-mono font-bold text-sky-800 mb-0.5">
                    {tramoSiguiente && tramoSiguiente.kmTramo > 0
                      ? `${tramoSiguiente.kmTramo} km`
                      : "—"}
                  </span>
                  <div className="relative w-full flex items-center">
                    <div className="h-0.5 w-full bg-slate-300" />
                    <div className="w-1.5 h-1.5 border-t-2 border-r-2 border-slate-400 rotate-45 -ml-1 shrink-0" />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TimelineHorizontalGuardado({
  recorrido = [],
  esEnProceso = false,
  onClickPunto = null,
}) {
  if (!Array.isArray(recorrido) || recorrido.length === 0) return null;

  return (
    <div className="overflow-x-auto pb-1 pt-2 border-t border-slate-200/70">
      <div className="flex items-center min-w-max gap-1">
        {recorrido.map((r, idx) => {
          const esPrimero = idx === 0;
          const esUltimo = idx === recorrido.length - 1;
          const tipo = String(r.tipo_parada || "").toUpperCase();

          const dotColor = esPrimero
            ? "bg-amber-500 text-white"
            : esUltimo
              ? "bg-violet-600 text-white"
              : tipo === "DESCARGA"
                ? "bg-emerald-600 text-white"
                : "bg-amber-500 text-white";

          const Tag = esEnProceso && onClickPunto ? "button" : "div";

          return (
            <div key={r.id || idx} className="flex items-center gap-1">
              <Tag
                type={esEnProceso && onClickPunto ? "button" : undefined}
                onClick={
                  esEnProceso && onClickPunto
                    ? () => onClickPunto(r, idx)
                    : undefined
                }
                className={`rounded-xl border px-2.5 py-1.5 text-left transition w-36 shrink-0 ${
                  esEnProceso && onClickPunto
                    ? "bg-white/95 border-amber-300 hover:border-amber-500 hover:shadow-xs cursor-pointer"
                    : "bg-white/80 border-slate-200/90"
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className={`w-4 h-4 rounded-full text-[9px] font-extrabold inline-flex items-center justify-center shrink-0 ${dotColor}`}
                  >
                    {idx + 1}
                  </span>
                  <span className="text-[11px] font-bold text-slate-800 truncate">
                    {r.ubicacion_nombre || `Ubicación #${r.ubicacion_id}`}
                  </span>
                </div>

                {r.observaciones && (
                  <p
                    className="text-[10px] text-slate-600 truncate mt-0.5"
                    title={r.observaciones}
                  >
                    Obs: {r.observaciones}
                  </p>
                )}

                {r.numero_remito && (
                  <p className="text-[10px] font-mono font-semibold text-emerald-800 truncate mt-0.5">
                    Rem. {r.numero_remito}
                  </p>
                )}
              </Tag>

              {idx < recorrido.length - 1 && (
                <div className="w-4 h-0.5 bg-slate-300 shrink-0" />
              )}
            </div>
          );
        })}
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
                `Desde ${tr.origen.ubicacion?.nombre || tr.origen.etiqueta} · Hasta ${tr.destino.ubicacion?.nombre || tr.destino.etiqueta} (${alt.etiqueta})`,
                { sticky: true },
              );
              if (onSeleccionarRutaTramo) {
                polyAlt.on("click", () =>
                  onSeleccionarRutaTramo(tr.tramoIdx, alt.indice),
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
            p.rol === "SALIDA" || p.esCarga
              ? "#d97706"
              : p.rol === "LLEGADA"
                ? "#7c3aed"
                : "#059669";

          const zonaTexto =
            Number(coord[0]) < LATITUD_RIO_COLORADO
              ? "Zona fría (sur Río Colorado)"
              : "Ruta general (norte Río Colorado)";

          const iconoNumerado = L.divIcon({
            className: "custom-route-marker",
            html: `<div style="background:${colorFondo};color:#fff;width:24px;height:24px;border-radius:9999px;border:2px solid #fff;box-shadow:0 2px 6px rgba(15,23,42,0.35);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;">${numeroPunto}</div>`,
            iconSize: [24, 24],
            iconAnchor: [12, 12],
          });

          L.marker(coord, { icon: iconoNumerado })
            .addTo(map)
            .bindPopup(
              `<strong>${numeroPunto}. ${p.nombre || "Ubicación"}</strong>${
                p.localidad ? `<br/>${p.localidad}` : ""
              }<br/><span style="color:#0369a1;font-weight:600;">${zonaTexto}</span>`,
            );
        });

        const lineaRioColorado = L.polyline(TRAZADO_RIO_COLORADO, {
          color: "#06b6d4",
          weight: 3.5,
          opacity: 0.9,
          dashArray: "7 5",
        }).addTo(map);
        lineaRioColorado.bindTooltip("Río Colorado (referencia zona fría)", {
          sticky: true,
        });

        if (boundsTarget && boundsTarget.isValid()) {
          map.fitBounds(boundsTarget.pad(0.15));
        } else if (paradasCoords.length === 1) {
          map.setView(paradasCoords[0], 9);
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
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
        {puntosConCoords.length === 0 ? (
          <p className="text-xs text-slate-500">
            Seleccioná ubicaciones con coordenadas para visualizar las rutas en
            el mapa.
          </p>
        ) : (
          <span className="inline-flex items-center gap-1.5 font-medium text-cyan-900">
            <span className="w-4 h-0.5 border-t-2 border-dashed border-cyan-500 inline-block" />
            Río Colorado (sur = Zona Fría · norte = Ruta General)
          </span>
        )}
      </div>
    </div>
  );
}

export default function ViajesPage() {
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const disparoNuevoProcesadoRef = useRef(false);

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

  const [salidaVisitada, setSalidaVisitada] = useState(false);
  const [modalOtraSalidaOpen, setModalOtraSalidaOpen] = useState(false);

  const [salida, setSalida] = useState({
    ubicacion_id: "",
    observaciones: "",
    mostrarObservacion: false,
    cargas: [],
  });
  const [intermedias, setIntermedias] = useState([]);
  const [llegada, setLlegada] = useState({
    ubicacion_id: "",
    observaciones: "",
    mostrarObservacion: false,
  });

  const [puntoAbierto, setPuntoAbierto] = useState(null);

  const [rutasPorTramo, setRutasPorTramo] = useState({});
  const [calculandoRuta, setCalculandoRuta] = useState(false);
  const [editandoKmTotales, setEditandoKmTotales] = useState(false);
  const [kmZonaFriaManual, setKmZonaFriaManual] = useState(null);

  const [pago, setPago] = useState(EMPTY_PAGO);

  const [modalPuntoEnProceso, setModalPuntoEnProceso] = useState(null);
  const [guardandoModalPunto, setGuardandoModalPunto] = useState(false);

  const [resumenPendiente, setResumenPendiente] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [errorForm, setErrorForm] = useState("");

  const cargarTodo = useCallback(async () => {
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
  }, []);

  useEffect(() => {
    cargarTodo();
  }, [cargarTodo]);

  const abrirNuevoViaje = useCallback(() => {
    setErrorForm("");
    setEditandoId(null);
    setForm({ ...EMPTY_FORM, estado: "PROGRAMADO", kilometros_totales: "0" });
    setSalidaVisitada(false);
    setModalOtraSalidaOpen(false);
    setSalida({
      ubicacion_id: "",
      observaciones: "",
      mostrarObservacion: false,
      cargas: [],
    });
    setIntermedias([]);
    setLlegada({
      ubicacion_id: "",
      observaciones: "",
      mostrarObservacion: false,
    });
    setPuntoAbierto(null);
    setRutasPorTramo({});
    setEditandoKmTotales(false);
    setKmZonaFriaManual(null);
    setPago(EMPTY_PAGO);
    setResumenPendiente(null);
    setVistaFormulario(true);
  }, []);

  const cerrarFormularioViaje = useCallback(() => {
    disparoNuevoProcesadoRef.current = false;
    setResumenPendiente(null);
    setVistaFormulario(false);
  }, []);

  useEffect(() => {
    const quiereNuevo =
      searchParams.get("nuevo") === "1" ||
      Boolean(location.state?.abrirNuevoViaje);

    if (!quiereNuevo || disparoNuevoProcesadoRef.current) return;

    disparoNuevoProcesadoRef.current = true;
    abrirNuevoViaje();

    if (searchParams.get("nuevo") === "1") {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("nuevo");
      setSearchParams(nextParams, { replace: true });
    }

    if (location.state?.abrirNuevoViaje) {
      window.history.replaceState({}, "", location.pathname);
    }
  }, [
    searchParams,
    setSearchParams,
    location.pathname,
    location.state,
    abrirNuevoViaje,
  ]);

  const ubicacionesEmpresa = useMemo(() => {
    const idsEstaciones = new Set(
      estacionesCliente.map((ec) => Number(ec.ubicacion_id)),
    );
    const propias = ubicaciones.filter(
      (u) => !idsEstaciones.has(Number(u.id)) && !u.es_eventual,
    );
    return propias.length > 0
      ? propias
      : ubicaciones.filter((u) => !u.es_eventual);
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

  const ubicacionSalidaEfectiva = useMemo(
    () =>
      ubicaciones.find((u) => Number(u.id) === Number(salida.ubicacion_id)) ||
      null,
    [ubicaciones, salida.ubicacion_id],
  );

  const puedeCargarEnSalida = useMemo(
    () => esUbicacionPropiaEmpresa(salida.ubicacion_id),
    [salida.ubicacion_id, idsUbicacionesEmpresa],
  );

  const tieneCargaEnSalida = useMemo(
    () =>
      puedeCargarEnSalida &&
      (salida.cargas || []).some(
        (c) => String(c.producto || "").trim() && Number(c.litros || 0) > 0,
      ),
    [puedeCargarEnSalida, salida.cargas],
  );

  const esSoloSalidaConCargaAutomatica = salidaVisitada && !tieneCargaEnSalida;

  const intermediasEfectivas = useMemo(() => {
    const tieneCargaAuto = intermedias.some((p) => p.esCargaAutomatica);

    if (esSoloSalidaConCargaAutomatica) {
      if (tieneCargaAuto) return intermedias;
      return [crearParadaCargaAutomaticaVacia(), ...intermedias];
    }

    return intermedias.filter((p) => !p.esCargaAutomatica);
  }, [intermedias, esSoloSalidaConCargaAutomatica]);

  const mapaUbicaciones = useMemo(
    () => new Map(ubicaciones.map((u) => [Number(u.id), u])),
    [ubicaciones],
  );

  const puntosSecuencia = useMemo(() => {
    const tipoSalida = !salidaVisitada
      ? "SALIDA"
      : tieneCargaEnSalida
        ? "SALIDA_CARGA"
        : "SOLO_SALIDA";

    const lista = [
      {
        numero: 1,
        rol: "SALIDA",
        tipoParada: tipoSalida,
        etiqueta: "Salida",
        ubicacion_id: salida.ubicacion_id,
        ubicacion: ubicacionSalidaEfectiva,
        numero_remito: "",
        observaciones: salida.observaciones || "",
        cargas: puedeCargarEnSalida ? salida.cargas || [] : [],
        descargas: [],
      },
    ];

    intermediasEfectivas.forEach((p, idx) => {
      const esCarga = Boolean(p.esCargaAutomatica);
      lista.push({
        numero: idx + 2,
        intermediaIdx: idx,
        rol: "INTERMEDIA",
        esCarga,
        tipoParada: esCarga ? "CARGA" : "DESCARGA",
        etiqueta: esCarga ? "Carga" : `Descarga #${idx + 1}`,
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
      etiqueta: "Llegada",
      ubicacion_id: llegada.ubicacion_id,
      ubicacion: mapaUbicaciones.get(Number(llegada.ubicacion_id)) || null,
      numero_remito: "",
      observaciones: llegada.observaciones || "",
      cargas: [],
      descargas: [],
    });

    return lista;
  }, [
    salidaVisitada,
    tieneCargaEnSalida,
    salida.ubicacion_id,
    salida.observaciones,
    salida.cargas,
    puedeCargarEnSalida,
    ubicacionSalidaEfectiva,
    intermediasEfectivas,
    llegada,
    mapaUbicaciones,
  ]);

  const { mapaCargadoPorProducto, mapaDisponiblePorProducto } = useMemo(() => {
    const cargado = new Map();
    if (puedeCargarEnSalida) {
      for (const c of salida.cargas || []) {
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
    for (const p of intermediasEfectivas) {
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
    for (const p of intermediasEfectivas) {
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
  }, [puedeCargarEnSalida, salida.cargas, intermediasEfectivas]);

  const productosCargadosLista = useMemo(
    () => Array.from(mapaCargadoPorProducto.keys()),
    [mapaCargadoPorProducto],
  );

  const hayCargaValidaRegistrada = productosCargadosLista.length > 0;

  const getMaxDescargaParaItem = (pIdx, dIdx) => {
    const actual = intermediasEfectivas[pIdx]?.descargas?.[dIdx];
    const prod = String(actual?.producto || "")
      .trim()
      .toUpperCase();
    if (!prod) return 0;

    const totalCargado = mapaCargadoPorProducto.get(prod) || 0;
    let descargadoEnOtros = 0;

    intermediasEfectivas.forEach((p, idxP) => {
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
    Promise.resolve().then(() => {
      if (!cancelado) setCalculandoRuta(true);
    });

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
  }, [vistaFormulario, claveParesCoords, paresTramosCoords]);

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
      const kmZonaFriaTramo = opcionActiva
        ? Number(opcionActiva.kmZonaFria || 0)
        : 0;

      return {
        ...pt,
        opciones: info.opciones,
        seleccionadaIdx: info.seleccionadaIdx,
        errorRuta: info.error,
        opcionActiva,
        kmTramo,
        kmZonaFriaTramo,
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

  const sumaKmZonaFriaTramos = useMemo(
    () =>
      Number(
        tramosConRuta
          .reduce((acc, tr) => acc + Number(tr.kmZonaFriaTramo || 0), 0)
          .toFixed(2),
      ),
    [tramosConRuta],
  );

  const kmTotalesFinales = useMemo(() => {
    if (editandoKmTotales && form.kilometros_totales !== "") {
      const n = Number(form.kilometros_totales);
      return Number.isNaN(n) ? sumaKmTramos : Math.max(0, Number(n.toFixed(2)));
    }
    return sumaKmTramos;
  }, [editandoKmTotales, form.kilometros_totales, sumaKmTramos]);

  const kmZonaFriaFinales = useMemo(() => {
    const base =
      kmZonaFriaManual !== null
        ? Number(kmZonaFriaManual)
        : sumaKmZonaFriaTramos;
    const validos = Number.isNaN(base) ? 0 : Math.max(0, base);
    return Number(Math.min(kmTotalesFinales, validos).toFixed(2));
  }, [kmZonaFriaManual, sumaKmZonaFriaTramos, kmTotalesFinales]);

  const kmRutaGeneralFinales = useMemo(
    () => Number(Math.max(0, kmTotalesFinales - kmZonaFriaFinales).toFixed(2)),
    [kmTotalesFinales, kmZonaFriaFinales],
  );

  const resumenCargaTotal = useMemo(() => {
    const todasCargas = puntosSecuencia.flatMap((p) =>
      p.rol === "LLEGADA" ? [] : p.cargas || [],
    );
    return agruparProductos(todasCargas);
  }, [puntosSecuencia]);

  const totalLitrosCargados = useMemo(
    () =>
      Number(
        resumenCargaTotal
          .reduce((acc, item) => acc + Number(item.total || 0), 0)
          .toFixed(2),
      ),
    [resumenCargaTotal],
  );

  const totalMetrosCubicos = useMemo(
    () => Number((totalLitrosCargados / 1000).toFixed(3)),
    [totalLitrosCargados],
  );

  const clienteSeleccionado = useMemo(
    () =>
      clientes.find((c) => Number(c.id) === Number(form.cliente_id)) || null,
    [clientes, form.cliente_id],
  );

  useEffect(() => {
    if (!clienteSeleccionado || editandoId) return;
    const tipoCliente = normalizarTipoCobro(clienteSeleccionado.tipo_cobro);
    setPago((prev) => ({ ...prev, tipo_cobro: tipoCliente }));
  }, [clienteSeleccionado, editandoId]);

  const importeEstimadoViaje = useMemo(() => {
    if (pago.tipo_cobro === "LITRO") {
      return Number(
        (totalLitrosCargados * Number(pago.precio_litro || 0)).toFixed(2),
      );
    }
    if (pago.tipo_cobro === "METRO_CUBICO") {
      return Number(
        (totalMetrosCubicos * Number(pago.precio_metro_cubico || 0)).toFixed(2),
      );
    }
    const subtotalRuta =
      kmRutaGeneralFinales * Number(pago.precio_km_ruta || 0);
    const subtotalFria =
      kmZonaFriaFinales * Number(pago.precio_km_zona_fria || 0);
    return Number((subtotalRuta + subtotalFria).toFixed(2));
  }, [
    pago.tipo_cobro,
    pago.precio_litro,
    pago.precio_metro_cubico,
    pago.precio_km_ruta,
    pago.precio_km_zona_fria,
    totalLitrosCargados,
    totalMetrosCubicos,
    kmRutaGeneralFinales,
    kmZonaFriaFinales,
  ]);

  const ivaPorcentaje = Number(pago.iva_porcentaje ?? IVA_PORCENTAJE_DEFAULT);

  const ivaMontoViaje = useMemo(
    () => Number(((importeEstimadoViaje * ivaPorcentaje) / 100).toFixed(2)),
    [importeEstimadoViaje, ivaPorcentaje],
  );

  const totalConIvaViaje = useMemo(
    () => Number((importeEstimadoViaje + ivaMontoViaje).toFixed(2)),
    [importeEstimadoViaje, ivaMontoViaje],
  );

  const pasosTimelineForm = useMemo(
    () =>
      puntosSecuencia.map((p) => ({
        numero: p.numero,
        tipoParada: p.tipoParada,
        nombre: p.ubicacion?.nombre || "",
        localidad: p.ubicacion?.localidad || "",
        numeroRemito: p.numero_remito || "",
        observaciones: p.observaciones || "",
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
          esCarga: Boolean(p.esCarga),
          etiqueta: p.etiqueta,
          nombre: p.ubicacion.nombre,
          localidad: p.ubicacion.localidad,
          latitud: p.ubicacion.latitud,
          longitud: p.ubicacion.longitud,
        })),
    [puntosSecuencia],
  );

  const viajesOrdenados = useMemo(() => {
    const base =
      filtroEstado === "TODOS"
        ? viajes
        : viajes.filter((v) => v.estado === filtroEstado);

    return [...base].sort((a, b) => {
      const prioA = PRIORIDAD_ESTADO[a.estado] ?? 99;
      const prioB = PRIORIDAD_ESTADO[b.estado] ?? 99;
      if (prioA !== prioB) return prioA - prioB;

      const fechaA = a.fecha_inicio_viaje
        ? new Date(a.fecha_inicio_viaje).getTime()
        : 0;
      const fechaB = b.fecha_inicio_viaje
        ? new Date(b.fecha_inicio_viaje).getTime()
        : 0;
      if (fechaA !== fechaB) return fechaA - fechaB;

      return Number(a.id || 0) - Number(b.id || 0);
    });
  }, [viajes, filtroEstado]);

  const abrirEditarViaje = (viaje) => {
    setErrorForm("");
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

      setModalOtraSalidaOpen(false);
      setSalida({
        ubicacion_id: primero.ubicacion_id ? String(primero.ubicacion_id) : "",
        observaciones: primero.observaciones || "",
        mostrarObservacion: Boolean(primero.observaciones),
        cargas: cargasPrimero,
      });
      setSalidaVisitada(true);

      const intermediasArmadas = medio.map((r) => {
        const items = cargasViaje.filter(
          (cg) => Number(cg.viaje_recorrido_id) === Number(r.id),
        );
        const tieneTipoExplicito = items.some((it) => Boolean(it.tipo));
        const esCarga = String(r.tipo_parada || "").toUpperCase() === "CARGA";

        if (tieneTipoExplicito) {
          const cargasList = items
            .filter((it) => String(it.tipo).toUpperCase() === "CARGA")
            .map((it) => ({
              producto: it.producto || "",
              litros: it.litros != null ? String(it.litros) : "",
            }));
          const descargasList = items
            .filter((it) => String(it.tipo).toUpperCase() === "DESCARGA")
            .map((it) => ({
              producto: it.producto || "",
              litros: it.litros != null ? String(it.litros) : "",
            }));

          return {
            esCargaAutomatica: esCarga,
            ubicacion_id: r.ubicacion_id ? String(r.ubicacion_id) : "",
            numero_remito: r.numero_remito || "",
            observaciones: r.observaciones || "",
            mostrarObservacion: Boolean(r.observaciones),
            cargas: cargasList,
            descargas:
              !esCarga && descargasList.length === 0
                ? [crearItemMovimientoVacio()]
                : descargasList,
          };
        }

        const esDescarga =
          String(r.tipo_parada || "").toUpperCase() === "DESCARGA" ||
          Boolean(r.numero_remito);

        const descargasMapped = esDescarga
          ? items.map((it) => ({
              producto: it.producto || "",
              litros: it.litros != null ? String(it.litros) : "",
            }))
          : [];

        return {
          esCargaAutomatica: esCarga && !esDescarga,
          ubicacion_id: r.ubicacion_id ? String(r.ubicacion_id) : "",
          numero_remito: r.numero_remito || "",
          observaciones: r.observaciones || "",
          mostrarObservacion: Boolean(r.observaciones),
          cargas: esDescarga
            ? []
            : items.map((it) => ({
                producto: it.producto || "",
                litros: it.litros != null ? String(it.litros) : "",
              })),
          descargas:
            esDescarga && descargasMapped.length === 0
              ? [crearItemMovimientoVacio()]
              : descargasMapped,
        };
      });

      setIntermedias(intermediasArmadas);

      setLlegada({
        ubicacion_id: ultimo.ubicacion_id ? String(ultimo.ubicacion_id) : "",
        observaciones: ultimo.observaciones || "",
        mostrarObservacion: Boolean(ultimo.observaciones),
      });
    } else {
      setSalida({
        ubicacion_id: "",
        observaciones: "",
        mostrarObservacion: false,
        cargas: [],
      });
      setSalidaVisitada(false);
      setModalOtraSalidaOpen(false);
      setIntermedias([]);
      setLlegada({
        ubicacion_id: "",
        observaciones: "",
        mostrarObservacion: false,
      });
    }

    setPuntoAbierto(null);
    setRutasPorTramo({});
    setEditandoKmTotales(false);
    setKmZonaFriaManual(
      viaje.km_zona_fria != null ? Number(viaje.km_zona_fria) : null,
    );
    setPago({
      tipo_cobro: normalizarTipoCobro(viaje.tipo_cobro),
      precio_km_ruta:
        viaje.precio_km_ruta != null
          ? String(viaje.precio_km_ruta)
          : PRECIOS_DEFAULT.precio_km_ruta,
      precio_km_zona_fria:
        viaje.precio_km_zona_fria != null
          ? String(viaje.precio_km_zona_fria)
          : PRECIOS_DEFAULT.precio_km_zona_fria,
      precio_litro:
        viaje.precio_litro != null
          ? String(viaje.precio_litro)
          : PRECIOS_DEFAULT.precio_litro,
      precio_metro_cubico:
        viaje.precio_metro_cubico != null
          ? String(viaje.precio_metro_cubico)
          : PRECIOS_DEFAULT.precio_metro_cubico,
      iva_porcentaje: IVA_PORCENTAJE_DEFAULT,
    });
    setResumenPendiente(null);
    setVistaFormulario(true);
  };

  const handleSeleccionarPunto = (num) => {
    if (Number(num) === 1) {
      setSalidaVisitada(true);
      if (puedeCargarEnSalida) {
        setSalida((prev) => ({
          ...prev,
          cargas:
            prev.cargas && prev.cargas.length > 0
              ? prev.cargas
              : [crearItemMovimientoVacio()],
        }));
      }
    }
    setPuntoAbierto((prev) => (Number(prev) === Number(num) ? null : num));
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

  const handleCambioUbicacionSalida = (valor) => {
    if (valor === "OTRA") {
      setModalOtraSalidaOpen(true);
      return;
    }

    const permiteCarga = esUbicacionPropiaEmpresa(valor);
    setSalida((prev) => ({
      ...prev,
      ubicacion_id: valor,
      cargas: permiteCarga ? prev.cargas : [],
    }));
  };

  const handleNuevaUbicacionSalidaGuardada = async (ubicacionCreada) => {
    if (ubicacionCreada?.id) {
      const nuevaConFlag = { ...ubicacionCreada, es_eventual: true };
      setUbicaciones((prev) => {
        const existe = prev.some(
          (u) => Number(u.id) === Number(ubicacionCreada.id),
        );
        return existe
          ? prev.map((u) =>
              Number(u.id) === Number(ubicacionCreada.id) ? nuevaConFlag : u,
            )
          : [...prev, nuevaConFlag];
      });
      setSalida((prev) => ({
        ...prev,
        ubicacion_id: String(ubicacionCreada.id),
        cargas: [],
      }));
    }
    setModalOtraSalidaOpen(false);
  };

  const handleAgregarCargaSalida = () => {
    if (!puedeCargarEnSalida) return;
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

  const handleAgregarParadaDescarga = () => {
    const candidato = productosCargadosLista.find(
      (prod) => (mapaDisponiblePorProducto.get(prod) || 0) > 0,
    );
    const prodInicial = candidato || productosCargadosLista[0] || "";
    const dispInicial = prodInicial
      ? mapaDisponiblePorProducto.get(prodInicial) || ""
      : "";

    const nuevaDescarga = {
      ...crearParadaDescargaVacia(),
      descargas: [crearItemMovimientoVacio(prodInicial, dispInicial)],
    };
    const listaActual = [...intermediasEfectivas, nuevaDescarga];
    setIntermedias(listaActual);
    setPuntoAbierto(listaActual.length + 1);
  };

  const handleQuitarIntermedia = (idx) => {
    const actualizada = intermediasEfectivas.filter((_, i) => i !== idx);
    setIntermedias(actualizada);
    setPuntoAbierto(null);
  };

  const handleActualizarIntermedia = (idx, campo, valor) => {
    setIntermedias((prev) => {
      const base =
        esSoloSalidaConCargaAutomatica && !prev.some((p) => p.esCargaAutomatica)
          ? [crearParadaCargaAutomaticaVacia(), ...prev]
          : prev;
      return base.map((p, i) => (i === idx ? { ...p, [campo]: valor } : p));
    });
  };

  const handleAgregarCargaIntermedia = (pIdx) => {
    const parada = intermediasEfectivas[pIdx];
    if (!esUbicacionPropiaEmpresa(parada?.ubicacion_id)) return;
    setIntermedias(
      intermediasEfectivas.map((p, i) =>
        i === pIdx
          ? { ...p, cargas: [...(p.cargas || []), crearItemMovimientoVacio()] }
          : p,
      ),
    );
  };

  const handleActualizarCargaIntermedia = (pIdx, cIdx, campo, valor) => {
    setIntermedias(
      intermediasEfectivas.map((p, i) => {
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
    setIntermedias(
      intermediasEfectivas.map((p, i) => {
        if (i !== pIdx) return p;
        return {
          ...p,
          cargas: (p.cargas || []).filter((_, ii) => ii !== cIdx),
        };
      }),
    );
  };

  const handleAgregarDescargaIntermedia = (pIdx) => {
    const candidato = productosCargadosLista.find(
      (prod) => (mapaDisponiblePorProducto.get(prod) || 0) > 0,
    );
    const prodInicial = candidato || productosCargadosLista[0] || "";
    const dispInicial = prodInicial
      ? mapaDisponiblePorProducto.get(prodInicial) || 0
      : "";

    setIntermedias(
      intermediasEfectivas.map((p, i) =>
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
    setIntermedias(
      intermediasEfectivas.map((p, i) => {
        if (i !== pIdx) return p;

        const actualizada = (p.descargas || []).map((d, ii) => {
          if (ii !== dIdx) return d;
          if (campo === "producto") {
            const prodUpper = String(valor || "").toUpperCase();
            const totalProd = mapaCargadoPorProducto.get(prodUpper) || 0;
            let usadoEnOtros = 0;
            intermediasEfectivas.forEach((pp, ip) => {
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
            intermediasEfectivas.forEach((pp, ip) => {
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
    setIntermedias(
      intermediasEfectivas.map((p, i) => {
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

    if (!form.fecha_inicio_viaje || !form.chofer_id || !form.camion_id) {
      setErrorForm("Completá fecha de inicio, chofer y camión");
      return;
    }

    if (!salida.ubicacion_id || !llegada.ubicacion_id) {
      setErrorForm("Seleccioná la ubicación de salida y la de llegada");
      return;
    }

    const intermediasValidas = intermediasEfectivas.filter(
      (p) => p.ubicacion_id,
    );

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

    const secuenciaFinal = [
      {
        rol: "SALIDA",
        tipo_parada: tieneCargaEnSalida ? "SALIDA_CARGA" : "SOLO_SALIDA",
        ubicacion_id: Number(salida.ubicacion_id),
        numero_remito: null,
        observaciones: salida.observaciones || null,
        cargas: puedeCargarEnSalida ? salida.cargas || [] : [],
        descargas: [],
      },
      ...intermediasValidas.map((p) => {
        const esCarga = Boolean(p.esCargaAutomatica);
        const tieneDescargas = (p.descargas || []).some(
          (d) => String(d.producto || "").trim() && Number(d.litros || 0) > 0,
        );

        return {
          rol: "INTERMEDIA",
          tipo_parada: esCarga ? "CARGA" : "DESCARGA",
          ubicacion_id: Number(p.ubicacion_id),
          numero_remito:
            !esCarga && tieneDescargas ? p.numero_remito || null : null,
          observaciones: p.observaciones || null,
          cargas: esCarga ? p.cargas || [] : [],
          descargas: !esCarga ? p.descargas || [] : [],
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
          (c) =>
            PRODUCTOS_VALIDOS.includes(
              String(c.producto || "")
                .trim()
                .toUpperCase(),
            ) && Number(c.litros || 0) > 0,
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
      fecha_inicio_viaje: form.fecha_inicio_viaje,
      fecha_fin_viaje: form.fecha_fin_viaje || null,
      numero_orden: form.numero_orden || null,
      observaciones: form.observaciones || null,
      estado: editandoId ? form.estado || "PROGRAMADO" : "PROGRAMADO",
      cliente_id: form.cliente_id ? Number(form.cliente_id) : null,
      camion_id: Number(form.camion_id),
      chofer_id: Number(form.chofer_id),
      kilometros_totales: kmTotalesFinales,
      km_zona_fria: kmZonaFriaFinales,
      km_ruta_general: kmRutaGeneralFinales,
      total_litros: totalLitrosCargados,
      total_metros_cubicos: totalMetrosCubicos,
      tipo_cobro: pago.tipo_cobro,
      precio_km_ruta:
        pago.precio_km_ruta !== "" ? Number(pago.precio_km_ruta) : null,
      precio_km_zona_fria:
        pago.precio_km_zona_fria !== ""
          ? Number(pago.precio_km_zona_fria)
          : null,
      precio_litro: pago.precio_litro !== "" ? Number(pago.precio_litro) : null,
      precio_metro_cubico:
        pago.precio_metro_cubico !== ""
          ? Number(pago.precio_metro_cubico)
          : null,
      importe_estimado: importeEstimadoViaje,
      iva_porcentaje: ivaPorcentaje,
      iva_monto: ivaMontoViaje,
      crear_prefactura: Boolean(form.cliente_id),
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
        observaciones: r.observaciones || "",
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
        kmTotales: kmTotalesFinales,
        kmZonaFria: kmZonaFriaFinales,
        kmRutaGeneral: kmRutaGeneralFinales,
        totalLitros: totalLitrosCargados,
        totalMetrosCubicos,
        importeEstimado: importeEstimadoViaje,
        ivaPorcentaje,
        ivaMonto: ivaMontoViaje,
        totalConIva: totalConIvaViaje,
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

      cerrarFormularioViaje();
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

  const abrirModalPuntoEnProceso = (viaje, parada, idx) => {
    const tipo = String(parada.tipo_parada || "").toUpperCase();
    const esDescarga = tipo === "DESCARGA";

    setModalPuntoEnProceso({
      viajeId: viaje.id,
      paradaId: parada.id,
      numero: idx + 1,
      titulo: parada.ubicacion_nombre || `Ubicación #${parada.ubicacion_id}`,
      esDescarga,
      observaciones: parada.observaciones || "",
      numero_remito: parada.numero_remito || "",
      errorModal: "",
    });
  };

  const handleGuardarModalPuntoEnProceso = async (e) => {
    e.preventDefault();
    if (!modalPuntoEnProceso) return;

    setGuardandoModalPunto(true);
    setModalPuntoEnProceso((prev) => ({ ...prev, errorModal: "" }));

    try {
      const obsLimpia = String(modalPuntoEnProceso.observaciones || "").trim();
      const remitoLimpio = String(
        modalPuntoEnProceso.numero_remito || "",
      ).trim();

      const payload = {
        observaciones: obsLimpia || null,
        ...(modalPuntoEnProceso.esDescarga
          ? { numero_remito: remitoLimpio || null }
          : {}),
      };

      const actualizada = await apiRequest(
        `/viajes/${modalPuntoEnProceso.viajeId}/recorrido/${modalPuntoEnProceso.paradaId}`,
        {
          method: "PUT",
          body: JSON.stringify(payload),
        },
      );

      setViajes((prev) =>
        prev.map((v) => {
          if (Number(v.id) !== Number(modalPuntoEnProceso.viajeId)) return v;
          return {
            ...v,
            recorrido: (v.recorrido || []).map((r) =>
              Number(r.id) === Number(modalPuntoEnProceso.paradaId)
                ? {
                    ...r,
                    observaciones:
                      actualizada && "observaciones" in actualizada
                        ? actualizada.observaciones
                        : payload.observaciones,
                    ...(modalPuntoEnProceso.esDescarga
                      ? {
                          numero_remito:
                            actualizada && "numero_remito" in actualizada
                              ? actualizada.numero_remito
                              : payload.numero_remito,
                        }
                      : {}),
                  }
                : r,
            ),
          };
        }),
      );

      setModalPuntoEnProceso(null);
    } catch (err) {
      setModalPuntoEnProceso((prev) => ({
        ...prev,
        errorModal: err.message || "No se pudieron guardar los datos del punto",
      }));
    } finally {
      setGuardandoModalPunto(false);
    }
  };

  if (vistaFormulario) {
    const puntoDetalle =
      puntoAbierto != null
        ? puntosSecuencia.find((p) => Number(p.numero) === Number(puntoAbierto))
        : null;

    const puntoLlegada = puntosSecuencia[puntosSecuencia.length - 1];
    const puntosIntermediosSecuencia = puntosSecuencia.slice(1, -1);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-3xl border border-slate-200 px-5 py-4 shadow-xs">
          <div className="flex items-center gap-2.5">
            <Route className="w-5 h-5 text-sky-700" />
            <h1 className="text-xl sm:text-2xl font-bold text-slate-800">
              {editandoId ? `Editar viaje #${editandoId}` : "Nuevo viaje"}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={cerrarFormularioViaje}
              className="neuro-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Atrás
            </button>

            <button
              type="submit"
              form="form-viaje-completo"
              disabled={guardando}
              className="neuro-btn-add inline-flex items-center gap-2 px-5 py-2 rounded-2xl text-xs sm:text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {guardando ? "Guardando..." : "Guardar viaje"}
            </button>
          </div>
        </div>

        <form
          id="form-viaje-completo"
          noValidate
          onSubmit={handlePrepararResumen}
          className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-6"
        >
          {errorForm && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs sm:text-sm font-semibold text-rose-700">
              {errorForm}
            </div>
          )}

          {/* 5 campos en el mismo renglón en xl, orden: Fecha -> Cliente -> Orden -> Chofer -> Camión */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Fecha de inicio *
              </label>
              <input
                type="date"
                value={form.fecha_inicio_viaje}
                onChange={(e) =>
                  setForm({ ...form, fecha_inicio_viaje: e.target.value })
                }
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Cliente
              </label>
              <select
                value={form.cliente_id}
                onChange={(e) =>
                  setForm({ ...form, cliente_id: e.target.value })
                }
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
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
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Orden Nº
              </label>
              <input
                type="text"
                value={form.numero_orden}
                onChange={(e) =>
                  setForm({ ...form, numero_orden: e.target.value })
                }
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Chofer *
              </label>
              <select
                value={form.chofer_id}
                onChange={(e) => handleChoferChange(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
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
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Camión *
              </label>
              <select
                value={form.camion_id}
                onChange={(e) =>
                  setForm({ ...form, camion_id: e.target.value })
                }
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="">Seleccionar...</option>
                {camiones.map((cm) => (
                  <option key={cm.id} value={cm.id}>
                    {cm.patente} {cm.marca_modelo ? `· ${cm.marca_modelo}` : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {editandoId && (
            <div className="max-w-xs">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Estado
              </label>
              <select
                value={form.estado}
                onChange={(e) => setForm({ ...form, estado: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs bg-white"
              >
                {ESTADOS_VIAJE.map((st) => (
                  <option key={st} value={st}>
                    {st.replace("_", " ")}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Recorrido horizontal + Desplegable + Botón Agregar parada */}
          <div className="space-y-4 rounded-2xl bg-slate-50/70 border border-slate-200 p-4">
            <div>
              <h2 className="text-sm font-bold text-slate-800">
                Recorrido de viaje ({puntosSecuencia.length} puntos)
              </h2>
              <p className="text-[11px] text-slate-500">
                Tocá un punto para desplegar su formulario y confirmá con OK.
              </p>
            </div>

            <TimelineHorizontalRecorrido
              pasos={pasosTimelineForm}
              tramos={tramosConRuta}
              puntoSeleccionado={puntoAbierto}
              onSeleccionarPunto={handleSeleccionarPunto}
            />

            {/* Desplegable Salida (#1) */}
            {puntoDetalle?.rol === "SALIDA" && (
              <div className="p-4 rounded-2xl bg-amber-50/85 border-2 border-amber-300 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wide text-amber-900">
                    Punto #1 · Salida
                  </span>
                  <div className="flex items-center gap-2">
                    {!salida.mostrarObservacion && !salida.observaciones && (
                      <button
                        type="button"
                        onClick={() =>
                          setSalida((prev) => ({
                            ...prev,
                            mostrarObservacion: true,
                          }))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white border border-amber-300 text-amber-900 hover:bg-amber-100/70 text-[11px] font-semibold cursor-pointer"
                      >
                        <MessageSquarePlus className="w-3 h-3" />
                        Agregar observación
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPuntoAbierto(null)}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      OK
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-amber-900 mb-0.5">
                      Ubicación de salida *
                    </label>
                    <select
                      value={salida.ubicacion_id}
                      onChange={(e) =>
                        handleCambioUbicacionSalida(e.target.value)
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
                      {ubicacionSalidaEfectiva?.es_eventual && (
                        <option value={ubicacionSalidaEfectiva.id}>
                          {ubicacionSalidaEfectiva.nombre} (eventual)
                        </option>
                      )}
                      <option value="OTRA">Otra ubicación...</option>
                    </select>
                  </div>

                  {(salida.mostrarObservacion || salida.observaciones) && (
                    <div>
                      <div className="flex items-center justify-between mb-0.5">
                        <label className="block text-[11px] font-semibold text-amber-900">
                          Observación
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setSalida((prev) => ({
                              ...prev,
                              observaciones: "",
                              mostrarObservacion: false,
                            }))
                          }
                          className="text-[10px] text-amber-800 hover:underline cursor-pointer"
                        >
                          Ocultar
                        </button>
                      </div>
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
                  )}
                </div>

                {puedeCargarEnSalida && (
                  <div className="pt-2 border-t border-amber-200/90 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-amber-950 flex items-center gap-1">
                        <ArrowUpCircle className="w-3.5 h-3.5 text-amber-700" />
                        Carga ({salida.cargas?.length || 0})
                      </span>
                      <button
                        type="button"
                        onClick={handleAgregarCargaSalida}
                        className="text-xs font-semibold text-amber-900 hover:text-amber-950 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Agregar carga
                      </button>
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
                          <select
                            value={cg.producto}
                            onChange={(e) =>
                              handleActualizarCargaSalida(
                                cIdx,
                                "producto",
                                e.target.value,
                              )
                            }
                            className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs"
                          >
                            <option value="">Seleccionar producto...</option>
                            {PRODUCTOS_VALIDOS.map((prod) => (
                              <option key={prod} value={prod}>
                                {prod}
                              </option>
                            ))}
                          </select>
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
            )}

            {/* Desplegable Parada intermedia */}
            {puntoDetalle?.rol === "INTERMEDIA" &&
              (() => {
                const idx = puntoDetalle.intermediaIdx;
                const p = intermediasEfectivas[idx];
                if (!p) return null;

                const esCarga = Boolean(p.esCargaAutomatica);
                const tieneDescargas = (p.descargas || []).length > 0;

                const ubicacionesYaOcupadasAntes = new Set(
                  [
                    salida.ubicacion_id,
                    ...intermediasEfectivas
                      .slice(0, idx)
                      .map((item) => item.ubicacion_id),
                  ]
                    .filter(Boolean)
                    .map((id) => String(id)),
                );

                const baseUbicaciones = esCarga
                  ? ubicacionesEmpresa
                  : estacionesDelCliente;

                const opcionesUbicacionParada = baseUbicaciones.filter(
                  (u) =>
                    !ubicacionesYaOcupadasAntes.has(String(u.id)) ||
                    String(u.id) === String(p.ubicacion_id),
                );

                const mostrarAgregarCargaParada =
                  esCarga && esUbicacionPropiaEmpresa(p.ubicacion_id);

                const mostrarAgregarDescargaParada =
                  !esCarga &&
                  hayCargaValidaRegistrada &&
                  esEstacionDeCliente(p.ubicacion_id);

                const contenedorClase = esCarga
                  ? "p-4 rounded-2xl bg-amber-50/85 border-2 border-amber-300 space-y-3"
                  : "p-4 rounded-2xl bg-emerald-50/80 border-2 border-emerald-400 space-y-3";

                return (
                  <div className={contenedorClase}>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-extrabold uppercase tracking-wide ${
                          esCarga ? "text-amber-900" : "text-emerald-900"
                        }`}
                      >
                        Punto #{puntoDetalle.numero} ·{" "}
                        {esCarga ? "Carga" : "Descarga"}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {!p.mostrarObservacion && !p.observaciones && (
                          <button
                            type="button"
                            onClick={() =>
                              handleActualizarIntermedia(
                                idx,
                                "mostrarObservacion",
                                true,
                              )
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white border text-[11px] font-semibold cursor-pointer ${
                              esCarga
                                ? "border-amber-300 text-amber-900 hover:bg-amber-100/70"
                                : "border-emerald-300 text-emerald-900 hover:bg-emerald-100/70"
                            }`}
                          >
                            <MessageSquarePlus className="w-3 h-3" />
                            Agregar observación
                          </button>
                        )}
                        {!esCarga && (
                          <button
                            type="button"
                            onClick={() => handleQuitarIntermedia(idx)}
                            className="p-1 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setPuntoAbierto(null)}
                          className={`inline-flex items-center gap-1 px-3 py-1 rounded-xl text-white text-xs font-bold cursor-pointer ${
                            esCarga
                              ? "bg-amber-600 hover:bg-amber-700"
                              : "bg-emerald-600 hover:bg-emerald-700"
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          OK
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label
                          className={`block text-[11px] font-semibold mb-0.5 ${
                            esCarga ? "text-amber-900" : "text-emerald-900"
                          }`}
                        >
                          Ubicación *
                        </label>
                        <select
                          value={p.ubicacion_id}
                          onChange={(e) =>
                            handleActualizarIntermedia(
                              idx,
                              "ubicacion_id",
                              e.target.value,
                            )
                          }
                          className={`w-full px-3 py-2 rounded-2xl bg-white border text-xs sm:text-sm ${
                            esCarga ? "border-amber-300" : "border-emerald-300"
                          }`}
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

                      {(p.mostrarObservacion || p.observaciones) && (
                        <div>
                          <div className="flex items-center justify-between mb-0.5">
                            <label
                              className={`block text-[11px] font-semibold ${
                                esCarga ? "text-amber-900" : "text-emerald-900"
                              }`}
                            >
                              Observación
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                handleActualizarIntermedia(
                                  idx,
                                  "observaciones",
                                  "",
                                );
                                handleActualizarIntermedia(
                                  idx,
                                  "mostrarObservacion",
                                  false,
                                );
                              }}
                              className="text-[10px] text-slate-600 hover:underline cursor-pointer"
                            >
                              Ocultar
                            </button>
                          </div>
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
                      )}
                    </div>

                    {esCarga &&
                      (mostrarAgregarCargaParada ||
                        (p.cargas || []).length > 0) && (
                        <div className="pt-2 border-t border-amber-200/90 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold uppercase tracking-wide text-amber-950 flex items-center gap-1">
                              <ArrowUpCircle className="w-3.5 h-3.5 text-amber-700" />
                              Carga ({p.cargas?.length || 0})
                            </span>
                            {mostrarAgregarCargaParada && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleAgregarCargaIntermedia(idx)
                                }
                                className="text-xs font-semibold text-amber-900 hover:text-amber-950 inline-flex items-center gap-1 cursor-pointer"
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
                                <select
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
                                >
                                  <option value="">
                                    Seleccionar producto...
                                  </option>
                                  {PRODUCTOS_VALIDOS.map((prod) => (
                                    <option key={prod} value={prod}>
                                      {prod}
                                    </option>
                                  ))}
                                </select>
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

                    {!esCarga && (
                      <div className="pt-2 border-t border-emerald-200/90 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold uppercase tracking-wide text-emerald-950 flex items-center gap-1">
                            <ArrowDownCircle className="w-3.5 h-3.5 text-emerald-700" />
                            Descarga ({p.descargas?.length || 0})
                          </span>
                          <button
                            type="button"
                            disabled={!mostrarAgregarDescargaParada}
                            onClick={() => handleAgregarDescargaIntermedia(idx)}
                            className="text-xs font-semibold text-emerald-800 hover:text-emerald-950 disabled:opacity-45 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Agregar descarga
                          </button>
                        </div>

                        {tieneDescargas && (
                          <div className="space-y-2">
                            <div className="max-w-xs">
                              <label className="block text-[10px] font-semibold text-emerald-900 mb-0.5">
                                Número de remito (opcional)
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
              })()}

            {/* Desplegable Llegada */}
            {puntoDetalle?.rol === "LLEGADA" && (
              <div className="p-4 rounded-2xl bg-violet-50/85 border-2 border-violet-300 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wide text-violet-900">
                    Punto #{puntoLlegada?.numero} · Llegada
                  </span>
                  <div className="flex items-center gap-2">
                    {!llegada.mostrarObservacion && !llegada.observaciones && (
                      <button
                        type="button"
                        onClick={() =>
                          setLlegada((prev) => ({
                            ...prev,
                            mostrarObservacion: true,
                          }))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white border border-violet-300 text-violet-900 hover:bg-violet-100/70 text-[11px] font-semibold cursor-pointer"
                      >
                        <MessageSquarePlus className="w-3 h-3" />
                        Agregar observación
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPuntoAbierto(null)}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      OK
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-violet-900 mb-0.5">
                      Ubicación de llegada (propia) *
                    </label>
                    <select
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
                      {ubicacionesEmpresa.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.nombre}
                          {u.direccion ? ` · ${u.direccion}` : ""}
                          {u.localidad ? ` (${u.localidad})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  {(llegada.mostrarObservacion || llegada.observaciones) && (
                    <div>
                      <div className="flex items-center justify-between mb-0.5">
                        <label className="block text-[11px] font-semibold text-violet-900">
                          Observación
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setLlegada((prev) => ({
                              ...prev,
                              observaciones: "",
                              mostrarObservacion: false,
                            }))
                          }
                          className="text-[10px] text-violet-800 hover:underline cursor-pointer"
                        >
                          Ocultar
                        </button>
                      </div>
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
                  )}
                </div>
              </div>
            )}

            {/* Botón Agregar parada */}
            <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">
                {puntosIntermediosSecuencia.length > 0
                  ? `${puntosIntermediosSecuencia.length} parada(s)`
                  : "Salida y Llegada"}
              </span>

              <button
                type="button"
                onClick={handleAgregarParadaDescarga}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-2xl text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar parada
              </button>
            </div>
          </div>

          {/* Mapa y tramos en vertical */}
          <div className="space-y-4 pt-2 border-t border-slate-200">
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

            <div className="flex flex-col gap-2.5">
              {tramosConRuta.map((tr) => {
                const origenNombre =
                  tr.origen.ubicacion?.nombre || tr.origen.etiqueta;
                const destinoNombre =
                  tr.destino.ubicacion?.nombre || tr.destino.etiqueta;

                return (
                  <div
                    key={tr.numero}
                    className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-slate-800">
                        <span className="font-extrabold text-sky-700">
                          Desde
                        </span>
                        <span className="font-bold">{origenNombre}</span>
                        <span className="font-extrabold text-sky-700 ml-1">
                          Hasta
                        </span>
                        <span className="font-bold">{destinoNombre}</span>
                      </div>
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
                              {op.etiqueta}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Totales de KM (Total + Zona Fría + Ruta General) y Carga */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 font-bold text-slate-900">
                  <span>KM TOTALES:</span>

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
                      <span className="font-mono text-sky-800 text-sm">
                        {kmTotalesFinales} km
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setForm((prev) => ({
                            ...prev,
                            kilometros_totales: String(sumaKmTramos),
                          }));
                          setEditandoKmTotales(true);
                        }}
                        className="px-2.5 py-1 rounded-xl bg-white border border-slate-200 text-[11px] font-semibold text-sky-800 hover:bg-sky-50 cursor-pointer"
                      >
                        Modificar
                      </button>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-1 rounded-xl bg-cyan-50 border border-cyan-200 text-cyan-950 font-semibold">
                    KM Zona Fría:{" "}
                    <strong className="font-mono">
                      {kmZonaFriaFinales} km
                    </strong>
                  </span>
                  <span className="px-2.5 py-1 rounded-xl bg-white border border-slate-200 text-slate-800 font-semibold">
                    KM Ruta General:{" "}
                    <strong className="font-mono">
                      {kmRutaGeneralFinales} km
                    </strong>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/80">
                <div className="flex items-center gap-2">
                  <label className="font-semibold text-cyan-900">
                    Ajustar KM Zona Fría (sur Río Colorado):
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max={kmTotalesFinales}
                    value={
                      kmZonaFriaManual !== null
                        ? kmZonaFriaManual
                        : sumaKmZonaFriaTramos
                    }
                    onChange={(e) =>
                      setKmZonaFriaManual(
                        e.target.value === "" ? null : e.target.value,
                      )
                    }
                    className="w-24 px-2.5 py-1 rounded-xl bg-white border border-cyan-300 text-xs font-mono text-right"
                  />
                  {kmZonaFriaManual !== null && (
                    <button
                      type="button"
                      onClick={() => setKmZonaFriaManual(null)}
                      title="Restablecer cálculo automático"
                      className="p-1 rounded-lg text-slate-600 hover:bg-slate-200/70 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-slate-900 mr-1">
                    TOTAL DE CARGA:
                  </span>
                  {resumenCargaTotal.length === 0 ? (
                    <span className="text-slate-500">Sin carga</span>
                  ) : (
                    resumenCargaTotal.map((item) => (
                      <span
                        key={item.producto}
                        className="px-2.5 py-0.5 rounded-xl bg-white border border-sky-200 font-bold text-slate-800"
                      >
                        {item.total} L · {item.producto}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Bloque de Pago / Costo del viaje (debajo de todo) */}
          <div className="space-y-4 pt-4 border-t border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-emerald-700" />
                <h2 className="text-sm font-bold text-slate-800">
                  Pago y cálculo del viaje
                </h2>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <label className="font-semibold text-slate-600">
                  Tipo de cobro:
                </label>
                <select
                  value={pago.tipo_cobro}
                  onChange={(e) =>
                    setPago((prev) => ({ ...prev, tipo_cobro: e.target.value }))
                  }
                  className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-800"
                >
                  <option value="KILOMETRO">Por kilómetro</option>
                  <option value="LITRO">Por litro</option>
                  <option value="METRO_CUBICO">Por metro cúbico</option>
                </select>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-emerald-50/45 border border-emerald-200/90 space-y-4 text-xs">
              <div className="flex flex-wrap items-center gap-3 text-slate-700">
                <span>
                  Litros trasladados:{" "}
                  <strong className="font-mono text-slate-900">
                    {totalLitrosCargados} L
                  </strong>
                </span>
                <span>·</span>
                <span>
                  Metros cúbicos calculados:{" "}
                  <strong className="font-mono text-slate-900">
                    {totalMetrosCubicos} m³
                  </strong>
                </span>
                {clienteSeleccionado && (
                  <>
                    <span>·</span>
                    <span>
                      Cliente:{" "}
                      <strong className="text-slate-900">
                        {clienteSeleccionado.nombre}
                      </strong>
                    </span>
                  </>
                )}
              </div>

              {pago.tipo_cobro === "KILOMETRO" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Precio por KM Ruta General ({kmRutaGeneralFinales} km)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={pago.precio_km_ruta}
                      onChange={(e) =>
                        setPago((prev) => ({
                          ...prev,
                          precio_km_ruta: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-2xl bg-white border border-slate-200 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-cyan-950 mb-1">
                      Precio por KM Zona Fría ({kmZonaFriaFinales} km)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={pago.precio_km_zona_fria}
                      onChange={(e) =>
                        setPago((prev) => ({
                          ...prev,
                          precio_km_zona_fria: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-2xl bg-white border border-cyan-300 text-sm"
                    />
                  </div>
                </div>
              )}

              {pago.tipo_cobro === "LITRO" && (
                <div className="max-w-sm">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Precio por litro ({totalLitrosCargados} L)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={pago.precio_litro}
                    onChange={(e) =>
                      setPago((prev) => ({
                        ...prev,
                        precio_litro: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl bg-white border border-slate-200 text-sm"
                  />
                </div>
              )}

              {pago.tipo_cobro === "METRO_CUBICO" && (
                <div className="max-w-sm">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Precio por metro cúbico ({totalMetrosCubicos} m³)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={pago.precio_metro_cubico}
                    onChange={(e) =>
                      setPago((prev) => ({
                        ...prev,
                        precio_metro_cubico: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl bg-white border border-slate-200 text-sm"
                  />
                </div>
              )}

              <div className="pt-3 border-t border-emerald-200/80 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-700">
                  <span className="font-semibold">Subtotal neto estimado:</span>
                  <span className="font-mono font-bold text-slate-900">
                    {formatearMoneda(importeEstimadoViaje)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-700">
                  <span className="font-semibold">IVA ({ivaPorcentaje}%):</span>
                  <span className="font-mono font-bold text-slate-900">
                    {formatearMoneda(ivaMontoViaje)}
                  </span>
                </div>
                <div className="flex items-center justify-between pt-1.5 border-t border-emerald-200/60">
                  <span className="font-bold text-slate-800">
                    TOTAL ESTIMADO CON IVA:
                  </span>
                  <span className="text-base sm:text-lg font-extrabold text-emerald-800 font-mono">
                    {formatearMoneda(totalConIvaViaje)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </form>

        {/* Modal de ubicación eventual para opción "Otra" en salida */}
        <NuevaUbicacionModal
          key={`otra-salida-${editandoId || "nuevo"}`}
          open={modalOtraSalidaOpen}
          onClose={() => setModalOtraSalidaOpen(false)}
          defaultTipo="PROPIA"
          esEventual={true}
          ocultarTipo={true}
          ocultarCategoria={true}
          tituloPersonalizado="Nueva ubicación de salida (eventual)"
          onSaved={handleNuevaUbicacionSalidaGuardada}
        />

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
                  <span className="text-slate-500 block">KM Totales</span>
                  <strong className="font-mono text-sky-800">
                    {resumenPendiente.cabecera.kmTotales} km (Fría:{" "}
                    {resumenPendiente.cabecera.kmZonaFria} · Ruta:{" "}
                    {resumenPendiente.cabecera.kmRutaGeneral})
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">
                    Total estimado (Neto + IVA{" "}
                    {resumenPendiente.cabecera.ivaPorcentaje}%)
                  </span>
                  <strong className="font-mono text-emerald-800">
                    {formatearMoneda(resumenPendiente.cabecera.totalConIva)}
                  </strong>
                  <span className="block text-[10px] text-slate-500 font-mono">
                    Neto:{" "}
                    {formatearMoneda(resumenPendiente.cabecera.importeEstimado)}{" "}
                    · IVA: {formatearMoneda(resumenPendiente.cabecera.ivaMonto)}
                  </span>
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
    <div className="p-4 sm:p-6 space-y-6">
      {/* Encabezado renovado con identidad esmeralda / verde bosque */}
      <section className="rounded-3xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50 via-teal-50/70 to-emerald-50/60 p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-600/15 text-emerald-950 text-xs font-semibold">
              <Compass className="w-3.5 h-3.5" />
              Operación y logística
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
              Viajes
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {["TODOS", ...ESTADOS_VIAJE].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFiltroEstado(st)}
                className={`px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                  filtroEstado === st
                    ? "bg-emerald-700 text-white shadow-sm hover:bg-emerald-800"
                    : "neuro-btn text-slate-700 hover:text-emerald-950"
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
      </section>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Cargando viajes...</p>
      ) : viajesOrdenados.length === 0 ? (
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
          {viajesOrdenados.map((v) => {
            const resumenProductos = agruparProductos(v.cargas);
            const esProgramado = v.estado === "PROGRAMADO";
            const esEnProceso = v.estado === "EN_PROCESO";
            const estiloTarjeta =
              ESTILO_TARJETA_VIAJE[v.estado] ||
              "bg-white border-slate-200 hover:border-slate-300 hover:shadow-md";

            const fechaTexto = v.fecha_fin_viaje
              ? `${formatearFecha(v.fecha_inicio_viaje)} → ${formatearFecha(v.fecha_fin_viaje)}`
              : formatearFecha(v.fecha_inicio_viaje);

            const tituloPrincipal = v.cliente_nombre
              ? `${fechaTexto} · ${v.cliente_nombre}`
              : fechaTexto;

            const choferTexto = v.chofer_nombre
              ? `${v.chofer_nombre} ${v.chofer_apellido || ""}`.trim()
              : `Chofer #${v.chofer_id}`;

            const camionTexto = v.camion_patente || `Camión #${v.camion_id}`;

            return (
              <div
                key={v.id}
                className={`rounded-3xl border-2 shadow-xs p-5 space-y-3 transition-all duration-150 ${estiloTarjeta}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
                        {tituloPrincipal}
                      </h2>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                          BADGE_ESTADO[v.estado] ||
                          "bg-slate-100 text-slate-700 border-slate-200"
                        }`}
                      >
                        {String(v.estado || "").replace("_", " ")}
                      </span>
                      <span className="text-xs font-semibold text-sky-800 bg-white/85 border border-sky-200 px-2.5 py-0.5 rounded-full">
                        {Number(v.kilometros_totales || 0)} km
                      </span>
                    </div>

                    <p className="text-xs sm:text-sm font-semibold text-slate-800 flex flex-wrap items-center gap-3">
                      <span>Chofer: {choferTexto}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Truck className="w-3.5 h-3.5 text-sky-700" />
                        Camión: {camionTexto}
                      </span>
                    </p>

                    <p className="text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                      {v.numero_orden && (
                        <span>
                          <strong>Orden Nº:</strong> {v.numero_orden}
                        </span>
                      )}
                      {v.observaciones && (
                        <span>
                          <strong>Obs:</strong> {v.observaciones}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={v.estado}
                      onChange={(e) =>
                        handleCambiarEstado(v.id, e.target.value)
                      }
                      className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-semibold text-slate-800 cursor-pointer"
                    >
                      {ESTADOS_VIAJE.map((st) => (
                        <option key={st} value={st}>
                          {st.replace("_", " ")}
                        </option>
                      ))}
                    </select>

                    {(esProgramado || esEnProceso) && (
                      <button
                        type="button"
                        onClick={() => abrirEditarViaje(v)}
                        className="neuro-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        Editar
                      </button>
                    )}
                  </div>
                </div>

                {resumenProductos.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-600">
                      Combustible:
                    </span>
                    {resumenProductos.map((item) => (
                      <span
                        key={item.producto}
                        className="px-2.5 py-1 rounded-xl bg-white/90 border border-slate-200 text-xs font-semibold text-slate-800"
                      >
                        {item.total} L · {item.producto}
                      </span>
                    ))}
                  </div>
                )}

                <TimelineHorizontalGuardado
                  recorrido={v.recorrido}
                  esEnProceso={esEnProceso}
                  onClickPunto={(parada, idx) =>
                    abrirModalPuntoEnProceso(v, parada, idx)
                  }
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Modal para puntos en viaje EN_PROCESO */}
      {modalPuntoEnProceso && (
        <div
          className="fixed inset-0 z-[9999] bg-slate-900/50 backdrop-blur-2xs flex items-center justify-center p-4"
          onClick={() => !guardandoModalPunto && setModalPuntoEnProceso(null)}
        >
          <form
            onSubmit={handleGuardarModalPuntoEnProceso}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl border border-slate-200 shadow-xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wide text-amber-700 block">
                  Punto #{modalPuntoEnProceso.numero} · En proceso
                </span>
                <h2 className="text-base font-bold text-slate-800">
                  {modalPuntoEnProceso.titulo}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalPuntoEnProceso(null)}
                disabled={guardandoModalPunto}
                className="p-1.5 rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalPuntoEnProceso.errorModal && (
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                {modalPuntoEnProceso.errorModal}
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Observación
                </label>
                <textarea
                  rows={3}
                  value={modalPuntoEnProceso.observaciones}
                  onChange={(e) =>
                    setModalPuntoEnProceso((prev) => ({
                      ...prev,
                      observaciones: e.target.value,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-2xl border border-slate-200 text-sm"
                />
              </div>

              {modalPuntoEnProceso.esDescarga && (
                <div>
                  <label className="block font-semibold text-emerald-900 mb-1">
                    Número de remito
                  </label>
                  <input
                    type="text"
                    value={modalPuntoEnProceso.numero_remito}
                    onChange={(e) =>
                      setModalPuntoEnProceso((prev) => ({
                        ...prev,
                        numero_remito: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-2xl border border-emerald-300 text-sm"
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModalPuntoEnProceso(null)}
                disabled={guardandoModalPunto}
                className="neuro-btn px-4 py-2 rounded-2xl text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={guardandoModalPunto}
                className="neuro-btn-add inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-xs sm:text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {guardandoModalPunto ? "Guardando..." : "Guardar"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
