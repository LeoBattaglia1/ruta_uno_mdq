import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Plus, Search, X } from "lucide-react";

export default function BuscadorProveedor({
  proveedores = [],
  modo = "CATALOGO", // "CATALOGO" | "OTRO"
  proveedorId = "",
  onSelectProveedor,
  onSelectOtro,
  onClear,
  placeholder = "Buscar proveedor o rubro...",
  inputClassName = "",
}) {
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const contenedorRef = useRef(null);

  const proveedoresOrdenados = useMemo(() => {
    return [...proveedores].sort((a, b) =>
      String(a.nombre || "").localeCompare(String(b.nombre || ""), "es", {
        sensitivity: "base",
      }),
    );
  }, [proveedores]);

  const proveedorSeleccionado = useMemo(() => {
    if (modo === "OTRO" || !proveedorId) return null;
    return (
      proveedoresOrdenados.find((p) => String(p.id) === String(proveedorId)) ||
      null
    );
  }, [proveedoresOrdenados, proveedorId, modo]);

  useEffect(() => {
    if (modo === "OTRO") {
      setBusqueda("Otro proveedor...");
    } else if (proveedorSeleccionado) {
      setBusqueda(
        `${proveedorSeleccionado.nombre} (${proveedorSeleccionado.rubro || "OTRO"})`,
      );
    } else {
      setBusqueda("");
    }
  }, [modo, proveedorSeleccionado]);

  useEffect(() => {
    if (!abierto) return;
    const handleClickOutside = (e) => {
      if (contenedorRef.current && !contenedorRef.current.contains(e.target)) {
        setAbierto(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [abierto]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    // Si el texto coincide exactamente con la selección actual, mostrar todos
    const textoActual = proveedorSeleccionado
      ? `${proveedorSeleccionado.nombre} (${proveedorSeleccionado.rubro || "OTRO"})`.toLowerCase()
      : modo === "OTRO"
        ? "otro proveedor..."
        : "";

    if (!q || q === textoActual) return proveedoresOrdenados;

    return proveedoresOrdenados.filter((p) => {
      const nombre = String(p.nombre || "").toLowerCase();
      const rubro = String(p.rubro || "").toLowerCase();
      return nombre.includes(q) || rubro.includes(q);
    });
  }, [proveedoresOrdenados, busqueda, proveedorSeleccionado, modo]);

  const limpiar = () => {
    setBusqueda("");
    if (onClear) onClear();
    setAbierto(true);
  };

  return (
    <div ref={contenedorRef} className="relative w-full">
      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={busqueda}
          onFocus={() => setAbierto(true)}
          onChange={(e) => {
            setBusqueda(e.target.value);
            setAbierto(true);
            if (e.target.value === "" && onClear) {
              onClear();
            }
          }}
          placeholder={placeholder}
          className={`w-full pl-8 pr-14 py-2 rounded-2xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-amber-300 ${inputClassName}`}
        />

        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {(busqueda || proveedorId || modo === "OTRO") && (
            <button
              type="button"
              onClick={limpiar}
              title="Limpiar"
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setAbierto((prev) => !prev)}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${
                abierto ? "rotate-180" : ""
              }`}
            />
          </button>
        </div>
      </div>

      {abierto && (
        <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 overflow-hidden max-h-60 overflow-y-auto divide-y divide-slate-100">
          {filtrados.length === 0 ? (
            <div className="px-3.5 py-2.5 text-xs text-slate-500">
              No se encontraron proveedores para "{busqueda}".
            </div>
          ) : (
            filtrados.map((p) => {
              const seleccionado =
                modo === "CATALOGO" && String(p.id) === String(proveedorId);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onSelectProveedor(String(p.id));
                    setAbierto(false);
                  }}
                  className={`w-full text-left px-3.5 py-2 text-xs sm:text-sm flex items-center justify-between gap-2 hover:bg-amber-50 transition cursor-pointer ${
                    seleccionado ? "bg-amber-50 font-bold text-amber-900" : ""
                  }`}
                >
                  <span className="truncate">{p.nombre}</span>
                  <span className="text-[11px] font-semibold text-slate-500 shrink-0">
                    {p.rubro || "OTRO"}
                  </span>
                </button>
              );
            })
          )}

          {/* Siempre al final */}
          <button
            type="button"
            onClick={() => {
              onSelectOtro();
              setAbierto(false);
            }}
            className="w-full text-left px-3.5 py-2.5 text-xs sm:text-sm font-bold text-amber-800 bg-amber-50/70 hover:bg-amber-100 flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Otro proveedor...
          </button>
        </div>
      )}
    </div>
  );
}
