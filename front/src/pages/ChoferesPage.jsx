import { useEffect, useMemo, useRef, useState } from "react";
import {
  UserCheck,
  Plus,
  ArrowLeft,
  Phone,
  Mail,
  Truck,
  Calendar,
  Wallet,
  Save,
  X,
  Pencil,
  ChevronDown,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Upload,
  Gauge,
  FileText,
  Snowflake,
  History,
  AlertTriangle,
  Eye,
} from "lucide-react";
import { apiRequest } from "../api/client";
import Encabezado from "../components/Encabezado";

const EMPTY_CHOFER = {
  nombre: "",
  apellido: "",
  cuil: "",
  telefono: "",
  mail: "",
  fecha_ingreso: "",
  vencimiento_licencia: "",
  banco: "",
  camion_habitual_id: "",
  foto_url: "",
};

const EMPTY_NOVEDAD = {
  fecha: new Date().toISOString().slice(0, 10),
  tipo: "ADELANTO",
  monto: "",
  dias: "",
  observaciones: "",
};

const EMPTY_LICENCIA = {
  fecha_inicio: new Date().toISOString().slice(0, 10),
  fecha_fin: "",
  diagnostico: "",
};

const ESTILOS_FIGURITA = [
  "from-sky-600 via-blue-600 to-indigo-700 border-sky-300",
  "from-cyan-600 via-teal-600 to-emerald-700 border-teal-300",
  "from-indigo-600 via-blue-700 to-slate-800 border-indigo-300",
  "from-sky-700 via-cyan-600 to-blue-800 border-cyan-300",
];

const ETIQUETA_TIPO_NOVEDAD = {
  ADELANTO: "Adelanto",
  VIATICO: "Viático",
  SUELDO: "Sueldo",
};

function mesActualISO() {
  return new Date().toISOString().slice(0, 7);
}

function parseFechaLocal(fecha) {
  if (!fecha) return null;
  const str = String(fecha).trim();
  const matchISO = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (matchISO) {
    return new Date(
      Number(matchISO[1]),
      Number(matchISO[2]) - 1,
      Number(matchISO[3]),
    );
  }
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatearFecha(fecha) {
  if (!fecha) return "Sin cargar";
  const d = parseFechaLocal(fecha);
  if (!d) return String(fecha).slice(0, 10);
  return d.toLocaleDateString("es-AR");
}

function calcularDiasLicencia(licencia) {
  const inicio = parseFechaLocal(licencia?.fecha_inicio);
  if (!inicio) return 0;

  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);

  const finRaw = licencia?.fecha_fin
    ? parseFechaLocal(licencia.fecha_fin)
    : hoy;
  const fin = finRaw || hoy;

  inicio.setHours(0, 0, 0, 0);
  fin.setHours(0, 0, 0, 0);

  if (fin < inicio) return 0;
  const diffMs = fin.getTime() - inicio.getTime();
  return Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1;
}

function calcularProgresoLicenciaActiva(licencia) {
  const inicio = parseFechaLocal(licencia?.fecha_inicio);
  if (!inicio) return null;

  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  inicio.setHours(0, 0, 0, 0);

  const diasTomados = Math.max(
    1,
    Math.floor((hoy.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24)) + 1,
  );

  if (!licencia?.fecha_fin) {
    return { diasTomados, diasRestantes: null };
  }

  const fin = parseFechaLocal(licencia.fecha_fin);
  if (!fin) return { diasTomados, diasRestantes: null };
  fin.setHours(0, 0, 0, 0);

  const diasRestantes = Math.max(
    0,
    Math.floor((fin.getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24)),
  );

  return { diasTomados, diasRestantes };
}

function estaDeLicenciaHoy(licencia) {
  const inicio = parseFechaLocal(licencia?.fecha_inicio);
  if (!inicio) return false;

  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  inicio.setHours(0, 0, 0, 0);

  if (inicio > hoy) return false;

  if (!licencia?.fecha_fin) return true;

  const fin = parseFechaLocal(licencia.fecha_fin);
  if (!fin) return true;
  fin.setHours(0, 0, 0, 0);

  return hoy <= fin;
}

function calcularAntiguedad(fechaIngreso) {
  const inicio = parseFechaLocal(fechaIngreso);
  if (!inicio) return "-";

  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  inicio.setHours(0, 0, 0, 0);

  if (inicio > hoy) return "0 días";

  let anios = hoy.getFullYear() - inicio.getFullYear();
  let meses = hoy.getMonth() - inicio.getMonth();
  let dias = hoy.getDate() - inicio.getDate();

  if (dias < 0) {
    meses -= 1;
    const ultimoDiaMesAnterior = new Date(
      hoy.getFullYear(),
      hoy.getMonth(),
      0,
    ).getDate();
    dias += ultimoDiaMesAnterior;
  }

  if (meses < 0) {
    anios -= 1;
    meses += 12;
  }

  const partes = [];
  if (anios > 0) partes.push(`${anios} ${anios === 1 ? "año" : "años"}`);
  if (meses > 0) partes.push(`${meses} ${meses === 1 ? "mes" : "meses"}`);
  if (anios === 0 && meses === 0) {
    partes.push(`${dias} ${dias === 1 ? "día" : "días"}`);
  }

  return partes.join(", ") || "Hoy";
}

function formatearMoneda(valor) {
  if (valor == null || valor === "") return "$ 0,00";
  return Number(valor).toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 2,
  });
}

function estadoVencimientoLicencia(fecha) {
  if (!fecha) {
    return {
      label: "Sin fecha",
      boxClass:
        "bg-slate-100 border-slate-300 text-slate-700 hover:bg-emerald-600 hover:border-emerald-600 hover:text-white",
      badgeClass:
        "bg-slate-200 text-slate-700 group-hover/lic:bg-white/20 group-hover/lic:text-white",
      vencida: false,
    };
  }
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const venc = parseFechaLocal(fecha);
  if (!venc) {
    return {
      label: String(fecha),
      boxClass:
        "bg-slate-100 border-slate-300 text-slate-700 hover:bg-emerald-600 hover:border-emerald-600 hover:text-white",
      badgeClass:
        "bg-slate-200 text-slate-700 group-hover/lic:bg-white/20 group-hover/lic:text-white",
      vencida: false,
    };
  }
  venc.setHours(0, 0, 0, 0);

  const diffDias = Math.ceil((venc - hoy) / (1000 * 60 * 60 * 24));

  if (diffDias < 0) {
    return {
      label: "VENCIDA",
      boxClass:
        "bg-rose-50 border-rose-400 text-rose-950 ring-2 ring-rose-200 hover:bg-emerald-600 hover:border-emerald-600 hover:text-white hover:ring-emerald-200",
      badgeClass:
        "bg-rose-600 text-white group-hover/lic:bg-white/20 group-hover/lic:text-white",
      vencida: true,
    };
  }
  if (diffDias <= 30) {
    return {
      label: `Vence en ${diffDias}d`,
      boxClass:
        "bg-amber-50 border-amber-400 text-amber-950 ring-2 ring-amber-200 hover:bg-emerald-600 hover:border-emerald-600 hover:text-white hover:ring-emerald-200",
      badgeClass:
        "bg-amber-500 text-white group-hover/lic:bg-white/20 group-hover/lic:text-white",
      vencida: false,
    };
  }
  return {
    label: "Vigente",
    boxClass:
      "bg-emerald-50/90 border-emerald-300 text-emerald-950 hover:bg-emerald-600 hover:border-emerald-600 hover:text-white",
    badgeClass:
      "bg-emerald-600 text-white group-hover/lic:bg-white/20 group-hover/lic:text-white",
    vencida: false,
  };
}

