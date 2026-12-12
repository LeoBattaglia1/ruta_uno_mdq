import { useEffect, useMemo, useRef, useState } from "react";
import {
  Fuel,
  MapPin,
  Plus,
  Search,
  ArrowLeft,
  Phone,
  Mail,
  Truck,
  Receipt,
  Save,
  X,
  Pencil,
  ChevronDown,
  RotateCcw,
  Gauge,
  Box,
} from "lucide-react";
import { apiRequest } from "../api/client";
import NuevaUbicacionModal from "../components/NuevaUbicacionModal";

const EMPTY_CLIENTE = {
  nombre: "",
  razon_social: "",
  cuit: "",
  telefono: "",
  mail: "",
  tipo_cobro: "KILOMETRO",
};

const TIPOS_COBRO = [
  { value: "KILOMETRO", label: "Por kilómetro" },
  { value: "LITRO", label: "Por litro" },
  { value: "METRO_CUBICO", label: "Por metro cúbico" },
];

const ESTILOS_TARJETA_CLIENTE = [
  "bg-gradient-to-br from-sky-50 to-white border-sky-200/90 hover:border-sky-400",
  "bg-gradient-to-br from-indigo-50/80 to-white border-indigo-200/90 hover:border-indigo-400",
  "bg-gradient-to-br from-emerald-50/75 to-white border-emerald-200/90 hover:border-emerald-400",
  "bg-gradient-to-br from-amber-50/80 to-white border-amber-200/90 hover:border-amber-400",
];

const ESTILO_TARJETA_VIAJE = {
  PROGRAMADO: "bg-sky-50/60 border-sky-300",
  EN_PROCESO: "bg-amber-100/60 border-amber-400",
  FINALIZADO: "bg-emerald-100/55 border-emerald-400",
};

const BADGE_ESTADO_VIAJE = {
  PROGRAMADO: "bg-sky-600 text-white border-sky-700",
  EN_PROCESO: "bg-amber-600 text-white border-amber-700",
  FINALIZADO: "bg-emerald-700 text-white border-emerald-800",
};

function etiquetaTipoCobro(valor) {
  const upper = String(valor || "KILOMETRO").toUpperCase();
  if (upper === "LITRO") return "Por litro";
  if (upper === "METRO_CUBICO") return "Por metro cúbico";
  return "Por kilómetro";
}

function IconoTipoCobro({ tipo }) {
  const upper = String(tipo || "KILOMETRO").toUpperCase();
  if (upper === "LITRO") return <Fuel className="w-3.5 h-3.5 text-sky-700" />;
  if (upper === "METRO_CUBICO") {
    return <Box className="w-3.5 h-3.5 text-indigo-700" />;
  }
  return <Gauge className="w-3.5 h-3.5 text-emerald-700" />;
}

function formatearMoneda(valor) {
  const num = Number(valor || 0);
  return num.toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 2,
  });
}

