import { useEffect, useRef } from "react";
import L from "leaflet";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

const COUNTRY_CENTER = [-38.4161, -63.6167];
const COUNTRY_ZOOM = 4;

export const TIPO_ESTILOS = {
  BASE: {
    label: "Base operativa",
    stroke: "#1d4ed8",
    fill: "#3b82f6",
    badge: "bg-blue-100 text-blue-800 border-blue-200",
    dot: "bg-blue-500",
  },
  PLANTA_CARGA: {
    label: "Planta de carga",
    stroke: "#b45309",
    fill: "#f59e0b",
    badge: "bg-amber-100 text-amber-800 border-amber-200",
    dot: "bg-amber-500",
  },
  ESTACION: {
    label: "Estación de servicio",
    stroke: "#047857",
    fill: "#10b981",
    badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
    dot: "bg-emerald-500",
  },
  OTRO: {
    label: "Otro punto",
    stroke: "#6d28d9",
    fill: "#8b5cf6",
    badge: "bg-violet-100 text-violet-800 border-violet-200",
    dot: "bg-violet-500",
  },
};

export function getTipoEstilo(tipo) {
  return TIPO_ESTILOS[tipo] || TIPO_ESTILOS.OTRO;
}

export default function MapaSelector({
  lat,
  lng,
  onSelectCoords,
  onResetView,
  marcadores = [],
  heightClass = "h-72",
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const pinRef = useRef(null);
  const extrasLayerRef = useRef(null);
  const onSelectRef = useRef(onSelectCoords);
  const onResetRef = useRef(onResetView);

  useEffect(() => {
    onSelectRef.current = onSelectCoords;
  }, [onSelectCoords]);

  useEffect(() => {
    onResetRef.current = onResetView;
  }, [onResetView]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const hasCoords = lat !== "" && lat !== null && lng !== "" && lng !== null;
    const initialCenter = hasCoords
      ? [Number(lat), Number(lng)]
      : COUNTRY_CENTER;

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: hasCoords ? 12 : COUNTRY_ZOOM,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 19,
    }).addTo(map);

    // Control para volver a la vista amplia de todo el país
    const ResetCountryControl = L.Control.extend({
      options: { position: "topleft" },
      onAdd() {
        const btn = L.DomUtil.create(
          "button",
          "leaflet-bar leaflet-control bg-white hover:bg-sky-50 text-slate-700 font-bold flex items-center justify-center cursor-pointer",
        );
        btn.type = "button";
        btn.title = "Vista amplia del país";
        btn.setAttribute("aria-label", "Vista amplia del país");
        btn.style.width = "30px";
        btn.style.height = "30px";
        btn.style.lineHeight = "30px";
        btn.style.fontSize = "14px";
        btn.innerHTML = "🌎";

        L.DomEvent.disableClickPropagation(btn);
        L.DomEvent.on(btn, "click", (e) => {
          L.DomEvent.preventDefault(e);
          map.setView(COUNTRY_CENTER, COUNTRY_ZOOM, { animate: true });
          onResetRef.current?.();
        });

        return btn;
      },
    });

    map.addControl(new ResetCountryControl());

    const extrasLayer = L.layerGroup().addTo(map);
    extrasLayerRef.current = extrasLayer;

    if (hasCoords) {
      pinRef.current = L.marker(initialCenter).addTo(map);
    }

    map.on("click", (e) => {
      const clickedLat = Number(e.latlng.lat.toFixed(6));
      const clickedLng = Number(e.latlng.lng.toFixed(6));

      if (!pinRef.current) {
        pinRef.current = L.marker([clickedLat, clickedLng]).addTo(map);
      } else {
        pinRef.current.setLatLng([clickedLat, clickedLng]);
      }

      onSelectRef.current?.(clickedLat, clickedLng);
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      pinRef.current = null;
      extrasLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const hasCoords =
      lat !== "" &&
      lat !== null &&
      lng !== "" &&
      lng !== null &&
      !Number.isNaN(Number(lat)) &&
      !Number.isNaN(Number(lng));

    if (!hasCoords) return;

    const nextLatLng = [Number(lat), Number(lng)];

    if (!pinRef.current) {
      pinRef.current = L.marker(nextLatLng).addTo(map);
    } else {
      pinRef.current.setLatLng(nextLatLng);
    }

    map.setView(nextLatLng, Math.max(map.getZoom(), 12), { animate: true });
  }, [lat, lng]);

  useEffect(() => {
    const map = mapRef.current;
    const layer = extrasLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    marcadores.forEach((item) => {
      if (item.latitud != null && item.longitud != null) {
        const estilo = getTipoEstilo(item.tipo);
        L.circleMarker([Number(item.latitud), Number(item.longitud)], {
          radius: 8,
          color: estilo.stroke,
          weight: 2,
          fillColor: estilo.fill,
          fillOpacity: 0.9,
        })
          .bindPopup(
            `<strong>${item.nombre}</strong><br/><span>${estilo.label}</span>${
              item.localidad ? `<br/>${item.localidad}` : ""
            }`,
          )
          .addTo(layer);
      }
    });
  }, [marcadores]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClass} rounded-2xl overflow-hidden border border-sky-200/90 shadow-inner z-10`}
    />
  );
}