function comprimirFotoDesdePC(file, maxLado = 400, calidad = 0.8) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      reject(new Error("Seleccioná un archivo de imagen válido"));
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > height && width > maxLado) {
          height = Math.round((height * maxLado) / width);
          width = maxLado;
        } else if (height >= width && height > maxLado) {
          width = Math.round((width * maxLado) / height);
          height = maxLado;
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);

        resolve(canvas.toDataURL("image/jpeg", calidad));
      };
      img.onerror = () => reject(new Error("No se pudo leer la imagen"));
      img.src = event.target.result;
    };
    reader.onerror = () => reject(new Error("Error al abrir el archivo"));
    reader.readAsDataURL(file);
  });
}

function AvatarChofer({ chofer, className = "w-full h-full" }) {
  const iniciales =
    `${(chofer?.nombre || "?")[0] || ""}${(chofer?.apellido || "")[0] || ""}`.toUpperCase();

  if (chofer?.foto_url) {
    return (
      <img
        src={chofer.foto_url}
        alt={`${chofer.nombre} ${chofer.apellido || ""}`}
        className={`${className} object-cover`}
      />
    );
  }

  return (
    <div
      className={`${className} bg-gradient-to-br from-slate-100 via-sky-100 to-blue-200 flex flex-col items-center justify-center text-sky-900 select-none`}
    >
      <span className="text-3xl font-black tracking-wider">{iniciales}</span>
      <span className="text-[10px] font-bold uppercase tracking-widest text-sky-700/80 mt-1">
        Sin foto
      </span>
    </div>
  );
}

function CruzLicencia() {
  return (
    <span
      title="De licencia actualmente"
      aria-label="De licencia actualmente"
      className="inline-flex items-center justify-center w-4 h-4 rounded-xs bg-rose-600 shadow-2xs shrink-0"
    >
      <span className="relative block w-2.5 h-2.5">
        <span className="absolute inset-x-[3.5px] inset-y-0 bg-white rounded-[1px]" />
        <span className="absolute inset-y-[3.5px] inset-x-0 bg-white rounded-[1px]" />
      </span>
    </span>
  );
}

