import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Fuel,
  ListOrdered,
  Pencil,
  Plus,
  Scale,
  Search,
  Trash2,
  Truck,
  Wrench,
  X,
} from "lucide-react";
import { useLocation } from "react-router-dom";
import { apiRequest } from "../api/client";
import BuscadorProveedor from "../components/BuscadorProveedor";

const TIPOS_PAGO = ["TRANSFERENCIA", "CHEQUE", "ECHEQ"];

function hoyISO() {
  const ahora = new Date();
  return `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, "0")}-${String(ahora.getDate()).padStart(2, "0")}`;
}

function mesActualISO() {
  return hoyISO().slice(0, 7);
}

function rangoSemanaDeFecha(fechaBaseISO) {
  const base = parseFechaLocal(fechaBaseISO) || new Date();
  const dia = base.getDay();
  const diff = dia === 0 ? -6 : 1 - dia;
  const lunes = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() + diff,
  );
  const domingo = new Date(
    lunes.getFullYear(),
    lunes.getMonth(),
    lunes.getDate() + 6,
  );
  const aISO = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { desde: aISO(lunes), hasta: aISO(domingo) };
}

function parseFechaLocal(fecha) {
  if (!fecha) return null;
  const str = String(fecha).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d;
}

function toFechaISO(fecha) {
  const d = parseFechaLocal(fecha);
  if (!d) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatearFecha(fecha) {
  if (!fecha) return "-";
  const d = parseFechaLocal(fecha);
  if (!d) return String(fecha);
  return d.toLocaleDateString("es-AR");
}

function formatearMoneda(valor) {
  return Number(valor || 0).toLocaleString("es-AR", {
    style: "currency",
    currency: "ARS",
    maximumFractionDigits: 2,
  });
}

function formatearSaldoConSigno(valor) {
  const num = Number(valor || 0);
  if (num > 0) return `+${formatearMoneda(num)}`;
  if (num < 0) return `-${formatearMoneda(Math.abs(num))}`;
  return formatearMoneda(0);
}

function toNum(v) {
  if (v == null || v === "") return 0;
  const n = Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

function esTipoCheque(tipo) {
  return ["CHEQUE", "ECHEQ"].includes(String(tipo || "").toUpperCase());
}

function nuevaFilaPago(tipo_pago = "TRANSFERENCIA", importe = "") {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    tipo_pago: TIPOS_PAGO.includes(tipo_pago) ? tipo_pago : "TRANSFERENCIA",
    importe: importe === "" ? "" : String(importe),
    numero_comprobante: "",
    banco: "",
    fecha_vencimiento: "",
  };
}

function desglosePrefactura(pf) {
  const total = toNum(pf?.importe_total);
  const netoRaw = toNum(pf?.importe_neto ?? pf?.importe);
  const iva = toNum(pf?.iva_monto);
  if (total > 0) {
    const neto = netoRaw > 0 ? netoRaw : Math.max(0, total - iva);
    return { neto, iva, total };
  }
  const calcTotal = netoRaw + iva;
  return { neto: netoRaw, iva, total: calcTotal };
}

function montoDeViaje(v) {
  if (Array.isArray(v?.prefacturas) && v.prefacturas.length > 0) {
    const total = v.prefacturas.reduce(
      (acc, pf) => acc + desglosePrefactura(pf).total,
      0,
    );
    if (total > 0) return Number(total.toFixed(2));
  }
  const fallback = toNum(v?.prefactura_importe_total ?? v?.importe_total ?? 0);
  return Number(fallback.toFixed(2));
}

function ivaDeViaje(v) {
  if (Array.isArray(v?.prefacturas) && v.prefacturas.length > 0) {
    const sum = v.prefacturas.reduce(
      (acc, pf) => acc + desglosePrefactura(pf).iva,
      0,
    );
    return Number(sum.toFixed(2));
  }
  return Number(toNum(v?.prefactura_iva_monto ?? 0).toFixed(2));
}

function prefacturaIdsDeViaje(v) {
  if (!Array.isArray(v?.prefacturas)) return [];
  return v.prefacturas
    .map((pf) => Number(pf?.id))
    .filter((id) => Number.isFinite(id) && id > 0);
}

function montoDeService(s) {
  const raw = s?.importe_total ?? s?.costo ?? s?.importe ?? 0;
  const num = Number(raw);
  return Number.isFinite(num) ? num : 0;
}

function calcularDesgloseIvaOrden(valorIngresado, condicionIva, ivaOtroPct) {
  const monto = Math.max(0, Number(valorIngresado) || 0);
  if (condicionIva === "INCLUIDO_21") {
    const neto = Number((monto / 1.21).toFixed(2));
    const iva = Number((monto - neto).toFixed(2));
    return {
      importe_neto: neto,
      iva_monto: iva,
      importe_total: Number(monto.toFixed(2)),
      iva_porcentaje: 21,
      computa_iva: 1,
    };
  }
  if (condicionIva === "OTRO_IVA") {
    const pct = Math.max(0, Number(ivaOtroPct) || 0);
    const neto = Number(monto.toFixed(2));
    const iva = Number(((neto * pct) / 100).toFixed(2));
    return {
      importe_neto: neto,
      iva_monto: iva,
      importe_total: Number((neto + iva).toFixed(2)),
      iva_porcentaje: pct,
      computa_iva: pct > 0 ? 1 : 0,
    };
  }
  return {
    importe_neto: Number(monto.toFixed(2)),
    iva_monto: 0,
    importe_total: Number(monto.toFixed(2)),
    iva_porcentaje: 0,
    computa_iva: 0,
  };
}

function estaViajeSaldado(v) {
  if (Number(v?.saldado ?? 0) === 1 || v?.saldado === true) return true;
  if (Number(v?.cobrado ?? 0) === 1 || v?.cobrado === true) return true;
  if (String(v?.estado_cobro || "").toUpperCase() === "COBRADO") return true;
  if (Array.isArray(v?.prefacturas) && v.prefacturas.length > 0) {
    return v.prefacturas.some(
      (pf) =>
        String(pf?.estado_cobro || "").toUpperCase() === "COBRADO" ||
        String(pf?.estado || "").toUpperCase() === "COBRADA",
    );
  }
  return false;
}

function estaConsumoPagado(c) {
  if (Number(c?.pagado ?? 1) === 0 || c?.pagado === false) return false;
  if (String(c?.estado_pago || "").toUpperCase() === "PENDIENTE") return false;
  return true;
}

function clasificarConceptoSalida(op) {
  const texto =
    `${op.tipo_concepto || ""} ${op.concepto || ""} ${op.observaciones || ""} ${op.proveedor_rubro || ""}`.toUpperCase();
  if (texto.includes("REPARAC")) return "REPARACIÓN";
  if (texto.includes("SERVICE")) return "SERVICE";
  if (texto.includes("SEGURO")) return "SEGURO";
  if (texto.includes("VTV")) return "VTV";
  if (texto.includes("HABILITAC")) return "HABILITACIÓN";
  if (texto.includes("COMBUSTIBLE") || texto.includes("GASOIL"))
    return "COMBUSTIBLE";
  return op.proveedor_nombre || "GASTO";
}

function resumirSalidaOrden(op, mapaCamiones) {
  const rubro = clasificarConceptoSalida(op);
  const camionLabel =
    op.camion_marca_modelo ||
    op.camion_patente ||
    (op.camion_id ? mapaCamiones.get(Number(op.camion_id)) : "") ||
    "";

  if (rubro === "REPARACIÓN" || rubro === "SERVICE") {
    const tipoDetalle =
      op.detalle_servicio ||
      op.concepto ||
      (rubro === "REPARACIÓN" ? "Reparación" : "Service");
    return {
      rubro,
      detalle: `${tipoDetalle}${camionLabel ? ` · ${camionLabel}` : ""}`,
    };
  }

  if (rubro === "SEGURO" || rubro === "VTV" || rubro === "HABILITACIÓN") {
    return {
      rubro,
      detalle: `${rubro.toLowerCase()}${camionLabel ? ` · ${camionLabel}` : op.proveedor_nombre ? ` · ${op.proveedor_nombre}` : ""}`,
    };
  }

  const base = op.proveedor_nombre || op.concepto || "Gasto";
  return {
    rubro,
    detalle: `${base}${camionLabel ? ` · ${camionLabel}` : ""}`,
  };
}

function prorratearSeleccionServices(
  idsSeleccionados,
  servicesMap,
  importeTotal,
) {
  const total = Math.max(0, Number(importeTotal) || 0);
  let restante = Number(total.toFixed(2));
  const resultado = {};

  for (const rawId of idsSeleccionados) {
    const id = Number(rawId);
    const srv = servicesMap.get(id);
    const tope = Math.max(0, Number(srv?.saldo_pendiente ?? 0));
    const asignado = Number(Math.min(tope, restante).toFixed(2));
    resultado[id] = asignado;
    restante = Math.max(0, Number((restante - asignado).toFixed(2)));
  }

  return resultado;
}

const EMPTY_ORDEN_PAGO = {
  modo: "GASTO",
  consumo_id: null,
  proveedor_modo: "SIN_PROVEEDOR",
  proveedor_id: "",
  camion_id: "",
  cisterna_id: "",
  fecha: hoyISO(),
  metodo_pago: "TRANSFERENCIA",
  condicion_iva: "INCLUIDO_21",
  iva_otro_pct: "10.5",
  numero_referencia: "",
  banco: "",
  fecha_vencimiento: "",
  importe_total: "",
  observaciones: "",
  services_seleccionados: {},
};

export default function FinanzasPage() {
  const [clientes, setClientes] = useState([]);
  const [proveedores, setProveedores] = useState([]);
  const [choferes, setChoferes] = useState([]);
  const [camiones, setCamiones] = useState([]);
  const [cisternas, setCisternas] = useState([]);
  const [estaciones, setEstaciones] = useState([]);
  const [viajes, setViajes] = useState([]);
  const [consumos, setConsumos] = useState([]);
  const [services, setServices] = useState([]);
  const [ordenesPago, setOrdenesPago] = useState([]);
  const [novedadesChofer, setNovedadesChofer] = useState([]);
  const location = useLocation();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [avisoOk, setAvisoOk] = useState("");

  const [tab, setTab] = useState("resumen");

  const [frecuenciaResumen, setFrecuenciaResumen] = useState("mensual");
  const [mesResumen, setMesResumen] = useState(mesActualISO);
  const [fechaRefSemana, setFechaRefSemana] = useState(hoyISO);
  const [fechaDiaResumen, setFechaDiaResumen] = useState(hoyISO);

  const [clienteExpandidoId, setClienteExpandidoId] = useState(null);

  // Saldar cuenta con múltiples métodos de pago
  const [confirmSaldarCuenta, setConfirmSaldarCuenta] = useState(null);
  const [filasPagoSaldar, setFilasPagoSaldar] = useState(() => [
    nuevaFilaPago("TRANSFERENCIA", ""),
  ]);
  const [obsSaldar, setObsSaldar] = useState("");
  const [saldandoClienteId, setSaldandoClienteId] = useState(null);

  // Cobrar viaje individual con múltiples métodos de pago
  const [viajeACobrar, setViajeACobrar] = useState(null);
  const [fechaCobroViaje, setFechaCobroViaje] = useState(() => hoyISO());
  const [filasPagoViaje, setFilasPagoViaje] = useState(() => [
    nuevaFilaPago("TRANSFERENCIA", ""),
  ]);
  const [obsCobroViaje, setObsCobroViaje] = useState("");
  const [guardandoCobroViaje, setGuardandoCobroViaje] = useState(false);

  const [modalPagoOpen, setModalPagoOpen] = useState(false);
  const [formPago, setFormPago] = useState(EMPTY_ORDEN_PAGO);
  const [mostrarObsPago, setMostrarObsPago] = useState(false);
  const [guardandoPago, setGuardandoPago] = useState(false);

  const [editObsOrdenId, setEditObsOrdenId] = useState(null);
  const [textoObsOrden, setTextoObsOrden] = useState("");
  const [guardandoObsOrdenId, setGuardandoObsOrdenId] = useState(null);

  const cargarTodo = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [
        clis,
        provs,
        chs,
        cams,
        cists,
        ests,
        vjs,
        cons,
        srvs,
        ordenes,
        novs,
      ] = await Promise.all([
        apiRequest("/catalogos/clientes").catch(() => []),
        apiRequest("/catalogos/proveedores").catch(() => []),
        apiRequest("/flota/choferes?incluirInactivos=1").catch(() =>
          apiRequest("/flota/choferes").catch(() => []),
        ),
        apiRequest("/flota/camiones").catch(() =>
          apiRequest("/catalogos/camiones").catch(() => []),
        ),
        apiRequest("/flota/cisternas").catch(() =>
          apiRequest("/catalogos/cisternas").catch(() => []),
        ),
        apiRequest("/catalogos/estaciones-cliente").catch(() => []),
        apiRequest("/viajes").catch(() => []),
        apiRequest("/flota/consumos").catch(() => []),
        apiRequest("/flota/services").catch(() => []),
        apiRequest("/finanzas/ordenes-pago").catch(() => []),
        apiRequest("/finanzas/novedades-chofer").catch(() =>
          apiRequest("/flota/novedades-chofer").catch(() =>
            apiRequest("/choferes/novedades-chofer").catch(() => []),
          ),
        ),
      ]);

      setClientes(Array.isArray(clis) ? clis : []);
      setProveedores(Array.isArray(provs) ? provs : []);
      setChoferes(Array.isArray(chs) ? chs : []);
      setCamiones(Array.isArray(cams) ? cams : []);
      setCisternas(Array.isArray(cists) ? cists : []);
      setEstaciones(Array.isArray(ests) ? ests : []);
      setViajes(Array.isArray(vjs) ? vjs : []);
      setConsumos(Array.isArray(cons) ? cons : []);
      setServices(Array.isArray(srvs) ? srvs : []);
      setOrdenesPago(Array.isArray(ordenes) ? ordenes : []);
      setNovedadesChofer(Array.isArray(novs) ? novs : []);
    } catch (err) {
      setError(err.message || "No se pudieron cargar los datos de finanzas");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    cargarTodo();
  }, [cargarTodo]);

  const mapaClientes = useMemo(
    () => new Map(clientes.map((c) => [Number(c.id), c])),
    [clientes],
  );
  const mapaProveedores = useMemo(
    () => new Map(proveedores.map((p) => [Number(p.id), p])),
    [proveedores],
  );
  const mapaChoferes = useMemo(
    () =>
      new Map(
        choferes.map((c) => [
          Number(c.id),
          `${c.nombre || ""} ${c.apellido || ""}`.trim() || `Chofer #${c.id}`,
        ]),
      ),
    [choferes],
  );
  const mapaCamiones = useMemo(
    () =>
      new Map(
        camiones.map((cm) => [
          Number(cm.id),
          cm.patente || cm.marca_modelo || cm.dominio || `Camión #${cm.id}`,
        ]),
      ),
    [camiones],
  );
  const mapaCisternas = useMemo(
    () =>
      new Map(
        cisternas.map((ci) => [
          Number(ci.id),
          ci.patente || ci.marca_modelo || `Cisterna #${ci.id}`,
        ]),
      ),
    [cisternas],
  );

  const etiquetaCamion = useCallback(
    (item) =>
      item?.camion_patente ||
      mapaCamiones.get(Number(item?.camion_id)) ||
      item?.camion_marca_modelo ||
      `Camión #${item?.camion_id}`,
    [mapaCamiones],
  );

  const describirUnidadService = useCallback(
    (s) => {
      if (s?.cisterna_id) {
        const patente =
          s.cisterna_patente ||
          mapaCisternas.get(Number(s.cisterna_id)) ||
          `Cisterna #${s.cisterna_id}`;
        return `Cisterna · ${patente}`;
      }
      if (s?.camion_id) {
        const patente =
          s.camion_patente ||
          mapaCamiones.get(Number(s.camion_id)) ||
          `Camión #${s.camion_id}`;
        return `Camión · ${patente}`;
      }
      return "Unidad sin especificar";
    },
    [mapaCamiones, mapaCisternas],
  );

  const servicesPendientesPago = useMemo(() => {
    const abonadoPorService = new Map();
    for (const op of ordenesPago) {
      if (Array.isArray(op.items)) {
        for (const it of op.items) {
          if (it.service_id != null) {
            const id = Number(it.service_id);
            abonadoPorService.set(
              id,
              (abonadoPorService.get(id) || 0) +
                Number(it.importe_abonado || 0),
            );
          }
        }
      }
    }

    return services
      .map((s) => {
        const costo = montoDeService(s);
        const abonado = abonadoPorService.get(Number(s.id)) || 0;
        const saldoPendiente = Math.max(
          0,
          Number((costo - abonado).toFixed(2)),
        );
        const estadoPago = String(s.estado_pago || "").toUpperCase();
        const detalle =
          s.detalle || s.detalle_servicio || s.concepto || "Sin detalle";
        return {
          ...s,
          detalle,
          costo,
          monto_abonado: abonado,
          saldo_pendiente: saldoPendiente,
          estado_pago: estadoPago,
        };
      })
      .filter((s) => {
        if (s.estado_pago === "PAGADO") return false;
        if (s.costo <= 0.01) return true;
        return s.saldo_pendiente > 0.01;
      });
  }, [services, ordenesPago]);

  const abrirModalNuevaOrdenPago = useCallback(() => {
    setMostrarObsPago(false);
    setFormPago({
      ...EMPTY_ORDEN_PAGO,
      modo: "GASTO",
      consumo_id: null,
      proveedor_modo: "SIN_PROVEEDOR",
      proveedor_id: "",
      services_seleccionados: {},
    });
    setModalPagoOpen(true);
  }, []);

  const abrirModalPagarService = useCallback(() => {
    if (servicesPendientesPago.length === 0) return;
    const primer = servicesPendientesPago[0];
    const seleccionInicial = primer
      ? { [Number(primer.id)]: Number(primer.saldo_pendiente) }
      : {};
    setMostrarObsPago(false);
    setFormPago({
      ...EMPTY_ORDEN_PAGO,
      modo: "SERVICE",
      consumo_id: null,
      proveedor_modo: primer?.proveedor_id ? "CATALOGO" : "SIN_PROVEEDOR",
      camion_id: primer?.camion_id ? String(primer.camion_id) : "",
      cisterna_id: primer?.cisterna_id ? String(primer.cisterna_id) : "",
      proveedor_id: primer?.proveedor_id ? String(primer.proveedor_id) : "",
      services_seleccionados: seleccionInicial,
      importe_total: primer
        ? String(Number(primer.saldo_pendiente).toFixed(2))
        : "",
    });
    setModalPagoOpen(true);
  }, [servicesPendientesPago]);

  useEffect(() => {
    if (loading) return;
    const accion = location.state?.abrirModal;
    if (!accion) return;

    if (accion === "NuevaOrdenPago") {
      abrirModalNuevaOrdenPago();
      window.history.replaceState({}, "");
    } else if (accion === "PagarService") {
      abrirModalPagarService();
      window.history.replaceState({}, "");
    }
  }, [
    loading,
    location.state,
    abrirModalNuevaOrdenPago,
    abrirModalPagarService,
  ]);

  const mapaServicesPendientes = useMemo(
    () => new Map(servicesPendientesPago.map((s) => [Number(s.id), s])),
    [servicesPendientesPago],
  );

  const desgloseIvaOrdenPago = useMemo(
    () =>
      calcularDesgloseIvaOrden(
        formPago.importe_total,
        formPago.condicion_iva,
        formPago.iva_otro_pct,
      ),
    [formPago.importe_total, formPago.condicion_iva, formPago.iva_otro_pct],
  );

  const abrirModalPagoCombustible = useCallback(
    (consumo) => {
      const detalleCamion = etiquetaCamion(consumo);
      const litrosTxt = consumo.litros
        ? ` · ${Number(consumo.litros).toLocaleString("es-AR")} L`
        : "";
      setMostrarObsPago(true);
      setFormPago({
        ...EMPTY_ORDEN_PAGO,
        modo: "COMBUSTIBLE",
        consumo_id: consumo.id,
        proveedor_modo: consumo.proveedor_id ? "CATALOGO" : "SIN_PROVEEDOR",
        proveedor_id: consumo.proveedor_id ? String(consumo.proveedor_id) : "",
        camion_id: consumo.camion_id ? String(consumo.camion_id) : "",
        fecha: toFechaISO(consumo.fecha) || hoyISO(),
        condicion_iva: "SIN_IVA",
        importe_total: String(Number(consumo.importe || 0)),
        observaciones: `Combustible #${consumo.id} (${formatearFecha(consumo.fecha)} · ${detalleCamion}${litrosTxt})`,
      });
      setModalPagoOpen(true);
    },
    [etiquetaCamion],
  );

  const datosResumen = useMemo(() => {
    const semana = rangoSemanaDeFecha(fechaRefSemana);
    const coincideFecha = (fechaRaw) => {
      const iso = toFechaISO(fechaRaw);
      if (!iso) return false;
      if (frecuenciaResumen === "mensual")
        return !mesResumen || iso.slice(0, 7) === mesResumen;
      if (frecuenciaResumen === "semanal")
        return iso >= semana.desde && iso <= semana.hasta;
      if (frecuenciaResumen === "dia")
        return !fechaDiaResumen || iso === fechaDiaResumen;
      return true;
    };

    const entradas = viajes
      .filter((v) => coincideFecha(v.fecha_fin_viaje || v.fecha_inicio_viaje))
      .map((v) => {
        const pagado = estaViajeSaldado(v);
        const camionLabel = v.camion_id ? etiquetaCamion(v) : "";
        return {
          id: `viaje-${v.id}`,
          viajeOriginal: v,
          fecha: v.fecha_fin_viaje || v.fecha_inicio_viaje,
          detalle: `Viaje #${v.id} · ${
            v.cliente_nombre ||
            mapaClientes.get(Number(v.cliente_id))?.nombre ||
            `Cliente #${v.cliente_id}`
          }${camionLabel ? ` · ${camionLabel}` : ""}`,
          monto: montoDeViaje(v),
          pagado,
        };
      })
      .sort((a, b) => toFechaISO(b.fecha).localeCompare(toFechaISO(a.fecha)));

    const salidasOrdenes = ordenesPago
      .filter((op) => coincideFecha(op.fecha))
      .map((op) => {
        const { rubro, detalle } = resumirSalidaOrden(op, mapaCamiones);
        return {
          id: `op-${op.id}`,
          rubro,
          fecha: op.fecha,
          detalle,
          monto: Number(op.importe_total || 0),
          pagado: true,
        };
      });

    const salidasChoferes = novedadesChofer
      .filter((n) => coincideFecha(n.fecha))
      .map((n) => {
        const nombreChofer =
          n.chofer_nombre || n.chofer_apellido
            ? `${n.chofer_nombre || ""} ${n.chofer_apellido || ""}`.trim()
            : mapaChoferes.get(Number(n.chofer_id)) || `Chofer #${n.chofer_id}`;
        return {
          id: `nov-${n.id}`,
          rubro: n.tipo || "CHOFER",
          fecha: n.fecha,
          detalle: nombreChofer,
          monto: Number(n.monto || 0),
          pagado: true,
        };
      });

    const salidasCombustible = consumos
      .filter((c) => coincideFecha(c.fecha) && Number(c.importe || 0) > 0)
      .map((c) => ({
        id: `cons-${c.id}`,
        rubro: "COMBUSTIBLE",
        fecha: c.fecha,
        detalle: `${etiquetaCamion(c)}${c.litros ? ` · ${Number(c.litros).toLocaleString("es-AR")} L` : ""}`,
        monto: Number(c.importe || 0),
        pagado: estaConsumoPagado(c),
        consumoOriginal: c,
      }));

    const salidas = [
      ...salidasOrdenes,
      ...salidasChoferes,
      ...salidasCombustible,
    ].sort((a, b) => toFechaISO(b.fecha).localeCompare(toFechaISO(a.fecha)));

    const totalEntradasPagadas = entradas
      .filter((x) => x.pagado)
      .reduce((a, x) => a + x.monto, 0);
    const totalEntradasPendientes = entradas
      .filter((x) => !x.pagado)
      .reduce((a, x) => a + x.monto, 0);
    const totalSalidas = salidas.reduce((a, x) => a + x.monto, 0);
    const totalSalidasPendientes = salidas
      .filter((x) => x.rubro === "COMBUSTIBLE" && !x.pagado)
      .reduce((a, x) => a + x.monto, 0);
    const diferencia = Number((totalEntradasPagadas - totalSalidas).toFixed(2));

    return {
      semana,
      entradas,
      salidas,
      totalEntradasPagadas,
      totalEntradasPendientes,
      totalSalidas,
      totalSalidasPendientes,
      diferencia,
    };
  }, [
    viajes,
    ordenesPago,
    novedadesChofer,
    consumos,
    frecuenciaResumen,
    mesResumen,
    fechaRefSemana,
    fechaDiaResumen,
    mapaClientes,
    mapaChoferes,
    mapaCamiones,
    etiquetaCamion,
  ]);

  const cuentasClientes = useMemo(() => {
    const fechaCierre = hoyISO();
    return clientes
      .filter((c) => Number(c.activo ?? 1) === 1)
      .map((cli) => {
        const estIds = new Set(
          estaciones
            .filter((e) => Number(e.cliente_id) === Number(cli.id))
            .map((e) => Number(e.id)),
        );
        const provIds = new Set(
          proveedores
            .filter((p) => Number(p.cliente_id) === Number(cli.id))
            .map((p) => Number(p.id)),
        );

        const viajesPend = viajes
          .filter(
            (v) =>
              Number(v.cliente_id) === Number(cli.id) && !estaViajeSaldado(v),
          )
          .sort(
            (a, b) =>
              (parseFechaLocal(a.fecha_inicio_viaje)?.getTime() || 0) -
              (parseFechaLocal(b.fecha_inicio_viaje)?.getTime() || 0),
          );

        const cargasPend = consumos
          .filter((c) => {
            if (Number(c.compensado ?? 0) !== 0) return false;
            if (estaConsumoPagado(c)) return false;
            return (
              Number(c.cliente_id) === Number(cli.id) ||
              (c.estacion_cliente_id != null &&
                estIds.has(Number(c.estacion_cliente_id))) ||
              (c.proveedor_id != null && provIds.has(Number(c.proveedor_id)))
            );
          })
          .sort(
            (a, b) =>
              (parseFechaLocal(a.fecha)?.getTime() || 0) -
              (parseFechaLocal(b.fecha)?.getTime() || 0),
          );

        const prefacturaIds = Array.from(
          new Set(viajesPend.flatMap((v) => prefacturaIdsDeViaje(v))),
        );
        const totalViajes = Number(
          viajesPend.reduce((acc, v) => acc + montoDeViaje(v), 0).toFixed(2),
        );
        const totalIvaViajes = Number(
          viajesPend.reduce((acc, v) => acc + ivaDeViaje(v), 0).toFixed(2),
        );
        const totalCargas = Number(
          cargasPend.reduce((acc, c) => acc + toNum(c.importe), 0).toFixed(2),
        );
        const saldoNeto = Number((totalViajes - totalCargas).toFixed(2));

        return {
          cliente: cli,
          fechaCierre,
          viajesPend,
          prefacturaIds,
          cargasPend,
          totalViajes,
          totalIvaViajes,
          totalCargas,
          saldoNeto,
        };
      });
  }, [clientes, estaciones, proveedores, viajes, consumos]);

  // --- Helpers múltiples métodos de pago (Saldar) ---
  const abrirModalSaldarCuenta = (cuenta) => {
    const sugerido = cuenta.saldoNeto > 0 ? cuenta.saldoNeto : "";
    setConfirmSaldarCuenta(cuenta);
    setFilasPagoSaldar([nuevaFilaPago("TRANSFERENCIA", sugerido)]);
    setObsSaldar("");
  };

  const totalFilasSaldar = useMemo(
    () =>
      filasPagoSaldar.reduce(
        (acc, f) => acc + (Number(f.importe) > 0 ? Number(f.importe) : 0),
        0,
      ),
    [filasPagoSaldar],
  );

  const ejecutarSaldarCuenta = async (cuenta) => {
    const pagosValidos = filasPagoSaldar
      .map((f) => ({
        tipo_pago: TIPOS_PAGO.includes(f.tipo_pago)
          ? f.tipo_pago
          : "TRANSFERENCIA",
        importe: Number(f.importe || 0),
        numero_comprobante: f.numero_comprobante.trim() || null,
        banco: f.banco.trim() || null,
        fecha_vencimiento: f.fecha_vencimiento || null,
      }))
      .filter((p) => p.importe > 0);

    if (pagosValidos.length === 0) {
      setError("Ingresá al menos un método de pago con importe mayor a 0.");
      return;
    }

    const fechaCierre = hoyISO();
    const {
      cliente,
      viajesPend,
      prefacturaIds,
      cargasPend,
      totalViajes,
      totalIvaViajes,
      totalCargas,
      saldoNeto,
    } = cuenta;

    setConfirmSaldarCuenta(null);
    setSaldandoClienteId(cliente.id);
    setError("");
    setAvisoOk("");
    try {
      await apiRequest(`/finanzas/clientes/${cliente.id}/saldar`, {
        method: "POST",
        body: JSON.stringify({
          cliente_id: Number(cliente.id),
          fecha_cierre: fechaCierre,
          periodo_hasta: fechaCierre,
          pagos: pagosValidos,
          viaje_ids: viajesPend.map((v) => Number(v.id)),
          prefactura_ids: prefacturaIds,
          consumo_ids: cargasPend.map((c) => Number(c.id)),
          total_viajes: totalViajes,
          total_iva_viajes: totalIvaViajes,
          total_cargas: totalCargas,
          saldo_neto: saldoNeto,
          diferencia: saldoNeto,
          aplicar_iva: false,
          observaciones:
            obsSaldar.trim() ||
            `Liquidación al ${formatearFecha(fechaCierre)} (${viajesPend.length} viajes · ${prefacturaIds.length} prefacturas · ${cargasPend.length} cargas)`,
        }),
      });
      setAvisoOk(
        `Cuenta de ${cliente.nombre} saldada (${pagosValidos.length} pago(s)).`,
      );
      await cargarTodo();
    } catch (err) {
      setError(err.message || "No se pudo saldar la cuenta");
    } finally {
      setSaldandoClienteId(null);
    }
  };

  // --- Helpers múltiples métodos de pago (Cobrar viaje individual) ---
  const abrirModalCobrarViaje = (viaje) => {
    const monto = montoDeViaje(viaje);
    setViajeACobrar(viaje);
    setFechaCobroViaje(hoyISO());
    setFilasPagoViaje([nuevaFilaPago("TRANSFERENCIA", monto > 0 ? monto : "")]);
    setObsCobroViaje("");
  };

  const totalFilasViaje = useMemo(
    () =>
      filasPagoViaje.reduce(
        (acc, f) => acc + (Number(f.importe) > 0 ? Number(f.importe) : 0),
        0,
      ),
    [filasPagoViaje],
  );

  const handleConfirmarCobroViaje = async (e) => {
    e.preventDefault();
    if (!viajeACobrar) return;

    const pagosValidos = filasPagoViaje
      .map((f) => ({
        tipo_pago: TIPOS_PAGO.includes(f.tipo_pago)
          ? f.tipo_pago
          : "TRANSFERENCIA",
        importe: Number(f.importe || 0),
        numero_comprobante: f.numero_comprobante.trim() || null,
        banco: f.banco.trim() || null,
        fecha_vencimiento: f.fecha_vencimiento || null,
      }))
      .filter((p) => p.importe > 0);

    if (pagosValidos.length === 0) {
      setError("Ingresá al menos un método de pago con importe mayor a 0.");
      return;
    }

    setGuardandoCobroViaje(true);
    setError("");
    setAvisoOk("");
    try {
      const pfIds = prefacturaIdsDeViaje(viajeACobrar);
      const pfIdPrincipal = pfIds.length > 0 ? pfIds[0] : null;
      const detalleViaje = `Viaje #${viajeACobrar.id} (${formatearFecha(viajeACobrar.fecha_inicio_viaje)} · ${etiquetaCamion(viajeACobrar)})`;

      for (let i = 0; i < pagosValidos.length; i += 1) {
        const pago = pagosValidos[i];
        const detalleExtra = [
          detalleViaje,
          pago.banco ? `Banco: ${pago.banco}` : null,
          obsCobroViaje.trim() || null,
        ]
          .filter(Boolean)
          .join(" · ");

        await apiRequest("/finanzas/cobros", {
          method: "POST",
          body: JSON.stringify({
            cliente_id: Number(viajeACobrar.cliente_id),
            prefactura_id: pfIdPrincipal,
            viaje_id: i === 0 ? Number(viajeACobrar.id) : null,
            fecha: fechaCobroViaje || hoyISO(),
            tipo_pago: pago.tipo_pago,
            numero_comprobante: pago.numero_comprobante,
            fecha_vencimiento: pago.fecha_vencimiento,
            importe: pago.importe,
            observaciones: detalleExtra || null,
          }),
        });
      }

      setViajeACobrar(null);
      setAvisoOk(
        `Cobro del viaje #${viajeACobrar.id} registrado (${pagosValidos.length} pago(s)).`,
      );
      await cargarTodo();
    } catch (err) {
      setError(err.message || "No se pudo registrar el cobro del viaje");
    } finally {
      setGuardandoCobroViaje(false);
    }
  };

  const handleToggleServicePago = (srv) => {
    const id = Number(srv.id);
    setFormPago((prev) => {
      const idsActuales = Object.keys(prev.services_seleccionados).map(Number);
      const existe = idsActuales.includes(id);
      const nuevosIds = existe
        ? idsActuales.filter((x) => x !== id)
        : [...idsActuales, id];

      const sumaSaldos = nuevosIds.reduce(
        (acc, sid) =>
          acc + Number(mapaServicesPendientes.get(sid)?.saldo_pendiente || 0),
        0,
      );
      const nuevaSeleccion = prorratearSeleccionServices(
        nuevosIds,
        mapaServicesPendientes,
        sumaSaldos,
      );
      const refService =
        servicesPendientesPago.find((s) => Number(s.id) === nuevosIds[0]) ||
        srv;

      return {
        ...prev,
        camion_id: refService.camion_id ? String(refService.camion_id) : "",
        cisterna_id: refService.cisterna_id
          ? String(refService.cisterna_id)
          : "",
        proveedor_modo: refService.proveedor_id ? "CATALOGO" : "SIN_PROVEEDOR",
        proveedor_id: refService.proveedor_id
          ? String(refService.proveedor_id)
          : "",
        services_seleccionados: nuevaSeleccion,
        importe_total:
          nuevosIds.length > 0 ? String(Number(sumaSaldos.toFixed(2))) : "",
      };
    });
  };

  const handleCambioImportePago = (valorStr) => {
    setFormPago((prev) => {
      if (prev.modo !== "SERVICE") return { ...prev, importe_total: valorStr };
      const idsActuales = Object.keys(prev.services_seleccionados).map(Number);
      const nuevaSeleccion =
        idsActuales.length > 0
          ? prorratearSeleccionServices(
              idsActuales,
              mapaServicesPendientes,
              valorStr,
            )
          : prev.services_seleccionados;
      return {
        ...prev,
        importe_total: valorStr,
        services_seleccionados: nuevaSeleccion,
      };
    });
  };

  const handleRegistrarPago = async (e) => {
    e.preventDefault();
    setError("");

    const esService = formPago.modo === "SERVICE";
    const esCombustible = formPago.modo === "COMBUSTIBLE";
    const esOrdenLibre = !esService && !esCombustible;
    const desglose = esOrdenLibre
      ? calcularDesgloseIvaOrden(
          formPago.importe_total,
          formPago.condicion_iva,
          formPago.iva_otro_pct,
        )
      : {
          importe_neto: Number(formPago.importe_total || 0),
          iva_monto: 0,
          iva_porcentaje: 0,
          importe_total: Number(formPago.importe_total || 0),
          computa_iva: 0,
        };
    const totalOrden = desglose.importe_total;

    const idsSeleccionados = Object.keys(formPago.services_seleccionados).map(
      Number,
    );
    const seleccionFinal = esService
      ? prorratearSeleccionServices(
          idsSeleccionados,
          mapaServicesPendientes,
          totalOrden,
        )
      : {};

    const items = esService
      ? Object.entries(seleccionFinal)
          .map(([serviceId, monto]) => ({
            compra_gasto_id: null,
            service_id: Number(serviceId),
            importe_abonado: Number(monto || 0),
          }))
          .filter((it) => it.service_id > 0)
      : [];

    if (esService && items.length === 0) {
      setError("Seleccioná al menos un service o reparación para abonar.");
      return;
    }

    setGuardandoPago(true);
    try {
      const sinProveedor =
        formPago.proveedor_modo === "SIN_PROVEEDOR" ||
        formPago.proveedor_modo === "OTRO" ||
        !formPago.proveedor_id ||
        formPago.proveedor_id === "OTROS";
      const extraCheque = [
        formPago.banco ? `Banco: ${formPago.banco}` : null,
        formPago.fecha_vencimiento
          ? `Vto: ${formatearFecha(formPago.fecha_vencimiento)}`
          : null,
      ]
        .filter(Boolean)
        .join(" · ");
      const etiquetaIva =
        esOrdenLibre && desglose.computa_iva === 1
          ? formPago.condicion_iva === "INCLUIDO_21"
            ? `IVA 21% incl. (Neto ${formatearMoneda(desglose.importe_neto)} + IVA ${formatearMoneda(desglose.iva_monto)})`
            : `IVA ${desglose.iva_porcentaje}% adic. (Neto ${formatearMoneda(desglose.importe_neto)} + IVA ${formatearMoneda(desglose.iva_monto)})`
          : null;
      const obsFinal = [
        formPago.observaciones?.trim() || null,
        etiquetaIva,
        extraCheque || null,
      ]
        .filter(Boolean)
        .join(" | ");

      await apiRequest("/finanzas/ordenes-pago/completa", {
        method: "POST",
        body: JSON.stringify({
          proveedor_id: sinProveedor ? null : Number(formPago.proveedor_id),
          fecha: formPago.fecha,
          metodo_pago: formPago.metodo_pago,
          numero_referencia: formPago.numero_referencia || null,
          importe_neto: desglose.importe_neto,
          iva_monto: desglose.iva_monto,
          iva_porcentaje: desglose.iva_porcentaje,
          computa_iva: desglose.computa_iva,
          tipo_iva: esOrdenLibre ? formPago.condicion_iva : "SIN_IVA",
          importe_total: totalOrden,
          observaciones: obsFinal || null,
          concepto_compra: formPago.observaciones?.trim() || null,
          crear_compra_administrativa: esOrdenLibre,
          consumo_id:
            esCombustible && formPago.consumo_id
              ? Number(formPago.consumo_id)
              : null,
          items,
        }),
      });

      if (esCombustible && formPago.consumo_id) {
        await apiRequest(`/flota/consumos/${formPago.consumo_id}`, {
          method: "PATCH",
          body: JSON.stringify({ pagado: 1, estado_pago: "PAGADO" }),
        }).catch(() => null);
      }

      setModalPagoOpen(false);
      setFormPago(EMPTY_ORDEN_PAGO);
      setMostrarObsPago(false);
      setAvisoOk(
        esCombustible
          ? "Pago de combustible registrado."
          : "Orden de pago registrada.",
      );
      await cargarTodo();
    } catch (err) {
      setError(err.message || "No se pudo registrar la orden de pago");
    } finally {
      setGuardandoPago(false);
    }
  };

  const handleGuardarObservacionOrden = async (op) => {
    setGuardandoObsOrdenId(op.id);
    setError("");
    try {
      await apiRequest(`/finanzas/ordenes-pago/${op.id}`, {
        method: "PATCH",
        body: JSON.stringify({ observaciones: textoObsOrden.trim() || null }),
      });
      setOrdenesPago((prev) =>
        prev.map((item) =>
          item.id === op.id
            ? { ...item, observaciones: textoObsOrden.trim() || null }
            : item,
        ),
      );
      setEditObsOrdenId(null);
      setAvisoOk("Observación actualizada.");
    } catch (err) {
      setError(err.message || "No se pudo actualizar la observación");
    } finally {
      setGuardandoObsOrdenId(null);
    }
  };

  const esChequeOrdenPago = esTipoCheque(formPago.metodo_pago);
  const nombreProveedorBloqueado = formPago.proveedor_id
    ? mapaProveedores.get(Number(formPago.proveedor_id))?.nombre ||
      `Proveedor #${formPago.proveedor_id}`
    : "Sin proveedor";

  const unidadBloqueadaService = formPago.cisterna_id
    ? `Cisterna · ${mapaCisternas.get(Number(formPago.cisterna_id)) || `Cisterna #${formPago.cisterna_id}`}`
    : formPago.camion_id
      ? `Camión · ${mapaCamiones.get(Number(formPago.camion_id)) || `Camión #${formPago.camion_id}`}`
      : "-";

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-indigo-900 via-blue-800 to-sky-700 text-white p-5 sm:p-6 shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Finanzas
          </h1>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={abrirModalNuevaOrdenPago}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-sm transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nueva orden de pago
            </button>

            <button
              type="button"
              disabled={servicesPendientesPago.length === 0}
              onClick={abrirModalPagarService}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-bold bg-white/95 hover:bg-white text-slate-900 disabled:opacity-45 disabled:cursor-not-allowed shadow-sm transition cursor-pointer"
            >
              <Wrench className="w-4 h-4 text-amber-700" />
              Pagar service / reparación
              {servicesPendientesPago.length > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full text-[11px] bg-amber-100 text-amber-900">
                  {servicesPendientesPago.length}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {avisoOk && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-sm font-semibold text-emerald-800 flex items-center justify-between">
          <span>{avisoOk}</span>
          <button
            type="button"
            onClick={() => setAvisoOk("")}
            className="text-emerald-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setTab("resumen")}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-xs font-bold transition cursor-pointer ${
            tab === "resumen"
              ? "bg-indigo-600 text-white shadow-xs"
              : "bg-indigo-50 text-indigo-800 hover:bg-indigo-100"
          }`}
        >
          <CalendarRange className="w-3.5 h-3.5" />
          Resumen
        </button>

        <button
          type="button"
          onClick={() => setTab("clientes")}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-xs font-bold transition cursor-pointer ${
            tab === "clientes"
              ? "bg-sky-600 text-white shadow-xs"
              : "bg-sky-50 text-sky-800 hover:bg-sky-100"
          }`}
        >
          <Scale className="w-3.5 h-3.5" />
          Clientes / Saldar
        </button>

        <button
          type="button"
          onClick={() => setTab("ordenes_pago")}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-xs font-bold transition cursor-pointer ${
            tab === "ordenes_pago"
              ? "bg-amber-600 text-white shadow-xs"
              : "bg-amber-50 text-amber-900 hover:bg-amber-100"
          }`}
        >
          <ListOrdered className="w-3.5 h-3.5" />
          Órdenes de pago ({ordenesPago.length})
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500 py-6">Cargando finanzas...</p>
      ) : tab === "resumen" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-slate-50 to-indigo-50/70 rounded-2xl border border-indigo-200/80 px-4 py-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: "mensual", label: "Mensual" },
                { id: "semanal", label: "Semanal" },
                { id: "dia", label: "Por día" },
              ].map((op) => (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => setFrecuenciaResumen(op.id)}
                  className={`px-3 py-1 rounded-xl text-xs font-bold border transition cursor-pointer ${
                    frecuenciaResumen === op.id
                      ? "bg-indigo-700 text-white border-indigo-800"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {op.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {frecuenciaResumen === "mensual" && (
                <input
                  type="month"
                  value={mesResumen}
                  onChange={(e) => setMesResumen(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 font-bold text-slate-800"
                />
              )}

              {frecuenciaResumen === "semanal" && (
                <>
                  <span className="text-slate-600 font-semibold">
                    {formatearFecha(datosResumen.semana.desde)} al{" "}
                    {formatearFecha(datosResumen.semana.hasta)}
                  </span>
                  <input
                    type="date"
                    value={fechaRefSemana}
                    onChange={(e) =>
                      setFechaRefSemana(e.target.value || hoyISO())
                    }
                    className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 font-bold text-slate-800"
                  />
                </>
              )}

              {frecuenciaResumen === "dia" && (
                <input
                  type="date"
                  value={fechaDiaResumen}
                  onChange={(e) =>
                    setFechaDiaResumen(e.target.value || hoyISO())
                  }
                  className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 font-bold text-slate-800"
                />
              )}

              <span
                className={`px-3 py-1.5 rounded-xl font-mono font-extrabold border shrink-0 ${
                  datosResumen.diferencia > 0
                    ? "bg-emerald-100 text-emerald-900 border-emerald-300"
                    : datosResumen.diferencia < 0
                      ? "bg-rose-100 text-rose-900 border-rose-300"
                      : "bg-white text-slate-700 border-slate-200"
                }`}
              >
                Saldo: {formatearSaldoConSigno(datosResumen.diferencia)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-emerald-50/45 rounded-3xl border border-emerald-200 shadow-xs p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-emerald-200/80 pb-2.5">
                <div>
                  <h2 className="text-sm font-extrabold text-emerald-950 uppercase tracking-wider">
                    Entradas · Viajes ({datosResumen.entradas.length})
                  </h2>
                  {datosResumen.totalEntradasPendientes > 0 && (
                    <p className="text-[11px] font-semibold text-amber-800">
                      Pendiente de cobro (no suma al saldo):{" "}
                      {formatearMoneda(datosResumen.totalEntradasPendientes)}
                    </p>
                  )}
                </div>
                <span className="text-sm font-black font-mono text-emerald-900 bg-emerald-100 px-3 py-1 rounded-xl">
                  {formatearMoneda(datosResumen.totalEntradasPagadas)}
                </span>
              </div>
              {datosResumen.entradas.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  Sin viajes en este período.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-2xl bg-white border border-emerald-100">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-emerald-100 bg-emerald-50/70 text-[11px] uppercase text-emerald-900/70">
                        <th className="py-2 px-3">Fecha</th>
                        <th className="py-2 px-3">Viaje / Cliente</th>
                        <th className="py-2 px-3 text-right">Monto</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {datosResumen.entradas.map((item) => (
                        <tr
                          key={item.id}
                          className={
                            item.pagado
                              ? "hover:bg-emerald-50/50"
                              : "bg-amber-100/70 text-amber-950 hover:bg-amber-100"
                          }
                        >
                          <td className="py-2 px-3 font-semibold whitespace-nowrap">
                            {formatearFecha(item.fecha)}
                          </td>
                          <td className="py-2 px-3">
                            <span>{item.detalle}</span>
                            {!item.pagado && (
                              <button
                                type="button"
                                onClick={() =>
                                  abrirModalCobrarViaje(item.viajeOriginal)
                                }
                                className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-700/30 transition cursor-pointer align-middle"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                Cobrar viaje
                              </button>
                            )}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-mono font-bold whitespace-nowrap ${
                              item.pagado
                                ? "text-emerald-700"
                                : "text-amber-900"
                            }`}
                          >
                            {formatearMoneda(item.monto)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="bg-rose-50/45 rounded-3xl border border-rose-200 shadow-xs p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-rose-200/80 pb-2.5">
                <div>
                  <h2 className="text-sm font-extrabold text-rose-950 uppercase tracking-wider">
                    Salidas ({datosResumen.salidas.length})
                  </h2>
                  {datosResumen.totalSalidasPendientes > 0 && (
                    <p className="text-[11px] font-semibold text-amber-900">
                      Combustible impago:{" "}
                      {formatearMoneda(datosResumen.totalSalidasPendientes)}
                    </p>
                  )}
                </div>
                <span className="text-sm font-black font-mono text-rose-900 bg-rose-100 px-3 py-1 rounded-xl">
                  {formatearMoneda(datosResumen.totalSalidas)}
                </span>
              </div>
              {datosResumen.salidas.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">
                  Sin salidas en este período.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-2xl bg-white border border-rose-100">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-rose-100 bg-rose-50/70 text-[11px] uppercase text-rose-900/70">
                        <th className="py-2 px-3">Fecha</th>
                        <th className="py-2 px-3">Concepto</th>
                        <th className="py-2 px-3 text-right">Monto</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {datosResumen.salidas.map((item) => {
                        const combustibleImpago =
                          item.rubro === "COMBUSTIBLE" && !item.pagado;
                        return (
                          <tr
                            key={item.id}
                            className={
                              combustibleImpago
                                ? "bg-amber-100/75 text-amber-950 hover:bg-amber-100"
                                : "hover:bg-rose-50/40"
                            }
                          >
                            <td className="py-2 px-3 font-semibold text-slate-700 whitespace-nowrap">
                              {formatearFecha(item.fecha)}
                            </td>
                            <td className="py-2 px-3 text-slate-800">
                              <span
                                className={`inline-block text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-md mr-1.5 ${
                                  combustibleImpago
                                    ? "bg-amber-200 text-amber-950"
                                    : "bg-rose-100 text-rose-800"
                                }`}
                              >
                                {item.rubro}
                              </span>
                              <span>{item.detalle}</span>
                              {combustibleImpago && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    abrirModalPagoCombustible(
                                      item.consumoOriginal,
                                    )
                                  }
                                  className="ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-extrabold bg-amber-500 hover:bg-amber-400 text-slate-950 border border-amber-600/30 transition cursor-pointer align-middle"
                                >
                                  <Fuel className="w-3 h-3" />
                                  Pagar
                                </button>
                              )}
                            </td>
                            <td
                              className={`py-2 px-3 text-right font-mono font-bold whitespace-nowrap ${
                                combustibleImpago
                                  ? "text-amber-950"
                                  : "text-rose-700"
                              }`}
                            >
                              {formatearMoneda(item.monto)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : tab === "clientes" ? (
        <div className="space-y-3">
          {cuentasClientes.map((cuenta) => {
            const {
              cliente,
              viajesPend,
              cargasPend,
              totalViajes,
              totalCargas,
              saldoNeto,
            } = cuenta;
            const abierta = clienteExpandidoId === cliente.id;
            const esPositivo = saldoNeto > 0.01;
            const esNegativo = saldoNeto < -0.01;

            return (
              <div
                key={cliente.id}
                className="bg-gradient-to-r from-white via-sky-50/30 to-white rounded-3xl border border-sky-200/90 shadow-xs overflow-hidden"
              >
                <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                    <span className="text-sm sm:text-base font-extrabold text-slate-900">
                      {cliente.nombre}
                    </span>
                    <span className="text-xs font-semibold text-sky-900 bg-sky-100 px-2.5 py-0.5 rounded-full">
                      {viajesPend.length} viajes · {cargasPend.length} cargas
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold font-mono border ${
                        esPositivo
                          ? "bg-emerald-100 text-emerald-900 border-emerald-300"
                          : esNegativo
                            ? "bg-rose-100 text-rose-900 border-rose-300"
                            : "bg-slate-100 text-slate-700 border-slate-200"
                      }`}
                    >
                      Saldo: {formatearSaldoConSigno(saldoNeto)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={saldandoClienteId === cliente.id}
                      onClick={() => abrirModalSaldarCuenta(cuenta)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white disabled:opacity-40 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {saldandoClienteId === cliente.id
                        ? "Saldando..."
                        : "Saldar"}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setClienteExpandidoId((prev) =>
                          prev === cliente.id ? null : cliente.id,
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Ver</span>
                      {abierta ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {abierta && (
                  <div className="px-5 pb-4 pt-3 border-t border-sky-100 bg-sky-50/40 grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div className="rounded-2xl border border-sky-200 bg-white p-3 space-y-2">
                      <div className="flex items-center justify-between border-b border-sky-100 pb-1.5">
                        <span className="text-xs font-bold text-sky-900 flex items-center gap-1.5">
                          <Truck className="w-3.5 h-3.5 text-sky-700" />
                          Viajes no saldados ({viajesPend.length})
                        </span>
                        <span className="text-xs font-extrabold text-sky-900">
                          {formatearMoneda(totalViajes)}
                        </span>
                      </div>
                      {viajesPend.length === 0 ? (
                        <p className="text-xs text-slate-400 py-2">
                          Sin viajes pendientes.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {viajesPend.map((v) => (
                            <div
                              key={v.id}
                              className="py-1.5 flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="font-semibold text-slate-800">
                                {formatearFecha(v.fecha_inicio_viaje)} ·{" "}
                                {etiquetaCamion(v)}
                              </span>
                              <span className="font-bold text-emerald-800">
                                {formatearMoneda(montoDeViaje(v))}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-2xl border border-amber-200 bg-white p-3 space-y-2">
                      <div className="flex items-center justify-between border-b border-amber-100 pb-1.5">
                        <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                          <Fuel className="w-3.5 h-3.5 text-amber-700" />
                          Combustibles no saldados ({cargasPend.length})
                        </span>
                        <span className="text-xs font-extrabold text-amber-950">
                          {formatearMoneda(totalCargas)}
                        </span>
                      </div>
                      {cargasPend.length === 0 ? (
                        <p className="text-xs text-slate-400 py-2">
                          Sin combustibles pendientes.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {cargasPend.map((c) => (
                            <div
                              key={c.id}
                              className="py-1.5 flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="font-semibold text-slate-800 truncate">
                                {formatearFecha(c.fecha)} · {etiquetaCamion(c)}
                              </span>
                              <span className="font-bold text-rose-800 shrink-0">
                                {formatearMoneda(c.importe)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-amber-50/40 rounded-3xl border border-amber-200 shadow-xs p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/80 pb-3">
            <h2 className="text-base font-extrabold text-amber-950">
              Órdenes de pago ({ordenesPago.length})
            </h2>
          </div>

          {ordenesPago.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              No hay órdenes de pago registradas.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-2xl bg-white border border-amber-100">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-amber-100 bg-amber-50/70 text-[11px] uppercase text-amber-900/80">
                    <th className="py-2.5 px-3">Concepto / Proveedor</th>
                    <th className="py-2.5 px-3">Fecha / Medio</th>
                    <th className="py-2.5 px-3">Observaciones</th>
                    <th className="py-2.5 px-3 text-right">Importe</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-amber-100">
                  {ordenesPago.map((op) => {
                    const editando = editObsOrdenId === op.id;
                    const { rubro, detalle } = resumirSalidaOrden(
                      op,
                      mapaCamiones,
                    );
                    return (
                      <tr key={op.id} className="hover:bg-amber-50/30">
                        <td className="py-2.5 px-3 font-bold text-slate-900">
                          <span className="inline-block text-[10px] font-bold uppercase bg-amber-100 text-amber-900 px-1.5 py-0.5 rounded-md mr-1.5">
                            {rubro}
                          </span>
                          {detalle}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                          {formatearFecha(op.fecha)} · {op.metodo_pago}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-700 min-w-[220px]">
                          {editando ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={textoObsOrden}
                                onChange={(e) =>
                                  setTextoObsOrden(e.target.value)
                                }
                                className="w-full px-2.5 py-1 rounded-xl border border-amber-300 bg-white text-xs"
                              />
                              <button
                                type="button"
                                disabled={guardandoObsOrdenId === op.id}
                                onClick={() =>
                                  handleGuardarObservacionOrden(op)
                                }
                                className="px-2.5 py-1 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer shrink-0"
                              >
                                {guardandoObsOrdenId === op.id ? "..." : "OK"}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditObsOrdenId(null)}
                                className="px-2.5 py-1 rounded-xl bg-slate-100 text-slate-600 text-xs cursor-pointer shrink-0"
                              >
                                X
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-700">
                                {op.observaciones || (
                                  <span className="italic text-slate-400">
                                    Sin observaciones
                                  </span>
                                )}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditObsOrdenId(op.id);
                                  setTextoObsOrden(op.observaciones || "");
                                }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold cursor-pointer shrink-0"
                              >
                                <Pencil className="w-3 h-3" />
                                Obs.
                              </button>
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-extrabold font-mono text-rose-800 whitespace-nowrap">
                          {formatearMoneda(op.importe_total)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modal Saldar cuenta con múltiples métodos de pago */}
      {confirmSaldarCuenta && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-2xl rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 bg-sky-50 border-b border-sky-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-sky-950">
                  Saldar cuenta · {confirmSaldarCuenta.cliente.nombre}
                </h2>
                <p className="text-xs text-slate-600">
                  Cierre: <strong>{formatearFecha(hoyISO())}</strong> ·{" "}
                  {confirmSaldarCuenta.viajesPend.length} viajes ·{" "}
                  {confirmSaldarCuenta.cargasPend.length} combustibles no
                  saldados
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmSaldarCuenta(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-sm max-h-[80vh] overflow-y-auto">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    Total viajes no saldados (
                    {confirmSaldarCuenta.prefacturaIds.length} prefacturas):
                  </span>
                  <span className="font-mono font-bold text-emerald-800">
                    {formatearMoneda(confirmSaldarCuenta.totalViajes)}
                  </span>
                </div>
                {confirmSaldarCuenta.totalIvaViajes > 0 && (
                  <div className="flex justify-between">
                    <span className="text-slate-600">IVA prefacturas:</span>
                    <span className="font-mono font-semibold text-slate-700">
                      {formatearMoneda(confirmSaldarCuenta.totalIvaViajes)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-600">
                    Total combustibles no saldados:
                  </span>
                  <span className="font-mono font-bold text-rose-800">
                    {formatearMoneda(confirmSaldarCuenta.totalCargas)}
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-200 font-bold">
                  <span className="text-slate-800">Saldo neto:</span>
                  <span className="font-mono text-slate-900">
                    {formatearSaldoConSigno(confirmSaldarCuenta.saldoNeto)}
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">
                    Métodos de pago / cheques
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const rest = Math.max(
                        0,
                        Number(
                          (
                            confirmSaldarCuenta.saldoNeto - totalFilasSaldar
                          ).toFixed(2),
                        ),
                      );
                      setFilasPagoSaldar((prev) => [
                        ...prev,
                        nuevaFilaPago("CHEQUE", rest > 0 ? rest : ""),
                      ]);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-xl text-xs font-bold bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Agregar método de pago
                  </button>
                </div>

                {filasPagoSaldar.map((fila, idx) => (
                  <div
                    key={fila.id}
                    className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-500">
                        Pago #{idx + 1}
                      </span>
                      {filasPagoSaldar.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setFilasPagoSaldar((prev) =>
                              prev.filter((x) => x.id !== fila.id),
                            )
                          }
                          className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Tipo de pago
                        </label>
                        <select
                          value={fila.tipo_pago}
                          onChange={(e) =>
                            setFilasPagoSaldar((prev) =>
                              prev.map((x) =>
                                x.id === fila.id
                                  ? { ...x, tipo_pago: e.target.value }
                                  : x,
                              ),
                            )
                          }
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                        >
                          {TIPOS_PAGO.map((tp) => (
                            <option key={tp} value={tp}>
                              {tp}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Importe *
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={fila.importe}
                          onChange={(e) =>
                            setFilasPagoSaldar((prev) =>
                              prev.map((x) =>
                                x.id === fila.id
                                  ? { ...x, importe: e.target.value }
                                  : x,
                              ),
                            )
                          }
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Nro. comprobante
                        </label>
                        <input
                          type="text"
                          value={fila.numero_comprobante}
                          onChange={(e) =>
                            setFilasPagoSaldar((prev) =>
                              prev.map((x) =>
                                x.id === fila.id
                                  ? { ...x, numero_comprobante: e.target.value }
                                  : x,
                              ),
                            )
                          }
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
                        />
                      </div>
                    </div>

                    {esTipoCheque(fila.tipo_pago) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Banco
                          </label>
                          <input
                            type="text"
                            value={fila.banco}
                            onChange={(e) =>
                              setFilasPagoSaldar((prev) =>
                                prev.map((x) =>
                                  x.id === fila.id
                                    ? { ...x, banco: e.target.value }
                                    : x,
                                ),
                              )
                            }
                            className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Fecha de vencimiento
                          </label>
                          <input
                            type="date"
                            value={fila.fecha_vencimiento}
                            onChange={(e) =>
                              setFilasPagoSaldar((prev) =>
                                prev.map((x) =>
                                  x.id === fila.id
                                    ? {
                                        ...x,
                                        fecha_vencimiento: e.target.value,
                                      }
                                    : x,
                                ),
                              )
                            }
                            className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs">
                  <span className="font-semibold text-emerald-950">
                    Total ingresado:{" "}
                    <strong>{formatearMoneda(totalFilasSaldar)}</strong>
                  </span>
                  <span className="text-emerald-800">
                    Diferencia vs saldo:{" "}
                    <strong>
                      {formatearSaldoConSigno(
                        totalFilasSaldar - confirmSaldarCuenta.saldoNeto,
                      )}
                    </strong>
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Observaciones
                </label>
                <input
                  type="text"
                  value={obsSaldar}
                  onChange={(e) => setObsSaldar(e.target.value)}
                  placeholder="Opcional"
                  className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-xs"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmSaldarCuenta(null)}
                  className="px-4 py-2 rounded-2xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => ejecutarSaldarCuenta(confirmSaldarCuenta)}
                  className="px-4 py-2 rounded-2xl font-semibold bg-sky-600 hover:bg-sky-700 text-white cursor-pointer"
                >
                  Confirmar saldar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Cobrar viaje individual con múltiples métodos de pago */}
      {viajeACobrar && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-2xl rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 bg-emerald-50 border-b border-emerald-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-emerald-950">
                  Cobrar viaje #{viajeACobrar.id}
                </h2>
                <p className="text-xs text-emerald-900/80">
                  {viajeACobrar.cliente_nombre ||
                    mapaClientes.get(Number(viajeACobrar.cliente_id))?.nombre ||
                    `Cliente #${viajeACobrar.cliente_id}`}{" "}
                  · Monto viaje:{" "}
                  <strong>{formatearMoneda(montoDeViaje(viajeACobrar))}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViajeACobrar(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleConfirmarCobroViaje}
              className="p-5 space-y-4 text-sm max-h-[80vh] overflow-y-auto"
            >
              <div className="max-w-xs">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Fecha de cobro *
                </label>
                <input
                  type="date"
                  required
                  value={fechaCobroViaje}
                  onChange={(e) => setFechaCobroViaje(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-2xl border border-slate-200"
                />
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">
                    Métodos de pago / cheques
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const montoViaje = montoDeViaje(viajeACobrar);
                      const rest = Math.max(
                        0,
                        Number((montoViaje - totalFilasViaje).toFixed(2)),
                      );
                      setFilasPagoViaje((prev) => [
                        ...prev,
                        nuevaFilaPago("CHEQUE", rest > 0 ? rest : ""),
                      ]);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-xl text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Agregar método de pago
                  </button>
                </div>

                {filasPagoViaje.map((fila, idx) => (
                  <div
                    key={fila.id}
                    className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-500">
                        Pago #{idx + 1}
                      </span>
                      {filasPagoViaje.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setFilasPagoViaje((prev) =>
                              prev.filter((x) => x.id !== fila.id),
                            )
                          }
                          className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Tipo de pago
                        </label>
                        <select
                          value={fila.tipo_pago}
                          onChange={(e) =>
                            setFilasPagoViaje((prev) =>
                              prev.map((x) =>
                                x.id === fila.id
                                  ? { ...x, tipo_pago: e.target.value }
                                  : x,
                              ),
                            )
                          }
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                        >
                          {TIPOS_PAGO.map((tp) => (
                            <option key={tp} value={tp}>
                              {tp}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Importe *
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={fila.importe}
                          onChange={(e) =>
                            setFilasPagoViaje((prev) =>
                              prev.map((x) =>
                                x.id === fila.id
                                  ? { ...x, importe: e.target.value }
                                  : x,
                              ),
                            )
                          }
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Nro. comprobante
                        </label>
                        <input
                          type="text"
                          value={fila.numero_comprobante}
                          onChange={(e) =>
                            setFilasPagoViaje((prev) =>
                              prev.map((x) =>
                                x.id === fila.id
                                  ? { ...x, numero_comprobante: e.target.value }
                                  : x,
                              ),
                            )
                          }
                          className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
                        />
                      </div>
                    </div>

                    {esTipoCheque(fila.tipo_pago) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Banco
                          </label>
                          <input
                            type="text"
                            value={fila.banco}
                            onChange={(e) =>
                              setFilasPagoViaje((prev) =>
                                prev.map((x) =>
                                  x.id === fila.id
                                    ? { ...x, banco: e.target.value }
                                    : x,
                                ),
                              )
                            }
                            className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Fecha de vencimiento
                          </label>
                          <input
                            type="date"
                            value={fila.fecha_vencimiento}
                            onChange={(e) =>
                              setFilasPagoViaje((prev) =>
                                prev.map((x) =>
                                  x.id === fila.id
                                    ? {
                                        ...x,
                                        fecha_vencimiento: e.target.value,
                                      }
                                    : x,
                                ),
                              )
                            }
                            className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs">
                  <span className="font-semibold text-emerald-950">
                    Total ingresado:{" "}
                    <strong>{formatearMoneda(totalFilasViaje)}</strong>
                  </span>
                  <span className="text-emerald-800">
                    Diferencia vs viaje:{" "}
                    <strong>
                      {formatearSaldoConSigno(
                        totalFilasViaje - montoDeViaje(viajeACobrar),
                      )}
                    </strong>
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Observaciones
                </label>
                <input
                  type="text"
                  value={obsCobroViaje}
                  onChange={(e) => setObsCobroViaje(e.target.value)}
                  placeholder="Opcional"
                  className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 text-xs"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setViajeACobrar(null)}
                  className="px-4 py-2 rounded-2xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoCobroViaje}
                  className="px-4 py-2 rounded-2xl font-semibold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-40 cursor-pointer"
                >
                  {guardandoCobroViaje ? "Guardando..." : "Guardar cobro"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Orden de pago / Pagar service o reparación */}
      {modalPagoOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 bg-amber-50 border-b border-amber-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-amber-950 flex items-center gap-2">
                {formPago.modo === "COMBUSTIBLE" ? (
                  <>
                    <Fuel className="w-4 h-4 text-amber-700" />
                    Registrar pago de combustible
                  </>
                ) : formPago.modo === "SERVICE" ? (
                  <>
                    <Wrench className="w-4 h-4 text-amber-700" />
                    Pagar service / reparación
                  </>
                ) : (
                  "Nueva orden de pago"
                )}
              </h2>
              <button
                type="button"
                onClick={() => setModalPagoOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={handleRegistrarPago}
              className="p-5 space-y-3.5 text-sm"
            >
              {formPago.modo === "SERVICE" ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Unidad (Camión / Cisterna)
                      </label>
                      <input
                        type="text"
                        disabled
                        value={unidadBloqueadaService}
                        className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 bg-slate-100 text-slate-700 font-semibold"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Proveedor
                      </label>
                      <input
                        type="text"
                        disabled
                        value={nombreProveedorBloqueado}
                        className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 bg-slate-100 text-slate-700 font-semibold"
                      />
                    </div>
                  </div>

                  <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-3 space-y-2">
                    <p className="text-xs font-bold text-amber-950">
                      Trabajos pendientes de pago
                    </p>
                    {servicesPendientesPago.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No hay services pendientes.
                      </p>
                    ) : (
                      <div className="max-h-44 overflow-y-auto divide-y divide-amber-200/60">
                        {servicesPendientesPago.map((srv) => {
                          const id = Number(srv.id);
                          const checked = Object.prototype.hasOwnProperty.call(
                            formPago.services_seleccionados,
                            id,
                          );
                          return (
                            <label
                              key={id}
                              className="py-2 flex items-center justify-between gap-2 text-xs cursor-pointer"
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => handleToggleServicePago(srv)}
                                  className="rounded border-slate-300 shrink-0"
                                />
                                <span className="truncate text-slate-900 font-semibold">
                                  {srv.detalle || "Sin detalle"}
                                </span>
                                <span className="text-slate-600 shrink-0">
                                  · {describirUnidadService(srv)} ·{" "}
                                  {formatearFecha(srv.fecha)}
                                </span>
                              </span>
                              <span className="font-mono font-bold text-amber-950 shrink-0">
                                {formatearMoneda(srv.saldo_pendiente)}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-600">
                    Proveedor
                  </label>
                  {formPago.proveedor_modo === "SIN_PROVEEDOR" ? (
                    <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-2xl border border-slate-200 bg-slate-50">
                      <span className="text-sm font-semibold text-slate-700">
                        Sin proveedor
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setFormPago((prev) => ({
                            ...prev,
                            proveedor_modo: "CATALOGO",
                            proveedor_id: "",
                          }))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-bold bg-white hover:bg-amber-50 text-amber-900 border border-amber-300 transition cursor-pointer shrink-0"
                      >
                        <Search className="w-3.5 h-3.5" />
                        Buscar proveedor
                      </button>
                    </div>
                  ) : (
                    <BuscadorProveedor
                      proveedores={proveedores}
                      modo={formPago.proveedor_modo}
                      proveedorId={formPago.proveedor_id}
                      placeholder="Buscar proveedor o rubro..."
                      onSelectProveedor={(id) =>
                        setFormPago((prev) => ({
                          ...prev,
                          proveedor_modo: "CATALOGO",
                          proveedor_id: id,
                        }))
                      }
                      onSelectOtro={() =>
                        setFormPago((prev) => ({
                          ...prev,
                          proveedor_modo: "SIN_PROVEEDOR",
                          proveedor_id: "",
                        }))
                      }
                      onClear={() =>
                        setFormPago((prev) => ({
                          ...prev,
                          proveedor_modo: "SIN_PROVEEDOR",
                          proveedor_id: "",
                        }))
                      }
                    />
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Fecha *
                  </label>
                  <input
                    type="date"
                    required
                    value={formPago.fecha}
                    onChange={(e) =>
                      setFormPago({ ...formPago, fecha: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Medio de pago *
                  </label>
                  <select
                    value={formPago.metodo_pago}
                    onChange={(e) =>
                      setFormPago({ ...formPago, metodo_pago: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 bg-white"
                  >
                    {TIPOS_PAGO.map((tp) => (
                      <option key={tp} value={tp}>
                        {tp}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Importe *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={formPago.importe_total}
                  onChange={(e) => handleCambioImportePago(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-2xl border border-slate-200"
                />
              </div>

              {formPago.modo === "GASTO" && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3 space-y-2.5">
                  <span className="block text-xs font-semibold text-slate-700">
                    IVA
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    {[
                      { id: "INCLUIDO_21", label: "Incluye IVA 21%" },
                      { id: "SIN_IVA", label: "Sin IVA" },
                      { id: "OTRO_IVA", label: "Otro IVA" },
                    ].map((op) => {
                      const activo = formPago.condicion_iva === op.id;
                      return (
                        <label
                          key={op.id}
                          className={`flex items-center gap-2 px-3 py-2 rounded-xl border cursor-pointer font-semibold transition ${
                            activo
                              ? "bg-amber-50 border-amber-400 text-amber-950"
                              : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100/70"
                          }`}
                        >
                          <input
                            type="radio"
                            name="condicion_iva_orden"
                            checked={activo}
                            onChange={() =>
                              setFormPago((prev) => ({
                                ...prev,
                                condicion_iva: op.id,
                              }))
                            }
                            className="accent-amber-600 shrink-0"
                          />
                          <span className="leading-tight whitespace-nowrap">
                            {op.label}
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  {formPago.condicion_iva === "OTRO_IVA" && (
                    <div className="flex items-center gap-2 pt-1">
                      <label className="text-xs font-semibold text-slate-700 shrink-0">
                        % IVA:
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={formPago.iva_otro_pct}
                        onChange={(e) =>
                          setFormPago((prev) => ({
                            ...prev,
                            iva_otro_pct: e.target.value,
                          }))
                        }
                        placeholder="Ej. 10.5"
                        className="w-28 px-3 py-1.5 rounded-xl border border-amber-300 bg-white text-xs font-semibold"
                      />
                    </div>
                  )}

                  {desgloseIvaOrdenPago.computa_iva === 1 && (
                    <p className="text-[11px] font-mono text-slate-600">
                      Neto: {formatearMoneda(desgloseIvaOrdenPago.importe_neto)}{" "}
                      · IVA ({desgloseIvaOrdenPago.iva_porcentaje}%):{" "}
                      {formatearMoneda(desgloseIvaOrdenPago.iva_monto)} · Total:{" "}
                      {formatearMoneda(desgloseIvaOrdenPago.importe_total)}
                    </p>
                  )}
                </div>
              )}

              {esChequeOrdenPago ? (
                <div className="space-y-3 p-3 rounded-2xl bg-sky-50/70 border border-sky-200">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Número de{" "}
                        {formPago.metodo_pago === "ECHEQ" ? "ECHEQ" : "cheque"}
                      </label>
                      <input
                        type="text"
                        value={formPago.numero_referencia}
                        onChange={(e) =>
                          setFormPago({
                            ...formPago,
                            numero_referencia: e.target.value,
                          })
                        }
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Banco
                      </label>
                      <input
                        type="text"
                        value={formPago.banco}
                        onChange={(e) =>
                          setFormPago({ ...formPago, banco: e.target.value })
                        }
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Fecha de vencimiento
                    </label>
                    <input
                      type="date"
                      value={formPago.fecha_vencimiento}
                      onChange={(e) =>
                        setFormPago({
                          ...formPago,
                          fecha_vencimiento: e.target.value,
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nro. referencia / comprobante
                  </label>
                  <input
                    type="text"
                    value={formPago.numero_referencia}
                    onChange={(e) =>
                      setFormPago({
                        ...formPago,
                        numero_referencia: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
              )}

              <div>
                {!mostrarObsPago ? (
                  <button
                    type="button"
                    onClick={() => setMostrarObsPago(true)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:text-amber-950 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Agregar observación
                  </button>
                ) : (
                  <input
                    type="text"
                    placeholder="Observación breve..."
                    value={formPago.observaciones}
                    onChange={(e) =>
                      setFormPago({
                        ...formPago,
                        observaciones: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 bg-white text-xs"
                  />
                )}
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalPagoOpen(false)}
                  className="px-4 py-2 rounded-2xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoPago}
                  className="px-4 py-2 rounded-2xl font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer"
                >
                  {guardandoPago ? "Guardando..." : "Registrar pago"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