function formatearFecha(fecha) {
  if (!fecha) return "-";
  const d = new Date(fecha);
  if (Number.isNaN(d.getTime())) return String(fecha);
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

export default function ClientesPage() {
  const [clientes, setClientes] = useState([]);
  const [estaciones, setEstaciones] = useState([]);
  const [viajes, setViajes] = useState([]);
  const [prefacturas, setPrefacturas] = useState([]);
  const [cobros, setCobros] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [clienteSeleccionadoId, setClienteSeleccionadoId] = useState(null);
  const [busqueda, setBusqueda] = useState("");
  const [seccionDerecha, setSeccionDerecha] = useState("viajes");
  const [inactivosOpen, setInactivosOpen] = useState(false);
  const dropdownInactivosRef = useRef(null);

  const [modalClienteOpen, setModalClienteOpen] = useState(false);
  const [clienteEditando, setClienteEditando] = useState(null);
  const [formCliente, setFormCliente] = useState(EMPTY_CLIENTE);
  const [guardandoCliente, setGuardandoCliente] = useState(false);
  const [errorCliente, setErrorCliente] = useState("");

  const [modalEstacionOpen, setModalEstacionOpen] = useState(false);
  const [estacionEditando, setEstacionEditando] = useState(null);

  const cargarDatos = async () => {
    setLoading(true);
    setError("");
    try {
      const [clis, ests] = await Promise.all([
        apiRequest("/catalogos/clientes"),
        apiRequest("/catalogos/estaciones-cliente"),
      ]);
      setClientes(Array.isArray(clis) ? clis : []);
      setEstaciones(Array.isArray(ests) ? ests : []);

      const [vjs, pfs, cbs] = await Promise.all([
        apiRequest("/viajes").catch(() => []),
        apiRequest("/finanzas/prefacturas").catch(() => []),
        apiRequest("/finanzas/cobros-clientes").catch(() => []),
      ]);

      setViajes(Array.isArray(vjs) ? vjs : []);
      setPrefacturas(Array.isArray(pfs) ? pfs : []);
      setCobros(Array.isArray(cbs) ? cbs : []);
    } catch (err) {
      setError(err.message || "No se pudieron cargar los datos de clientes");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let activo = true;
    Promise.all([
      apiRequest("/catalogos/clientes"),
      apiRequest("/catalogos/estaciones-cliente"),
    ])
      .then(async ([clis, ests]) => {
        if (!activo) return;
        setClientes(Array.isArray(clis) ? clis : []);
        setEstaciones(Array.isArray(ests) ? ests : []);

        const [vjs, pfs, cbs] = await Promise.all([
          apiRequest("/viajes").catch(() => []),
          apiRequest("/finanzas/prefacturas").catch(() => []),
          apiRequest("/finanzas/cobros-clientes").catch(() => []),
        ]);
        if (!activo) return;
        setViajes(Array.isArray(vjs) ? vjs : []);
        setPrefacturas(Array.isArray(pfs) ? pfs : []);
        setCobros(Array.isArray(cbs) ? cbs : []);
      })
      .catch((err) => {
        if (!activo) return;
        setError(err.message || "No se pudieron cargar los datos de clientes");
      })
      .finally(() => {
        if (activo) setLoading(false);
      });

    return () => {
      activo = false;
    };
  }, []);

  useEffect(() => {
    if (!inactivosOpen) return;
    const handleClickOutside = (e) => {
      if (
        dropdownInactivosRef.current &&
        !dropdownInactivosRef.current.contains(e.target)
      ) {
        setInactivosOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [inactivosOpen]);

  const clientesActivos = useMemo(
    () => clientes.filter((c) => Number(c.activo ?? 1) === 1),
    [clientes],
  );

  const clientesInactivos = useMemo(
    () => clientes.filter((c) => Number(c.activo ?? 1) === 0),
    [clientes],
  );

  const viajesEnProcesoPorCliente = useMemo(() => {
    const mapa = new Map();
    for (const v of viajes) {
      if (String(v.estado || "").toUpperCase() === "EN_PROCESO") {
        const key = Number(v.cliente_id);
        mapa.set(key, (mapa.get(key) || 0) + 1);
      }
    }
    return mapa;
  }, [viajes]);

  const clientesFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return clientesActivos;
    return clientesActivos.filter((c) => {
      const nombre = (c.nombre || "").toLowerCase();
      const razon = (c.razon_social || "").toLowerCase();
      const cuit = (c.cuit || "").toLowerCase();
      const tipo = etiquetaTipoCobro(c.tipo_cobro).toLowerCase();
      return (
        nombre.includes(q) ||
        razon.includes(q) ||
        cuit.includes(q) ||
        tipo.includes(q)
      );
    });
  }, [clientesActivos, busqueda]);

  const clienteActivo = useMemo(
    () =>
      clientes.find((c) => Number(c.id) === Number(clienteSeleccionadoId)) ||
      null,
    [clientes, clienteSeleccionadoId],
  );

  const estacionesCliente = useMemo(() => {
    if (!clienteActivo) return [];
    return estaciones.filter(
      (e) => Number(e.cliente_id) === Number(clienteActivo.id),
    );
  }, [estaciones, clienteActivo]);

  const viajesCliente = useMemo(() => {
    if (!clienteActivo) return [];
    return viajes.filter(
      (v) => Number(v.cliente_id) === Number(clienteActivo.id),
    );
  }, [viajes, clienteActivo]);

  const cobrosCliente = useMemo(() => {
    if (!clienteActivo) return [];
    return cobros.filter(
      (c) => Number(c.cliente_id) === Number(clienteActivo.id),
    );
  }, [cobros, clienteActivo]);

  const pagosPendientes = useMemo(() => {
    if (!clienteActivo) return [];
    const cobradoPorPrefactura = new Map();
    for (const c of cobrosCliente) {
      if (c.prefactura_id != null) {
        const key = Number(c.prefactura_id);
        cobradoPorPrefactura.set(
          key,
          (cobradoPorPrefactura.get(key) || 0) + Number(c.importe || 0),
        );
      }
    }

    return prefacturas
      .filter((pf) => Number(pf.cliente_id) === Number(clienteActivo.id))
      .map((pf) => {
        const total = Number(pf.importe_total || 0);
        const pagado = cobradoPorPrefactura.get(Number(pf.id)) || 0;
        const saldo = Math.max(0, total - pagado);
        const estadoUpper = String(pf.estado || "").toUpperCase();
        const estaSaldada =
          estadoUpper.includes("COBRAD") ||
          estadoUpper.includes("PAGAD") ||
          saldo <= 0;
        return estaSaldada ? null : { ...pf, saldo };
      })
      .filter(Boolean);
  }, [clienteActivo, prefacturas, cobrosCliente]);

  const abrirNuevoCliente = () => {
    setClienteEditando(null);
    setFormCliente(EMPTY_CLIENTE);
    setErrorCliente("");
    setModalClienteOpen(true);
  };

  const abrirEditarCliente = (cli) => {
    setClienteEditando(cli);
    setFormCliente({
      nombre: cli.nombre || "",
      razon_social: cli.razon_social || "",
      cuit: cli.cuit || "",
      telefono: cli.telefono || "",
      mail: cli.mail || "",
      tipo_cobro: ["KILOMETRO", "LITRO", "METRO_CUBICO"].includes(
        String(cli.tipo_cobro || "").toUpperCase(),
      )
        ? String(cli.tipo_cobro).toUpperCase()
        : "KILOMETRO",
    });
    setErrorCliente("");
    setModalClienteOpen(true);
  };

  const abrirNuevaEstacionCliente = () => {
    if (!clienteActivo) return;
    setEstacionEditando(null);
    setModalEstacionOpen(true);
  };

  const handleGuardarCliente = async (e) => {
    e.preventDefault();
    setErrorCliente("");
    setGuardandoCliente(true);

    const payload = {
      nombre: formCliente.nombre.trim(),
      razon_social:
        formCliente.razon_social.trim() || formCliente.nombre.trim(),
      cuit: formCliente.cuit.trim(),
      telefono: formCliente.telefono.trim() || null,
      mail: formCliente.mail.trim() || null,
      tipo_cobro: formCliente.tipo_cobro,
    };

    try {
      const guardado = clienteEditando?.id
        ? await apiRequest(`/catalogos/clientes/${clienteEditando.id}`, {
            method: "PUT",
            body: JSON.stringify(payload),
          })
        : await apiRequest("/catalogos/clientes", {
            method: "POST",
            body: JSON.stringify(payload),
          });

      await cargarDatos();
      setModalClienteOpen(false);
      if (guardado?.id) {
        setClienteSeleccionadoId(guardado.id);
      }
    } catch (err) {
      setErrorCliente(err.message || "No se pudo guardar el cliente");
    } finally {
      setGuardandoCliente(false);
    }
  };

  const handleCambiarEstadoCliente = async (cli, nuevoActivo) => {
    try {
      await apiRequest(`/catalogos/clientes/${cli.id}/estado`, {
        method: "PATCH",
        body: JSON.stringify({ activo: nuevoActivo }),
      });

      setClientes((prev) =>
        prev.map((c) =>
          Number(c.id) === Number(cli.id) ? { ...c, activo: nuevoActivo } : c,
        ),
      );

      if (nuevoActivo === 0) {
        setModalClienteOpen(false);
        if (Number(clienteSeleccionadoId) === Number(cli.id)) {
          setClienteSeleccionadoId(null);
        }
      }
    } catch (err) {
      setError(err.message || "No se pudo actualizar el estado del cliente");
    }
  };

  const handleEstacionGuardada = async (ubicacionData) => {
    if (!clienteActivo) return;

    try {
      if (estacionEditando?.id) {
        await apiRequest(
          `/catalogos/estaciones-cliente/${estacionEditando.id}`,
          {
            method: "PUT",
            body: JSON.stringify({
              cliente_id: clienteActivo.id,
              ubicacion_id: ubicacionData.id,
              nombre_estacion: ubicacionData.nombre,
              cuit_estacion:
                estacionEditando.cuit_estacion || clienteActivo.cuit || null,
            }),
          },
        );
      } else {
        await apiRequest("/catalogos/estaciones-cliente", {
          method: "POST",
          body: JSON.stringify({
            cliente_id: clienteActivo.id,
            ubicacion_id: ubicacionData.id,
            nombre_estacion: ubicacionData.nombre,
            cuit_estacion: clienteActivo.cuit || null,
          }),
        });
      }
      await cargarDatos();
    } catch {
      await cargarDatos();
    }
  };

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
          {clienteActivo && (
            <button
              type="button"
              onClick={() => setClienteSeleccionadoId(null)}
              className="neuro-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Clientes
            </button>
          )}

          <h1 className="text-2xl sm:text-3xl font-bold text-slate-800 shrink-0">
            {clienteActivo ? clienteActivo.nombre : "Clientes"}
          </h1>

          {!clienteActivo && (
            <div className="relative flex-1 min-w-[200px] max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Buscar cliente, CUIT o cobro..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-2xl bg-white border border-slate-200 text-sm shadow-2xs focus:outline-none focus:ring-2 focus:ring-sky-400"
              />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!clienteActivo && (
            <div className="relative" ref={dropdownInactivosRef}>
              <div className="inline-flex items-center rounded-2xl bg-white border border-slate-200 shadow-2xs overflow-hidden text-xs font-semibold">
                <span className="px-3 py-2 text-emerald-700 bg-emerald-50/70">
                  {clientesActivos.length}{" "}
                  {clientesActivos.length === 1 ? "activo" : "activos"}
                </span>

                <button
                  type="button"
                  onClick={() => setInactivosOpen((prev) => !prev)}
                  title="Ver clientes inactivos para reactivar"
                  className="inline-flex items-center gap-1 px-3 py-2 text-amber-800 bg-amber-50/80 hover:bg-amber-100/80 border-l border-slate-200 transition cursor-pointer"
                >
                  <span>
                    {clientesInactivos.length}{" "}
                    {clientesInactivos.length === 1 ? "inactivo" : "inactivos"}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      inactivosOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
              </div>

              {inactivosOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-white border border-slate-200 shadow-xl z-40 overflow-hidden">
                  <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">
                      Clientes inactivos ({clientesInactivos.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setInactivosOpen(false)}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {clientesInactivos.length === 0 ? (
                    <p className="px-4 py-4 text-xs text-slate-500 text-center">
                      No hay clientes inactivos.
                    </p>
                  ) : (
                    <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                      {clientesInactivos.map((cli) => (
                        <div
                          key={cli.id}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800 truncate">
                              {cli.nombre}
                            </p>
                            {cli.cuit && (
                              <p className="text-[11px] font-mono text-slate-500">
                                {cli.cuit}
                              </p>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleCambiarEstadoCliente(cli, 1)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-semibold bg-emerald-100/90 hover:bg-emerald-200 text-emerald-800 shrink-0 transition cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Activar
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {clienteActivo ? (
            <>
              <button
                type="button"
                onClick={() => abrirEditarCliente(clienteActivo)}
                className="neuro-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer"
              >
                <Pencil className="w-4 h-4" />
                Editar
              </button>

              <button
                type="button"
                onClick={abrirNuevaEstacionCliente}
                className="neuro-btn-add inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-semibold text-white cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Nueva estación de servicio
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={abrirNuevoCliente}
              className="neuro-btn-add inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-xs sm:text-sm font-semibold text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nuevo cliente
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* PASO 1: Tarjetas de clientes */}
      {!clienteActivo ? (
        loading ? (
          <p className="text-sm text-slate-500 py-6">Cargando clientes...</p>
        ) : clientesFiltrados.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-3">
            <p className="text-sm text-slate-500">
              No hay clientes activos para mostrar.
            </p>
            <button
              type="button"
              onClick={abrirNuevoCliente}
              className="neuro-btn-add inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Agregar cliente
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {clientesFiltrados.map((cli, idx) => {
              const cantEst = estaciones.filter(
                (e) => Number(e.cliente_id) === Number(cli.id),
              ).length;
              const cantEnProceso =
                viajesEnProcesoPorCliente.get(Number(cli.id)) || 0;
              const estiloColor =
                ESTILOS_TARJETA_CLIENTE[idx % ESTILOS_TARJETA_CLIENTE.length];

              return (
                <div
                  key={cli.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setClienteSeleccionadoId(cli.id);
                    setSeccionDerecha("viajes");
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setClienteSeleccionadoId(cli.id);
                      setSeccionDerecha("viajes");
                    }
                  }}
                  className={`text-left p-5 rounded-3xl border shadow-xs hover:shadow-md transform hover:scale-[1.02] transition-all duration-200 flex flex-col justify-between gap-4 cursor-pointer ${estiloColor}`}
                >
                  <div className="space-y-2">
                    <div>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/90 text-slate-700 border border-slate-200">
                        <IconoTipoCobro tipo={cli.tipo_cobro} />
                        {etiquetaTipoCobro(cli.tipo_cobro)}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <h2 className="text-lg sm:text-xl font-extrabold text-slate-800 leading-snug">
                        {cli.nombre}
                      </h2>
                      {cli.razon_social && cli.razon_social !== cli.nombre && (
                        <p className="text-xs font-medium text-slate-600 truncate">
                          {cli.razon_social}
                        </p>
                      )}
                      {cli.cuit && (
                        <p className="text-xs text-slate-500 font-mono">
                          CUIT: {cli.cuit}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-900/5 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-white/85 border border-slate-200/80 text-slate-700">
                      <Fuel className="w-3.5 h-3.5 text-sky-600" />
                      {cantEst} {cantEst === 1 ? "estación" : "estaciones"}
                    </span>

                    {cantEnProceso > 0 && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/15 border border-amber-400/70 text-amber-900">
                        <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                        <Truck className="w-3.5 h-3.5 text-amber-700" />
                        {cantEnProceso === 1
                          ? "Viaje en proceso"
                          : `${cantEnProceso} viajes en proceso`}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* PASO 2: Split screen del cliente seleccionado */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700 bg-sky-50 px-2.5 py-0.5 rounded-full">
                      Cliente
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200">
                      <IconoTipoCobro tipo={clienteActivo.tipo_cobro} />
                      {etiquetaTipoCobro(clienteActivo.tipo_cobro)}
                    </span>
                  </div>

                  <h2 className="text-lg font-bold text-slate-800 mt-1.5 truncate">
                    {clienteActivo.nombre}
                  </h2>
                  {clienteActivo.razon_social && (
                    <p className="text-xs text-slate-500 truncate">
                      Razón social: {clienteActivo.razon_social}
                    </p>
                  )}
                  {clienteActivo.cuit && (
                    <p className="text-xs font-mono text-slate-600 mt-0.5">
                      CUIT: {clienteActivo.cuit}
                    </p>
                  )}
                </div>

                {(clienteActivo.telefono || clienteActivo.mail) && (
                  <div className="space-y-1.5 sm:pt-6 text-xs text-slate-600 shrink-0 sm:text-right">
                    {clienteActivo.telefono && (
                      <p className="flex items-center sm:justify-end gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        <span>{clienteActivo.telefono}</span>
                      </p>
                    )}
                    {clienteActivo.mail && (
                      <p className="flex items-center sm:justify-end gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        <span className="truncate max-w-[200px]">
                          {clienteActivo.mail}
                        </span>
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Estaciones de servicio del cliente con ubicación */}
            <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Fuel className="w-4 h-4 text-sky-700" />
                <h3 className="text-base font-bold text-slate-800">
                  Estaciones ({estacionesCliente.length})
                </h3>
              </div>

              {estacionesCliente.length === 0 ? (
                <p className="text-xs sm:text-sm text-slate-500 py-3">
                  Sin estaciones cargadas para este cliente.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {estacionesCliente.map((est) => (
                    <div
                      key={est.id}
                      className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200 flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="font-bold text-slate-800 text-sm truncate">
                          {est.nombre_estacion ||
                            est.ubicacion_nombre ||
                            "Estación"}
                        </p>
                        {est.cuit_estacion && (
                          <p className="text-[11px] font-mono text-slate-500">
                            CUIT: {est.cuit_estacion}
                          </p>
                        )}
                        <p className="text-xs text-slate-600 flex items-center gap-1 truncate pt-0.5">
                          <MapPin className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                          <span className="truncate">
                            {est.direccion || "Sin dirección"}
                            {est.localidad ? ` · ${est.localidad}` : ""}
                          </span>
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setEstacionEditando(est);
                          setModalEstacionOpen(true);
                        }}
                        className="p-1.5 rounded-xl text-slate-700 hover:bg-slate-200/70 shrink-0 cursor-pointer"
                        title="Editar estación"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* DERECHA: Viajes del cliente + Pagos realizados y pendientes */}
          <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-5">
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 pb-3.5">
              <button
                type="button"
                onClick={() => setSeccionDerecha("viajes")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-2xl text-xs font-semibold transition cursor-pointer ${
                  seccionDerecha === "viajes"
                    ? "neuro-btn-active text-white"
                    : "neuro-btn text-slate-700"
                }`}
              >
                <Truck className="w-3.5 h-3.5" />
                Viajes ({viajesCliente.length})
              </button>

              <button
                type="button"
                onClick={() => setSeccionDerecha("pagos")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-2xl text-xs font-semibold transition cursor-pointer ${
                  seccionDerecha === "pagos"
                    ? "neuro-btn-active text-white"
                    : "neuro-btn text-slate-700"
                }`}
              >
                <Receipt className="w-3.5 h-3.5" />
                Pagos ({cobrosCliente.length} cobros · {pagosPendientes.length}{" "}
                pend.)
              </button>
            </div>

            {seccionDerecha === "viajes" && (
              <div className="space-y-3.5">
                {viajesCliente.length === 0 ? (
                  <p className="text-sm text-slate-500 py-6">
                    No hay viajes registrados para este cliente.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-3.5">
                    {viajesCliente.map((v) => {
                      const resumenProductos = agruparProductos(v.cargas);
                      const estiloTarjeta =
                        ESTILO_TARJETA_VIAJE[v.estado] ||
                        "bg-white border-slate-200";

                      const tituloPrincipal = formatearFecha(
                        v.fecha_inicio_viaje,
                      );

                      const choferTexto = v.chofer_nombre
                        ? `${v.chofer_nombre} ${v.chofer_apellido || ""}`.trim()
                        : `Chofer #${v.chofer_id}`;

                      const camionTexto =
                        v.camion_patente || `Camión #${v.camion_id}`;

                      return (
                        <div
                          key={v.id}
                          className={`rounded-3xl border-2 shadow-xs px-5 py-4 space-y-2 ${estiloTarjeta}`}
                        >
                          <div className="flex flex-wrap items-center gap-2.5">
                            <h4 className="text-lg sm:text-xl font-extrabold text-slate-900">
                              {tituloPrincipal}
                            </h4>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                                BADGE_ESTADO_VIAJE[v.estado] ||
                                "bg-slate-100 text-slate-700 border-slate-200"
                              }`}
                            >
                              {String(v.estado || "").replace("_", " ")}
                            </span>
                            <span className="text-xs font-semibold text-sky-800 bg-white/85 border border-sky-200 px-2.5 py-0.5 rounded-full">
                              {Number(v.kilometros_totales || 0)} km
                            </span>
                          </div>

                          <div className="text-xs sm:text-sm font-semibold text-slate-800 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                            <span>Chofer: {choferTexto}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <Truck className="w-3.5 h-3.5 text-sky-700" />
                              Camión: {camionTexto}
                            </span>

                            {resumenProductos.length > 0 && (
                              <>
                                <span>·</span>
                                <span className="inline-flex flex-wrap items-center gap-1.5">
                                  {resumenProductos.map((item) => (
                                    <span
                                      key={item.producto}
                                      className="px-2.5 py-0.5 rounded-xl bg-white/90 border border-slate-200 text-xs font-semibold text-slate-800"
                                    >
                                      {item.total} L · {item.producto}
                                    </span>
                                  ))}
                                </span>
                              </>
                            )}
                          </div>

                          {(v.cuenta ||
                            v.cot ||
                            v.numero_orden ||
                            v.observaciones) && (
                            <p className="text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
                              {v.cuenta && (
                                <span>
                                  <strong>Cuenta:</strong> {v.cuenta}
                                </span>
                              )}
                              {v.cot && (
                                <span>
                                  <strong>COT:</strong> {v.cot}
                                </span>
                              )}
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
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {seccionDerecha === "pagos" && (
              <div className="space-y-6">
                <div className="space-y-2.5">
                  <h4 className="text-sm font-bold text-amber-800">
                    Pagos pendientes ({pagosPendientes.length})
                  </h4>
                  {pagosPendientes.length === 0 ? (
                    <p className="text-xs sm:text-sm text-slate-500">
                      Sin pagos pendientes.
                    </p>
                  ) : (
                    <div className="divide-y divide-amber-200/60 rounded-2xl border border-amber-200/80 bg-amber-50/40 px-4">
                      {pagosPendientes.map((pf) => (
                        <div
                          key={pf.id}
                          className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 truncate">
                              {pf.numero_factura_arca
                                ? `Factura ${pf.numero_factura_arca}`
                                : `Prefactura #${pf.id}`}
                            </p>
                            <p className="text-xs text-slate-500">
                              Emisión: {formatearFecha(pf.fecha_emision)} ·{" "}
                              {pf.estado || "Pendiente"}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-bold text-amber-900">
                              {formatearMoneda(pf.saldo)}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Total: {formatearMoneda(pf.importe_total)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2.5">
                  <h4 className="text-sm font-bold text-emerald-800">
                    Pagos realizados ({cobrosCliente.length})
                  </h4>
                  {cobrosCliente.length === 0 ? (
                    <p className="text-xs sm:text-sm text-slate-500">
                      Sin pagos realizados registrados.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 px-4">
                      {cobrosCliente.map((c) => (
                        <div
                          key={c.id}
                          className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 truncate">
                              {c.tipo_pago || "Pago"}
                              {c.numero_comprobante
                                ? ` · Comp. ${c.numero_comprobante}`
                                : ""}
                            </p>
                            <p className="text-xs text-slate-500">
                              Fecha: {formatearFecha(c.fecha)}
                              {c.observaciones ? ` · ${c.observaciones}` : ""}
                            </p>
                          </div>
                          <p className="font-bold text-emerald-700 shrink-0">
                            {formatearMoneda(c.importe)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Nuevo / Editar Cliente */}
      {modalClienteOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <h2 className="text-base font-bold text-slate-800">
                {clienteEditando ? "Editar cliente" : "Nuevo cliente"}
              </h2>
              <button
                type="button"
                onClick={() => setModalClienteOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleGuardarCliente} className="p-5 space-y-4">
              {errorCliente && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {errorCliente}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nombre *
                </label>
                <input
                  type="text"
                  required
                  value={formCliente.nombre}
                  onChange={(e) =>
                    setFormCliente({ ...formCliente, nombre: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-2xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Razón social *
                </label>
                <input
                  type="text"
                  required
                  value={formCliente.razon_social}
                  onChange={(e) =>
                    setFormCliente({
                      ...formCliente,
                      razon_social: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-2xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Tipo de cobro *
                </label>
                <select
                  required
                  value={formCliente.tipo_cobro}
                  onChange={(e) =>
                    setFormCliente({
                      ...formCliente,
                      tipo_cobro: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-2xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                >
                  {TIPOS_COBRO.map((op) => (
                    <option key={op.value} value={op.value}>
                      {op.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    CUIT *
                  </label>
                  <input
                    type="text"
                    required
                    value={formCliente.cuit}
                    onChange={(e) =>
                      setFormCliente({ ...formCliente, cuit: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Teléfono
                  </label>
                  <input
                    type="text"
                    value={formCliente.telefono}
                    onChange={(e) =>
                      setFormCliente({
                        ...formCliente,
                        telefono: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  value={formCliente.mail}
                  onChange={(e) =>
                    setFormCliente({ ...formCliente, mail: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-2xl bg-white border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                {clienteEditando ? (
                  <button
                    type="button"
                    onClick={() =>
                      handleCambiarEstadoCliente(clienteEditando, 0)
                    }
                    className="px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 transition cursor-pointer"
                  >
                    Dejar inactivo
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalClienteOpen(false)}
                    className="px-4 py-2 rounded-2xl text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardandoCliente}
                    className="neuro-btn-add inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    {guardandoCliente ? "Guardando..." : "Guardar"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Estación reutilizando NuevaUbicacionModal */}
      <NuevaUbicacionModal
        key={
          estacionEditando?.id ||
          `nueva-estacion-${clienteActivo?.id || "sin-cli"}`
        }
        open={modalEstacionOpen}
        onClose={() => {
          setModalEstacionOpen(false);
          setEstacionEditando(null);
        }}
        defaultTipo="ESTACION"
        ubicacionInicial={
          estacionEditando
            ? {
                id: estacionEditando.ubicacion_id || null,
                nombre: estacionEditando.nombre_estacion || "",
                tipo: "ESTACION",
                direccion: estacionEditando.direccion || "",
                localidad: estacionEditando.localidad || "",
                latitud: estacionEditando.latitud ?? null,
                longitud: estacionEditando.longitud ?? null,
              }
            : null
        }
        tituloPersonalizado={
          estacionEditando ? "Editar estación" : "Nueva estación de servicio"
        }
        onSaved={handleEstacionGuardada}
      />
    </div>
  );
}