export default function ChoferesPage() {
  const [choferes, setChoferes] = useState([]);
  const [camiones, setCamiones] = useState([]);
  const [viajes, setViajes] = useState([]);
  const [licenciasPorChoferId, setLicenciasPorChoferId] = useState(
    () => new Map(),
  );
  const [novedadesPorChofer, setNovedadesPorChofer] = useState([]);
  const [licenciasPorChofer, setLicenciasPorChofer] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [choferSeleccionadoId, setChoferSeleccionadoId] = useState(null);
  const [mesFiltro, setMesFiltro] = useState(mesActualISO);
  const [inactivosOpen, setInactivosOpen] = useState(false);
  const dropdownInactivosRef = useRef(null);
  const viajesSectionRef = useRef(null);

  const [modalChoferOpen, setModalChoferOpen] = useState(false);
  const [choferEditando, setChoferEditando] = useState(null);
  const [formChofer, setFormChofer] = useState(EMPTY_CHOFER);
  const [guardandoChofer, setGuardandoChofer] = useState(false);
  const [errorChofer, setErrorChofer] = useState("");
  const fileInputRef = useRef(null);

  const [choferLicenciaModal, setChoferLicenciaModal] = useState(null);
  const [fechaLicenciaModal, setFechaLicenciaModal] = useState("");
  const [guardandoLicenciaModal, setGuardandoLicenciaModal] = useState(false);
  const [errorLicenciaModal, setErrorLicenciaModal] = useState("");

  const [modalSueldosOpen, setModalSueldosOpen] = useState(false);
  const [mesSueldos, setMesSueldos] = useState(mesActualISO);
  const [montosSueldos, setMontosSueldos] = useState({});
  const [obsSueldos, setObsSueldos] = useState({});
  const [guardandoSueldos, setGuardandoSueldos] = useState(false);
  const [errorSueldos, setErrorSueldos] = useState("");

  const [vistaPagos, setVistaPagos] = useState(null);
  const [formNovedad, setFormNovedad] = useState(EMPTY_NOVEDAD);
  const [guardandoNovedad, setGuardandoNovedad] = useState(false);

  const [vistaLicencias, setVistaLicencias] = useState(null);
  const [formLicencia, setFormLicencia] = useState(EMPTY_LICENCIA);
  const [guardandoLicencia, setGuardandoLicencia] = useState(false);

  const [mostrarViajesDetalle, setMostrarViajesDetalle] = useState(false);

  const cargarLicenciasDeChoferes = async (listaChoferes) => {
    const activos = (listaChoferes || []).filter(
      (c) => Number(c.activo ?? 1) === 1,
    );
    if (activos.length === 0) {
      setLicenciasPorChoferId(new Map());
      return;
    }

    const resultados = await Promise.all(
      activos.map(async (ch) => {
        try {
          const detalle = await apiRequest(`/flota/choferes/${ch.id}`);
          return [
            Number(ch.id),
            Array.isArray(detalle?.licencias) ? detalle.licencias : [],
          ];
        } catch {
          return [Number(ch.id), []];
        }
      }),
    );

    setLicenciasPorChoferId(new Map(resultados));
  };

  const cargarDatos = async () => {
    setLoading(true);
    setError("");
    try {
      const [chs, cms, vjs] = await Promise.all([
        apiRequest("/flota/choferes?incluirInactivos=1").catch(() =>
          apiRequest("/flota/choferes"),
        ),
        apiRequest("/flota/camiones").catch(() => []),
        apiRequest("/viajes").catch(() => []),
      ]);
      const listaChoferes = Array.isArray(chs) ? chs : [];
      setChoferes(listaChoferes);
      setCamiones(Array.isArray(cms) ? cms : []);
      setViajes(Array.isArray(vjs) ? vjs : []);
      await cargarLicenciasDeChoferes(listaChoferes);
    } catch (err) {
      setError(err.message || "No se pudieron cargar los choferes");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let activo = true;
    Promise.all([
      apiRequest("/flota/choferes?incluirInactivos=1").catch(() =>
        apiRequest("/flota/choferes"),
      ),
      apiRequest("/flota/camiones").catch(() => []),
      apiRequest("/viajes").catch(() => []),
    ])
      .then(async ([chs, cms, vjs]) => {
        if (!activo) return;
        const listaChoferes = Array.isArray(chs) ? chs : [];
        setChoferes(listaChoferes);
        setCamiones(Array.isArray(cms) ? cms : []);
        setViajes(Array.isArray(vjs) ? vjs : []);
        await cargarLicenciasDeChoferes(listaChoferes);
      })
      .catch((err) => {
        if (!activo) return;
        setError(err.message || "No se pudieron cargar los choferes");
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

  const choferesActivos = useMemo(
    () => choferes.filter((c) => Number(c.activo ?? 1) === 1),
    [choferes],
  );

  const choferesInactivos = useMemo(
    () => choferes.filter((c) => Number(c.activo ?? 1) === 0),
    [choferes],
  );

  const choferActivo = useMemo(
    () =>
      choferes.find((c) => Number(c.id) === Number(choferSeleccionadoId)) ||
      null,
    [choferes, choferSeleccionadoId],
  );

  const mapaCamiones = useMemo(
    () => new Map(camiones.map((cm) => [Number(cm.id), cm])),
    [camiones],
  );

  const viajesChoferMes = useMemo(() => {
    if (!choferActivo) return [];
    return viajes.filter((v) => {
      if (Number(v.chofer_id) !== Number(choferActivo.id)) return false;
      if (!mesFiltro) return true;
      const fechaRef = String(
        v.fecha_inicio_viaje || v.fecha_fin_viaje || "",
      ).slice(0, 7);
      return fechaRef === mesFiltro;
    });
  }, [viajes, choferActivo, mesFiltro]);

  const pagosChoferMes = useMemo(() => {
    if (!mesFiltro) return novedadesPorChofer;
    return novedadesPorChofer.filter(
      (n) => String(n.fecha || "").slice(0, 7) === mesFiltro,
    );
  }, [novedadesPorChofer, mesFiltro]);

  const licenciasChoferMes = useMemo(() => {
    if (!mesFiltro) return licenciasPorChofer;
    return licenciasPorChofer.filter((l) => {
      const inicioMes = String(l.fecha_inicio || "").slice(0, 7);
      const finMes = String(l.fecha_fin || "").slice(0, 7);
      return inicioMes === mesFiltro || finMes === mesFiltro;
    });
  }, [licenciasPorChofer, mesFiltro]);

  const licenciasActivasHoy = useMemo(
    () => licenciasPorChofer.filter((l) => estaDeLicenciaHoy(l)),
    [licenciasPorChofer],
  );

  const licenciaActivaHoy = licenciasActivasHoy[0] || null;

  const progresoLicenciaActiva = useMemo(
    () =>
      licenciaActivaHoy
        ? calcularProgresoLicenciaActiva(licenciaActivaHoy)
        : null,
    [licenciaActivaHoy],
  );

  const totalKmMes = useMemo(
    () =>
      Number(
        viajesChoferMes
          .reduce((acc, v) => acc + (Number(v.kilometros_totales) || 0), 0)
          .toFixed(2),
      ),
    [viajesChoferMes],
  );

  const totalKmZonaFriaMes = useMemo(
    () =>
      Number(
        viajesChoferMes
          .reduce((acc, v) => acc + (Number(v.km_zona_fria) || 0), 0)
          .toFixed(2),
      ),
    [viajesChoferMes],
  );

  const totalPagosMes = useMemo(
    () => pagosChoferMes.reduce((acc, n) => acc + (Number(n.monto) || 0), 0),
    [pagosChoferMes],
  );

  const totalSueldosModal = useMemo(
    () =>
      choferesActivos.reduce(
        (acc, ch) => acc + (Number(montosSueldos[ch.id]) || 0),
        0,
      ),
    [choferesActivos, montosSueldos],
  );

  const abrirModalSueldos = () => {
    const mesBase = mesFiltro || mesActualISO();
    setMesSueldos(mesBase);
    const iniciales = {};
    for (const ch of choferesActivos) {
      iniciales[ch.id] = "";
    }
    setMontosSueldos(iniciales);
    setObsSueldos({});
    setErrorSueldos("");
    setModalSueldosOpen(true);
  };

  const handleGuardarSueldosMasivos = async (e) => {
    e.preventDefault();
    setErrorSueldos("");

    const fechaSueldo = `${mesSueldos || mesActualISO()}-01`;
    const entradas = choferesActivos
      .map((ch) => ({
        chofer: ch,
        monto: Number(montosSueldos[ch.id]),
        observaciones: (obsSueldos[ch.id] || "").trim(),
      }))
      .filter((item) => !Number.isNaN(item.monto) && item.monto > 0);

    if (entradas.length === 0) {
      setErrorSueldos("Ingresá al menos un sueldo mayor a 0.");
      return;
    }

    setGuardandoSueldos(true);
    try {
      const resultados = await Promise.all(
        entradas.map(({ chofer, monto, observaciones }) =>
          apiRequest(`/flota/choferes/${chofer.id}/novedades`, {
            method: "POST",
            body: JSON.stringify({
              fecha: fechaSueldo,
              tipo: "SUELDO",
              monto,
              observaciones:
                observaciones || `Sueldo mes ${mesSueldos || mesActualISO()}`,
            }),
          }),
        ),
      );

      if (choferActivo) {
        const idxActivo = entradas.findIndex(
          (item) => Number(item.chofer.id) === Number(choferActivo.id),
        );
        if (idxActivo !== -1 && resultados[idxActivo]) {
          setNovedadesPorChofer((prev) => [resultados[idxActivo], ...prev]);
        }
      }

      setModalSueldosOpen(false);
    } catch (err) {
      setErrorSueldos(err.message || "No se pudieron guardar los sueldos");
    } finally {
      setGuardandoSueldos(false);
    }
  };

  const abrirFormNovedad = (tipo) => {
    setFormNovedad({ ...EMPTY_NOVEDAD, tipo });
    setVistaPagos("form");
  };

  const toggleHistorialPagos = () => {
    setVistaPagos((prev) => (prev === "historial" ? null : "historial"));
  };

  const toggleVistaLicencias = (modo) => {
    setVistaLicencias((prev) => (prev === modo ? null : modo));
  };

  const toggleVerViajes = () => {
    setMostrarViajesDetalle((prev) => {
      const next = !prev;
      if (next) {
        setTimeout(() => {
          viajesSectionRef.current?.scrollIntoView({
            behavior: "smooth",
            block: "nearest",
          });
        }, 50);
      }
      return next;
    });
  };

  const seleccionarChofer = async (choferId) => {
    setChoferSeleccionadoId(choferId);
    setNovedadesPorChofer([]);
    setLicenciasPorChofer([]);
    setVistaPagos(null);
    setVistaLicencias(null);
    setMostrarViajesDetalle(false);
    setError("");

    try {
      const detalle = await apiRequest(`/flota/choferes/${choferId}`);
      if (Array.isArray(detalle?.novedades)) {
        setNovedadesPorChofer(detalle.novedades);
      }
      if (Array.isArray(detalle?.licencias)) {
        setLicenciasPorChofer(detalle.licencias);
        setLicenciasPorChoferId((prev) => {
          const next = new Map(prev);
          next.set(Number(choferId), detalle.licencias);
          return next;
        });
      }
      if (Array.isArray(detalle?.viajes)) {
        setViajes((prev) => {
          const otros = prev.filter(
            (v) => Number(v.chofer_id) !== Number(choferId),
          );
          return [...detalle.viajes, ...otros];
        });
      }
    } catch {
      setNovedadesPorChofer([]);
      setLicenciasPorChofer([]);
    }
  };

  const abrirNuevoChofer = () => {
    setChoferEditando(null);
    setFormChofer(EMPTY_CHOFER);
    setErrorChofer("");
    setModalChoferOpen(true);
  };

  const abrirEditarChofer = (ch) => {
    setChoferEditando(ch);
    setFormChofer({
      nombre: ch.nombre || "",
      apellido: ch.apellido || "",
      cuil: ch.cuil || "",
      telefono: ch.telefono || "",
      mail: ch.mail || "",
      fecha_ingreso: ch.fecha_ingreso
        ? String(ch.fecha_ingreso).slice(0, 10)
        : "",
      vencimiento_licencia: ch.vencimiento_licencia
        ? String(ch.vencimiento_licencia).slice(0, 10)
        : "",
      banco: ch.banco || "",
      camion_habitual_id: ch.camion_habitual_id
        ? String(ch.camion_habitual_id)
        : "",
      foto_url: ch.foto_url || "",
    });
    setErrorChofer("");
    setModalChoferOpen(true);
  };

  const abrirModalVencimientoLicencia = (ch) => {
    setChoferLicenciaModal(ch);
    setFechaLicenciaModal(
      ch.vencimiento_licencia
        ? String(ch.vencimiento_licencia).slice(0, 10)
        : "",
    );
    setErrorLicenciaModal("");
  };

  const handleGuardarVencimientoLicencia = async (e) => {
    e.preventDefault();
    if (!choferLicenciaModal?.id) return;

    setErrorLicenciaModal("");
    setGuardandoLicenciaModal(true);

    try {
      const payload = {
        nombre: choferLicenciaModal.nombre || "",
        apellido: choferLicenciaModal.apellido || "",
        cuil: choferLicenciaModal.cuil || "",
        telefono: choferLicenciaModal.telefono || "",
        mail: choferLicenciaModal.mail || "",
        fecha_ingreso: choferLicenciaModal.fecha_ingreso
          ? String(choferLicenciaModal.fecha_ingreso).slice(0, 10)
          : "",
        vencimiento_licencia: fechaLicenciaModal || "",
        banco: choferLicenciaModal.banco || "",
        camion_habitual_id: choferLicenciaModal.camion_habitual_id
          ? String(choferLicenciaModal.camion_habitual_id)
          : "",
        foto_url: choferLicenciaModal.foto_url || "",
      };

      const actualizado = await apiRequest(
        `/flota/choferes/${choferLicenciaModal.id}`,
        {
          method: "PUT",
          body: JSON.stringify(payload),
        },
      );

      const nuevaFecha =
        actualizado?.vencimiento_licencia !== undefined
          ? actualizado.vencimiento_licencia
          : fechaLicenciaModal || null;

      setChoferes((prev) =>
        prev.map((item) =>
          Number(item.id) === Number(choferLicenciaModal.id)
            ? {
                ...(actualizado && typeof actualizado === "object"
                  ? actualizado
                  : item),
                vencimiento_licencia: nuevaFecha,
              }
            : item,
        ),
      );

      setChoferLicenciaModal(null);
    } catch (err) {
      setErrorLicenciaModal(
        err.message || "No se pudo actualizar el vencimiento de licencia",
      );
    } finally {
      setGuardandoLicenciaModal(false);
    }
  };

  const handleBuscarFotoEnPC = async (e) => {
    const archivo = e.target.files?.[0];
    if (!archivo) return;

    setErrorChofer("");
    try {
      const imagenBase64 = await comprimirFotoDesdePC(archivo);
      setFormChofer((prev) => ({ ...prev, foto_url: imagenBase64 }));
    } catch (err) {
      setErrorChofer(err.message || "No se pudo cargar la foto");
    } finally {
      e.target.value = "";
    }
  };

  const handleGuardarChofer = async (e) => {
    e.preventDefault();
    setErrorChofer("");
    setGuardandoChofer(true);

    try {
      const guardado = choferEditando?.id
        ? await apiRequest(`/flota/choferes/${choferEditando.id}`, {
            method: "PUT",
            body: JSON.stringify(formChofer),
          })
        : await apiRequest("/flota/choferes", {
            method: "POST",
            body: JSON.stringify(formChofer),
          });

      await cargarDatos();
      setModalChoferOpen(false);
      if (guardado?.id && choferSeleccionadoId) {
        setChoferSeleccionadoId(guardado.id);
      }
    } catch (err) {
      setErrorChofer(err.message || "No se pudo guardar el chofer");
    } finally {
      setGuardandoChofer(false);
    }
  };

  const handleCambiarEstadoChofer = async (ch, nuevoActivo) => {
    try {
      await apiRequest(`/flota/choferes/${ch.id}/estado`, {
        method: "PATCH",
        body: JSON.stringify({ activo: nuevoActivo }),
      });

      setChoferes((prev) =>
        prev.map((item) =>
          Number(item.id) === Number(ch.id)
            ? { ...item, activo: nuevoActivo }
            : item,
        ),
      );

      if (nuevoActivo === 0) {
        setModalChoferOpen(false);
        if (Number(choferSeleccionadoId) === Number(ch.id)) {
          setChoferSeleccionadoId(null);
        }
      }
    } catch (err) {
      setError(err.message || "No se pudo actualizar el estado del chofer");
    }
  };

  const handleCrearNovedad = async (e) => {
    e.preventDefault();
    if (!choferActivo) return;
    setError("");
    setGuardandoNovedad(true);
    try {
      const payload = {
        ...formNovedad,
        tipo: String(formNovedad.tipo || "ADELANTO").toUpperCase(),
      };
      const creada = await apiRequest(
        `/flota/choferes/${choferActivo.id}/novedades`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        },
      );
      setNovedadesPorChofer((prev) => [creada, ...prev]);
      setFormNovedad({ ...EMPTY_NOVEDAD, tipo: payload.tipo });
      setVistaPagos("historial");
    } catch (err) {
      setError(err.message || "No se pudo registrar el movimiento");
    } finally {
      setGuardandoNovedad(false);
    }
  };

  const handleCrearLicencia = async (e) => {
    e.preventDefault();
    if (!choferActivo) return;
    setError("");
    setGuardandoLicencia(true);
    try {
      const creada = await apiRequest(
        `/flota/choferes/${choferActivo.id}/licencias`,
        {
          method: "POST",
          body: JSON.stringify(formLicencia),
        },
      );
      const actualizadas = [creada, ...licenciasPorChofer];
      setLicenciasPorChofer(actualizadas);
      setLicenciasPorChoferId((prev) => {
        const next = new Map(prev);
        next.set(Number(choferActivo.id), actualizadas);
        return next;
      });
      setFormLicencia(EMPTY_LICENCIA);
      setVistaLicencias("historial");
    } catch (err) {
      setError(err.message || "No se pudo registrar la licencia");
    } finally {
      setGuardandoLicencia(false);
    }
  };

  return (
    <div className="space-y-6">
      <Encabezado
        variante="choferes"
        titulo={
          choferActivo
            ? `${choferActivo.nombre} ${choferActivo.apellido || ""}`.trim()
            : "Choferes"
        }
        izquierdaExtra={
          choferActivo ? (
            <button
              type="button"
              onClick={() => setChoferSeleccionadoId(null)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-semibold bg-white/15 hover:bg-white/25 text-white cursor-pointer transition"
            >
              <ArrowLeft className="w-4 h-4" />
              Choferes
            </button>
          ) : null
        }
        acciones={
          choferActivo ? (
            <div className="flex items-center gap-2 bg-white/95 px-3.5 py-1.5 rounded-2xl text-slate-800 shadow-2xs">
              <Calendar className="w-4 h-4 text-sky-600" />
              <label className="text-xs font-semibold text-slate-600">
                Mes:
              </label>
              <input
                type="month"
                value={mesFiltro}
                onChange={(e) => setMesFiltro(e.target.value)}
                className="text-xs sm:text-sm font-bold text-slate-800 bg-transparent focus:outline-none cursor-pointer"
              />
              {mesFiltro && (
                <button
                  type="button"
                  onClick={() => setMesFiltro("")}
                  className="text-[11px] font-semibold text-sky-700 hover:underline ml-1 cursor-pointer"
                >
                  Todos
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="relative" ref={dropdownInactivosRef}>
                <div className="inline-flex items-center rounded-2xl bg-white border border-slate-200 shadow-2xs overflow-hidden text-xs font-semibold">
                  <span className="px-3 py-2 text-emerald-700 bg-emerald-50/70">
                    {choferesActivos.length}{" "}
                    {choferesActivos.length === 1 ? "activo" : "activos"}
                  </span>

                  <button
                    type="button"
                    onClick={() => setInactivosOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-3 py-2 text-amber-800 bg-amber-50/80 hover:bg-amber-100/80 border-l border-slate-200 transition cursor-pointer"
                  >
                    <span>
                      {choferesInactivos.length}{" "}
                      {choferesInactivos.length === 1
                        ? "inactivo"
                        : "inactivos"}
                    </span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        inactivosOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </div>

                {inactivosOpen && (
                  <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-white border border-slate-200 shadow-xl z-40 overflow-hidden text-slate-800">
                    <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700">
                        Choferes inactivos ({choferesInactivos.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setInactivosOpen(false)}
                        className="text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {choferesInactivos.length === 0 ? (
                      <p className="px-4 py-4 text-xs text-slate-500 text-center">
                        No hay choferes inactivos.
                      </p>
                    ) : (
                      <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                        {choferesInactivos.map((ch) => (
                          <div
                            key={ch.id}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-800 truncate">
                                {ch.nombre} {ch.apellido || ""}
                              </p>
                              {ch.cuil && (
                                <p className="text-[11px] font-mono text-slate-500">
                                  {ch.cuil}
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => handleCambiarEstadoChofer(ch, 1)}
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

              <button
                type="button"
                onClick={abrirNuevoChofer}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-bold bg-emerald-500 hover:bg-emerald-400 text-white shadow-sm transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Nuevo chofer
              </button>

              <button
                type="button"
                onClick={abrirModalSueldos}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-bold bg-sky-600 hover:bg-sky-500 text-white shadow-sm transition cursor-pointer"
              >
                <Wallet className="w-4 h-4" />
                Cargar sueldos
              </button>
            </>
          )
        }
      />

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {!choferActivo ? (
        loading ? (
          <p className="text-sm text-slate-500 py-6">Cargando choferes...</p>
        ) : choferesActivos.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center space-y-3">
            <p className="text-sm text-slate-500">
              No hay choferes activos para mostrar.
            </p>
            <button
              type="button"
              onClick={abrirNuevoChofer}
              className="neuro-btn-add inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Agregar chofer
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {choferesActivos.map((ch, idx) => {
              const camionHab =
                ch.camion_habitual_patente ||
                mapaCamiones.get(Number(ch.camion_habitual_id))?.patente;

              const tieneViajeEnProceso = viajes.some(
                (v) =>
                  Number(v.chofer_id) === Number(ch.id) &&
                  String(v.estado || "").toUpperCase() === "EN_PROCESO",
              );

              const licsChofer = licenciasPorChoferId.get(Number(ch.id)) || [];
              const estaDeLicencia = licsChofer.some((l) =>
                estaDeLicenciaHoy(l),
              );

              const licenciaInfo = estadoVencimientoLicencia(
                ch.vencimiento_licencia,
              );
              const marcoColor =
                ESTILOS_FIGURITA[idx % ESTILOS_FIGURITA.length];

              return (
                <div
                  key={ch.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => seleccionarChofer(ch.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      seleccionarChofer(ch.id);
                    }
                  }}
                  className={`group relative rounded-[28px] p-2 bg-gradient-to-b border-2 shadow-md hover:shadow-xl transform hover:-translate-y-1.5 transition-all duration-300 cursor-pointer flex flex-col ${marcoColor}`}
                >
                  <div className="bg-white rounded-[22px] overflow-hidden flex-1 flex flex-col justify-between shadow-inner">
                    <div>
                      <div className="relative h-48 w-full bg-slate-100 overflow-hidden border-b border-slate-200">
                        <AvatarChofer
                          chofer={ch}
                          className="w-full h-full group-hover:scale-105 transition-transform duration-500"
                        />

                        {tieneViajeEnProceso && (
                          <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-400 text-slate-950 shadow">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-950 animate-ping" />
                            EN RUTA
                          </span>
                        )}

                        <div className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-900/85 backdrop-blur-xs text-white text-xs font-extrabold shadow">
                          <Truck className="w-3.5 h-3.5 text-sky-400" />
                          <span>{camionHab || "Sin camión"}</span>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            abrirEditarChofer(ch);
                          }}
                          title="Editar chofer o foto"
                          className="absolute top-2.5 right-2.5 p-2 rounded-xl bg-white/90 hover:bg-white text-slate-700 shadow-sm opacity-90 hover:opacity-100 transition cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="px-3.5 pt-3 pb-2 text-center border-b border-slate-100">
                        <p className="text-xs font-bold uppercase tracking-wider text-sky-700 truncate">
                          {ch.apellido || "Chofer"}
                        </p>
                        <div className="flex items-center justify-center gap-1.5">
                          <h2 className="text-lg font-black text-slate-900 leading-tight truncate">
                            {ch.nombre}
                          </h2>
                          {estaDeLicencia && <CruzLicencia />}
                        </div>
                        {ch.cuil && (
                          <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                            CUIL: {ch.cuil}
                          </p>
                        )}
                      </div>

                      <div className="px-3.5 py-2.5 space-y-1.5 text-xs text-slate-600">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400 flex items-center gap-1 shrink-0">
                            <Phone className="w-3.5 h-3.5 text-sky-600" />
                            Tel:
                          </span>
                          <span className="font-semibold text-slate-800 truncate">
                            {ch.telefono || "-"}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400 flex items-center gap-1 shrink-0">
                            <Mail className="w-3.5 h-3.5 text-sky-600" />
                            Mail:
                          </span>
                          <span className="font-medium text-slate-700 truncate">
                            {ch.mail || "-"}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400 flex items-center gap-1 shrink-0">
                            <Calendar className="w-3.5 h-3.5 text-sky-600" />
                            Ingreso:
                          </span>
                          <span className="font-semibold text-slate-700">
                            {formatearFecha(ch.fecha_ingreso)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-400 flex items-center gap-1 shrink-0">
                            <UserCheck className="w-3.5 h-3.5 text-sky-600" />
                            Antigüedad:
                          </span>
                          <span className="font-bold text-sky-800 truncate">
                            {calcularAntiguedad(ch.fecha_ingreso)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="p-3 pt-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          abrirModalVencimientoLicencia(ch);
                        }}
                        title="Editar vencimiento de licencia de conducir"
                        className={`group/lic w-full rounded-2xl border-2 px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${licenciaInfo.boxClass}`}
                      >
                        <div className="min-w-0">
                          <p className="text-[10px] font-extrabold uppercase tracking-wider opacity-75 flex items-center gap-1">
                            {licenciaInfo.vencida ? (
                              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                            )}
                            Venc. Licencia de conducir
                          </p>
                          <p className="text-sm font-black tracking-tight mt-0.5">
                            {formatearFecha(ch.vencimiento_licencia)}
                          </p>
                        </div>

                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 transition-colors ${licenciaInfo.badgeClass}`}
                        >
                          {licenciaInfo.label}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="space-y-5">
          <div className="rounded-2xl bg-slate-50 border border-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-sm text-slate-700">
              <Gauge className="w-4 h-4 text-slate-500 shrink-0" />
              <span>
                Kilómetros realizados:{" "}
                <strong className="font-mono text-slate-900">
                  {totalKmMes.toLocaleString("es-AR")} km
                </strong>
              </span>
              <span className="text-xs text-slate-500">
                ({viajesChoferMes.length}{" "}
                {viajesChoferMes.length === 1 ? "viaje" : "viajes"})
              </span>
              {totalKmZonaFriaMes > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-800 bg-cyan-50 border border-cyan-200 px-2 py-0.5 rounded-full">
                  <Snowflake className="w-3 h-3" />
                  Fría: {totalKmZonaFriaMes.toLocaleString("es-AR")} km
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={toggleVerViajes}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 transition cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              {mostrarViajesDetalle ? "Ocultar viajes" : "Ver viajes"}
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-3xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-6 shadow-sm flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-100">
                  Sueldo, adelanto y viáticos
                </span>
                <Wallet className="w-5 h-5 text-emerald-200" />
              </div>

              <p className="text-3xl font-black font-mono">
                {formatearMoneda(totalPagosMes)}
              </p>

              <div className="pt-3 border-t border-white/15 flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={toggleHistorialPagos}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-bold transition cursor-pointer ${
                    vistaPagos === "historial"
                      ? "bg-white text-emerald-900"
                      : "bg-white/15 hover:bg-white/25 text-white"
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  Ver historial
                </button>

                <button
                  type="button"
                  onClick={() => abrirFormNovedad("ADELANTO")}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-bold transition cursor-pointer ${
                    vistaPagos === "form" && formNovedad.tipo === "ADELANTO"
                      ? "bg-white text-emerald-900"
                      : "bg-white/15 hover:bg-white/25 text-white"
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Cargar adelanto
                </button>

                <button
                  type="button"
                  onClick={() => abrirFormNovedad("VIATICO")}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-bold transition cursor-pointer ${
                    vistaPagos === "form" && formNovedad.tipo === "VIATICO"
                      ? "bg-white text-emerald-900"
                      : "bg-white/15 hover:bg-white/25 text-white"
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Cargar viático
                </button>
              </div>
            </div>

            <div className="rounded-3xl bg-gradient-to-br from-amber-500 to-orange-600 text-white p-6 shadow-sm flex flex-col justify-between space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-amber-100">
                  Licencias activas
                </span>
                <FileText className="w-5 h-5 text-amber-100" />
              </div>

              <div>
                {licenciaActivaHoy && progresoLicenciaActiva ? (
                  <>
                    <p className="text-2xl sm:text-3xl font-black leading-tight">
                      Tomados: {progresoLicenciaActiva.diasTomados}{" "}
                      {progresoLicenciaActiva.diasTomados === 1
                        ? "día"
                        : "días"}
                    </p>
                    <p className="mt-1 text-sm font-bold text-amber-50">
                      {progresoLicenciaActiva.diasRestantes != null
                        ? `Quedan: ${progresoLicenciaActiva.diasRestantes} ${progresoLicenciaActiva.diasRestantes === 1 ? "día" : "días"} (hasta ${formatearFecha(licenciaActivaHoy.fecha_fin)})`
                        : "Sin fecha final cargada"}
                    </p>
                    <p className="mt-1.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-950/75 text-rose-100 text-[11px] font-bold">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                      {licenciaActivaHoy.diagnostico}
                      {licenciasActivasHoy.length > 1
                        ? ` (+${licenciasActivasHoy.length - 1} activa más)`
                        : ""}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-3xl font-black">0 activas</p>
                    <p className="mt-1.5 text-xs text-amber-100">
                      Sin licencia activa hoy
                    </p>
                  </>
                )}
              </div>

              <div className="pt-3 border-t border-white/15 flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => toggleVistaLicencias("historial")}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-bold transition cursor-pointer ${
                    vistaLicencias === "historial"
                      ? "bg-white text-amber-900"
                      : "bg-white/15 hover:bg-white/25 text-white"
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  Ver historial
                </button>

                <button
                  type="button"
                  onClick={() => toggleVistaLicencias("form")}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl font-bold transition cursor-pointer ${
                    vistaLicencias === "form"
                      ? "bg-white text-amber-900"
                      : "bg-white/15 hover:bg-white/25 text-white"
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Cargar licencia
                </button>
              </div>
            </div>
          </div>

          {(vistaPagos || vistaLicencias) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              <div className="space-y-4">
                {vistaPagos === "form" && (
                  <div className="bg-white rounded-3xl border border-emerald-200 shadow-xs p-5 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                      <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                        <Wallet className="w-4 h-4 text-emerald-600" />
                        Cargar{" "}
                        {(
                          ETIQUETA_TIPO_NOVEDAD[formNovedad.tipo] ||
                          formNovedad.tipo
                        ).toLowerCase()}
                      </h2>
                      <button
                        type="button"
                        onClick={() => setVistaPagos(null)}
                        className="text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <form
                      onSubmit={handleCrearNovedad}
                      className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs"
                    >
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Fecha
                        </label>
                        <input
                          type="date"
                          required
                          value={formNovedad.fecha}
                          onChange={(e) =>
                            setFormNovedad({
                              ...formNovedad,
                              fecha: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Monto $
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          required
                          placeholder="0.00"
                          value={formNovedad.monto}
                          onChange={(e) =>
                            setFormNovedad({
                              ...formNovedad,
                              monto: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Observaciones
                        </label>
                        <input
                          type="text"
                          placeholder="Opcional"
                          value={formNovedad.observaciones}
                          onChange={(e) =>
                            setFormNovedad({
                              ...formNovedad,
                              observaciones: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
                        />
                      </div>
                      <div className="sm:col-span-2 flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setVistaPagos(null)}
                          className="px-3 py-1.5 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={guardandoNovedad}
                          className="neuro-btn-add px-4 py-1.5 rounded-xl text-white font-semibold cursor-pointer"
                        >
                          {guardandoNovedad ? "Guardando..." : "Guardar"}
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {vistaPagos === "historial" && (
                  <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                      <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                        <Wallet className="w-4 h-4 text-emerald-600" />
                        Historial de sueldos, adelantos y viáticos
                      </h2>
                      <button
                        type="button"
                        onClick={() => setVistaPagos(null)}
                        className="text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {pagosChoferMes.length === 0 ? (
                      <p className="text-sm text-slate-500 py-3 text-center">
                        No hay movimientos registrados en este período.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {pagosChoferMes.map((n) => (
                          <div
                            key={n.id}
                            className="py-2.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-slate-800 truncate">
                                {ETIQUETA_TIPO_NOVEDAD[n.tipo] || n.tipo} ·{" "}
                                {formatearFecha(n.fecha)}
                              </p>
                              {n.observaciones && (
                                <p className="text-xs text-slate-500 truncate">
                                  {n.observaciones}
                                </p>
                              )}
                            </div>
                            <span className="font-extrabold font-mono text-emerald-700 shrink-0">
                              {formatearMoneda(n.monto)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-4">
                {vistaLicencias === "form" && (
                  <div className="bg-white rounded-3xl border border-amber-200 shadow-xs p-5 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                      <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                        <FileText className="w-4 h-4 text-amber-600" />
                        Cargar licencia
                      </h2>
                      <button
                        type="button"
                        onClick={() => setVistaLicencias(null)}
                        className="text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <form
                      onSubmit={handleCrearLicencia}
                      className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs"
                    >
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Fecha de inicio *
                        </label>
                        <input
                          type="date"
                          required
                          value={formLicencia.fecha_inicio}
                          onChange={(e) =>
                            setFormLicencia({
                              ...formLicencia,
                              fecha_inicio: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Fecha final
                        </label>
                        <input
                          type="date"
                          value={formLicencia.fecha_fin}
                          onChange={(e) =>
                            setFormLicencia({
                              ...formLicencia,
                              fecha_fin: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Diagnóstico *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="Detalle o diagnóstico de la licencia"
                          value={formLicencia.diagnostico}
                          onChange={(e) =>
                            setFormLicencia({
                              ...formLicencia,
                              diagnostico: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-xl bg-white border border-slate-200"
                        />
                      </div>
                      <div className="sm:col-span-2 flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setVistaLicencias(null)}
                          className="px-3 py-1.5 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={guardandoLicencia}
                          className="neuro-btn-add px-4 py-1.5 rounded-xl text-white font-semibold cursor-pointer"
                        >
                          {guardandoLicencia ? "Guardando..." : "Guardar"}
                        </button>
                      </div>
                    </form>
                  </div>
                )}

                {vistaLicencias === "historial" && (
                  <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                      <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                        <FileText className="w-4 h-4 text-amber-600" />
                        Historial de licencias
                      </h2>
                      <button
                        type="button"
                        onClick={() => setVistaLicencias(null)}
                        className="text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {licenciasChoferMes.length === 0 ? (
                      <p className="text-sm text-slate-500 py-3 text-center">
                        No hay licencias registradas en este período.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {licenciasChoferMes.map((lic) => {
                          const diasLic = calcularDiasLicencia(lic);
                          const activaHoy = estaDeLicenciaHoy(lic);
                          return (
                            <div
                              key={lic.id}
                              className="py-2.5 flex items-start justify-between gap-3 text-xs sm:text-sm"
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="font-bold text-slate-800">
                                    {lic.diagnostico}
                                  </p>
                                  {activaHoy && (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-700">
                                      Activa hoy
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-slate-500">
                                  {formatearFecha(lic.fecha_inicio)}
                                  {lic.fecha_fin
                                    ? ` → ${formatearFecha(lic.fecha_fin)}`
                                    : " · En curso"}
                                </p>
                              </div>
                              <span className="font-bold text-amber-700 shrink-0">
                                {diasLic} {diasLic === 1 ? "día" : "días"}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {mostrarViajesDetalle && (
            <div
              ref={viajesSectionRef}
              className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-4"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <Truck className="w-4 h-4 text-sky-600" />
                  Viajes ({viajesChoferMes.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setMostrarViajesDetalle(false)}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {viajesChoferMes.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">
                  No hay viajes registrados en este período.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400">
                        <th className="py-2 pr-3">Fecha</th>
                        <th className="py-2 px-3">Cliente / Unidad</th>
                        <th className="py-2 px-3 text-right">KM</th>
                        <th className="py-2 pl-3 text-right">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                      {viajesChoferMes.map((v) => (
                        <tr key={v.id} className="hover:bg-slate-50">
                          <td className="py-3 pr-3 font-semibold text-slate-800 whitespace-nowrap">
                            {formatearFecha(v.fecha_inicio_viaje)}
                          </td>
                          <td className="py-3 px-3">
                            <p className="font-semibold text-slate-800">
                              {v.cliente_nombre || "Sin cliente"}
                            </p>
                            <p className="text-xs text-slate-500">
                              {v.camion_patente ||
                                (v.camion_id
                                  ? `Camión #${v.camion_id}`
                                  : "Sin unidad")}
                            </p>
                          </td>
                          <td className="py-3 px-3 text-right font-mono whitespace-nowrap">
                            <p className="font-bold text-slate-800">
                              {v.kilometros_totales != null
                                ? `${Number(v.kilometros_totales).toLocaleString("es-AR")} km`
                                : "-"}
                            </p>
                            {Number(v.km_zona_fria || 0) > 0 && (
                              <p className="text-[11px] text-cyan-700 font-semibold">
                                Fría:{" "}
                                {Number(v.km_zona_fria).toLocaleString("es-AR")}{" "}
                                km
                              </p>
                            )}
                          </td>
                          <td className="py-3 pl-3 text-right whitespace-nowrap">
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-100 text-sky-800">
                              {String(v.estado || "").replace("_", " ")}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {choferLicenciaModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-3xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-emerald-50/70">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700" />
                Vencimiento de licencia de conducir
              </h2>
              <button
                type="button"
                onClick={() => setChoferLicenciaModal(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleGuardarVencimientoLicencia}
              className="p-5 space-y-4"
            >
              <p className="text-sm font-bold text-slate-800">
                {choferLicenciaModal.nombre}{" "}
                {choferLicenciaModal.apellido || ""}
              </p>

              {errorLicenciaModal && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {errorLicenciaModal}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-emerald-900 mb-1">
                  Nueva fecha de vencimiento
                </label>
                <input
                  type="date"
                  value={fechaLicenciaModal}
                  onChange={(e) => setFechaLicenciaModal(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-2xl border-2 border-emerald-300 bg-emerald-50/40 text-sm font-semibold text-slate-800"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setChoferLicenciaModal(null)}
                  className="px-4 py-2 rounded-2xl text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoLicenciaModal}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {guardandoLicenciaModal ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalSueldosOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-2xl rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto max-h-[90vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-slate-50/70 shrink-0">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-sky-700" />
                  Cargar sueldos
                </h2>
                <div className="flex items-center gap-1.5 bg-white border border-slate-200 px-2.5 py-1 rounded-xl text-xs">
                  <Calendar className="w-3.5 h-3.5 text-sky-600" />
                  <label className="font-semibold text-slate-600">Mes:</label>
                  <input
                    type="month"
                    value={mesSueldos}
                    onChange={(e) => setMesSueldos(e.target.value)}
                    className="font-bold text-slate-800 bg-transparent focus:outline-none cursor-pointer"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => setModalSueldosOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleGuardarSueldosMasivos}
              className="flex-1 overflow-y-auto p-5 space-y-4"
            >
              {errorSueldos && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {errorSueldos}
                </div>
              )}

              {choferesActivos.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-6">
                  No hay choferes activos.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                  {choferesActivos.map((ch) => (
                    <div
                      key={ch.id}
                      className="px-4 py-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-800 truncate">
                          {ch.nombre} {ch.apellido || ""}
                        </p>
                        {ch.cuil && (
                          <p className="text-[11px] font-mono text-slate-500">
                            CUIL: {ch.cuil}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                        <input
                          type="text"
                          placeholder="Observación (opcional)"
                          value={obsSueldos[ch.id] ?? ""}
                          onChange={(e) =>
                            setObsSueldos((prev) => ({
                              ...prev,
                              [ch.id]: e.target.value,
                            }))
                          }
                          className="w-full sm:w-44 px-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                        />
                        <div className="relative flex items-center">
                          <span className="absolute left-3 text-xs font-bold text-slate-400">
                            $
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="0.00"
                            value={montosSueldos[ch.id] ?? ""}
                            onChange={(e) =>
                              setMontosSueldos((prev) => ({
                                ...prev,
                                [ch.id]: e.target.value,
                              }))
                            }
                            className="w-full sm:w-36 pl-7 pr-3 py-1.5 rounded-xl border border-slate-200 text-sm font-mono font-bold text-slate-800 text-right"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
                <div className="text-sm font-bold text-slate-700">
                  Total a cargar:{" "}
                  <span className="font-mono text-emerald-700">
                    {formatearMoneda(totalSueldosModal)}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalSueldosOpen(false)}
                    className="px-4 py-2 rounded-2xl text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardandoSueldos}
                    className="neuro-btn-add inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    {guardandoSueldos ? "Guardando..." : "Guardar sueldos"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalChoferOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-xl rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-sky-700" />
                {choferEditando ? "Editar chofer" : "Nuevo chofer"}
              </h2>
              <button
                type="button"
                onClick={() => setModalChoferOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleGuardarChofer} className="p-5 space-y-4">
              {errorChofer && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
                  {errorChofer}
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-center gap-4 p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="w-24 h-24 rounded-2xl overflow-hidden border-2 border-white shadow-sm shrink-0">
                  <AvatarChofer chofer={formChofer} className="w-full h-full" />
                </div>

                <div className="flex-1 w-full space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleBuscarFotoEnPC}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Buscar foto en PC
                    </button>

                    {formChofer.foto_url && (
                      <button
                        type="button"
                        onClick={() =>
                          setFormChofer((prev) => ({ ...prev, foto_url: "" }))
                        }
                        className="px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        Quitar foto
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    La imagen se optimiza y queda guardada en la base de datos
                    al tocar Guardar.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nombre *
                  </label>
                  <input
                    type="text"
                    required
                    value={formChofer.nombre}
                    onChange={(e) =>
                      setFormChofer({ ...formChofer, nombre: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Apellido
                  </label>
                  <input
                    type="text"
                    value={formChofer.apellido}
                    onChange={(e) =>
                      setFormChofer({ ...formChofer, apellido: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    CUIL
                  </label>
                  <input
                    type="text"
                    value={formChofer.cuil}
                    onChange={(e) =>
                      setFormChofer({ ...formChofer, cuil: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Teléfono
                  </label>
                  <input
                    type="text"
                    value={formChofer.telefono}
                    onChange={(e) =>
                      setFormChofer({ ...formChofer, telefono: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={formChofer.mail}
                    onChange={(e) =>
                      setFormChofer({ ...formChofer, mail: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Fecha de ingreso
                  </label>
                  <input
                    type="date"
                    value={formChofer.fecha_ingreso}
                    onChange={(e) =>
                      setFormChofer({
                        ...formChofer,
                        fecha_ingreso: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-amber-800 mb-1">
                    Vencimiento de licencia de conducir
                  </label>
                  <input
                    type="date"
                    value={formChofer.vencimiento_licencia}
                    onChange={(e) =>
                      setFormChofer({
                        ...formChofer,
                        vencimiento_licencia: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border-2 border-amber-300 bg-amber-50/40 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Camión habitual
                  </label>
                  <select
                    value={formChofer.camion_habitual_id}
                    onChange={(e) =>
                      setFormChofer({
                        ...formChofer,
                        camion_habitual_id: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="">Sin asignar...</option>
                    {camiones.map((cm) => (
                      <option key={cm.id} value={cm.id}>
                        {cm.patente}{" "}
                        {cm.marca_modelo ? `· ${cm.marca_modelo}` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Banco / Cuenta / CBU
                </label>
                <input
                  type="text"
                  value={formChofer.banco}
                  onChange={(e) =>
                    setFormChofer({
                      ...formChofer,
                      banco: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-sm"
                />
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                {choferEditando ? (
                  <button
                    type="button"
                    onClick={() => handleCambiarEstadoChofer(choferEditando, 0)}
                    className="px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-semibold bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 cursor-pointer"
                  >
                    Dejar inactivo
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalChoferOpen(false)}
                    className="px-4 py-2 rounded-2xl text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={guardandoChofer}
                    className="neuro-btn-add inline-flex items-center gap-2 px-4 py-2 rounded-2xl text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
                  >
                    <Save className="w-4 h-4" />
                    {guardandoChofer ? "Guardando..." : "Guardar"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
