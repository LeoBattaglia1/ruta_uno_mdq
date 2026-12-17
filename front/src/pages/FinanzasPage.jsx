import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Fuel,
  ListOrdered,
  Plus,
  Scale,
  Truck,
  Wallet,
  X,
} from "lucide-react";
import { apiRequest } from "../api/client";

function hoyISO() {
  const ahora = new Date();
  return `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, "0")}-${String(ahora.getDate()).padStart(2, "0")}`;
}

function mesActualISO() {
  return hoyISO().slice(0, 7);
}

function rangoSemanaDeFecha(fechaBaseISO) {
  const base = parseFechaLocal(fechaBaseISO) || new Date();
  const dia = base.getDay(); // 0 = dom, 1 = lun...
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

function montoDeViaje(v) {
  return Number(v.importe_estimado ?? v.importe_total ?? v.importe ?? 0);
}

function estaViajeSaldado(v) {
  if (Array.isArray(v.prefacturas) && v.prefacturas.length > 0) return true;
  if (Number(v.saldado ?? 0) === 1 || v.saldado === true) return true;
  if (Number(v.cobrado ?? 0) === 1 || v.cobrado === true) return true;
  if (String(v.estado_cobro || "").toUpperCase() === "COBRADO") return true;
  return false;
}

const EMPTY_ORDEN_PAGO = {
  proveedor_id: "",
  fecha: hoyISO(),
  metodo_pago: "TRANSFERENCIA",
  numero_referencia: "",
  banco: "",
  fecha_vencimiento: "",
  importe_total: "",
  observaciones: "",
  ids_seleccionados: [],
};

const EMPTY_COBRO = {
  cliente_id: "",
  viaje_id: "",
  fecha: hoyISO(),
  tipo_pago: "TRANSFERENCIA",
  numero_comprobante: "",
  banco: "",
  fecha_vencimiento: "",
  importe: "",
  observaciones: "",
};

export default function FinanzasPage() {
  const [clientes, setClientes] = useState([]);
  const [proveedores, setProveedores] = useState([]);
  const [estaciones, setEstaciones] = useState([]);
  const [viajes, setViajes] = useState([]);
  const [consumos, setConsumos] = useState([]);
  const [comprasGastos, setComprasGastos] = useState([]);
  const [ordenesPago, setOrdenesPago] = useState([]);
  const [cobros, setCobros] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [avisoOk, setAvisoOk] = useState("");

  // Solapas: 'clientes' | 'resumen' | 'ordenes_pago' | 'cobros'
  const [tab, setTab] = useState("clientes");

  // Filtro interno de la solapa Resumen: por defecto 'mensual'
  const [frecuenciaResumen, setFrecuenciaResumen] = useState("mensual"); // 'mensual' | 'semanal' | 'dia'
  const [mesResumen, setMesResumen] = useState(mesActualISO);
  const [fechaRefSemana, setFechaRefSemana] = useState(hoyISO);
  const [fechaDiaResumen, setFechaDiaResumen] = useState(hoyISO);

  const [clienteExpandidoId, setClienteExpandidoId] = useState(null);
  const [fechasCierreCliente, setFechasCierreCliente] = useState({});
  const [confirmSaldarCuenta, setConfirmSaldarCuenta] = useState(null);
  const [saldandoClienteId, setSaldandoClienteId] = useState(null);

  const [modalPagoOpen, setModalPagoOpen] = useState(false);
  const [formPago, setFormPago] = useState(EMPTY_ORDEN_PAGO);
  const [guardandoPago, setGuardandoPago] = useState(false);

  const [modalCobroOpen, setModalCobroOpen] = useState(false);
  const [formCobro, setFormCobro] = useState(EMPTY_COBRO);
  const [guardandoCobro, setGuardandoCobro] = useState(false);

  const cargarTodo = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [clis, provs, ests, vjs, cons, compras, ordenes, cobs] =
        await Promise.all([
          apiRequest("/catalogos/clientes").catch(() => []),
          apiRequest("/catalogos/proveedores").catch(() => []),
          apiRequest("/catalogos/estaciones-cliente").catch(() => []),
          apiRequest("/viajes").catch(() => []),
          apiRequest("/flota/consumos").catch(() => []),
          apiRequest("/finanzas/compras-gastos").catch(() => []),
          apiRequest("/finanzas/ordenes-pago").catch(() => []),
          apiRequest("/finanzas/cobros").catch(() => []),
        ]);

      setClientes(Array.isArray(clis) ? clis : []);
      setProveedores(Array.isArray(provs) ? provs : []);
      setEstaciones(Array.isArray(ests) ? ests : []);
      setViajes(Array.isArray(vjs) ? vjs : []);
      setConsumos(Array.isArray(cons) ? cons : []);
      setComprasGastos(Array.isArray(compras) ? compras : []);
      setOrdenesPago(Array.isArray(ordenes) ? ordenes : []);
      setCobros(Array.isArray(cobs) ? cobs : []);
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

  // Planilla desglosada para la solapa Resumen (mensual por defecto, semanal o día)
  const datosResumen = useMemo(() => {
    const semana = rangoSemanaDeFecha(fechaRefSemana);

    const coincideFecha = (fechaRaw) => {
      const iso = toFechaISO(fechaRaw);
      if (!iso) return false;
      if (frecuenciaResumen === "mensual") {
        return !mesResumen || iso.slice(0, 7) === mesResumen;
      }
      if (frecuenciaResumen === "semanal") {
        return iso >= semana.desde && iso <= semana.hasta;
      }
      if (frecuenciaResumen === "dia") {
        return !fechaDiaResumen || iso === fechaDiaResumen;
      }
      return true;
    };

    const entradas = cobros
      .filter((cb) => coincideFecha(cb.fecha))
      .map((cb) => ({
        id: `ent-${cb.id}`,
        fecha: cb.fecha,
        detalle: `${mapaClientes.get(Number(cb.cliente_id))?.nombre || `Cliente #${cb.cliente_id}`} · ${cb.tipo_pago}${cb.numero_comprobante ? ` #${cb.numero_comprobante}` : ""}`,
        monto: Number(cb.importe || 0),
      }));

    const salidas = ordenesPago
      .filter((op) => coincideFecha(op.fecha))
      .map((op) => ({
        id: `sal-${op.id}`,
        fecha: op.fecha,
        detalle: `${op.proveedor_nombre || `Proveedor #${op.proveedor_id}`} · ${op.numero_orden || `OP #${op.id}`} (${op.metodo_pago})`,
        monto: Number(op.importe_total || 0),
      }));

    const totalEntradas = entradas.reduce((a, x) => a + x.monto, 0);
    const totalSalidas = salidas.reduce((a, x) => a + x.monto, 0);
    const diferencia = Number((totalEntradas - totalSalidas).toFixed(2));

    return {
      semana,
      entradas,
      salidas,
      totalEntradas,
      totalSalidas,
      diferencia,
    };
  }, [
    cobros,
    ordenesPago,
    frecuenciaResumen,
    mesResumen,
    fechaRefSemana,
    fechaDiaResumen,
    mapaClientes,
  ]);

  // Pendientes de pago filtrados por proveedor elegido en Nueva Orden de Pago
  const pendientesProveedorSeleccionado = useMemo(() => {
    if (!formPago.proveedor_id) return [];
    return comprasGastos.filter(
      (cg) =>
        Number(cg.proveedor_id) === Number(formPago.proveedor_id) &&
        String(cg.estado_pago || "").toUpperCase() !== "PAGADA",
    );
  }, [comprasGastos, formPago.proveedor_id]);

  // Viajes NO saldados ni cobrados del cliente seleccionado al registrar cobro
  const viajesPendientesClienteCobro = useMemo(() => {
    if (!formCobro.cliente_id) return [];
    return viajes
      .filter(
        (v) =>
          Number(v.cliente_id) === Number(formCobro.cliente_id) &&
          !estaViajeSaldado(v),
      )
      .sort(
        (a, b) =>
          (parseFechaLocal(b.fecha_inicio_viaje)?.getTime() || 0) -
          (parseFechaLocal(a.fecha_inicio_viaje)?.getTime() || 0),
      );
  }, [viajes, formCobro.cliente_id]);

  // Cuentas por cliente habilitadas para saldar en cualquiera
  const cuentasClientes = useMemo(() => {
    return clientes
      .filter((c) => Number(c.activo ?? 1) === 1)
      .map((cli) => {
        const fechaCierre = fechasCierreCliente[cli.id] || hoyISO();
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

        const totalViajes = viajesPend.reduce(
          (acc, v) => acc + montoDeViaje(v),
          0,
        );
        const totalCargas = cargasPend.reduce(
          (acc, c) => acc + Number(c.importe || 0),
          0,
        );
        const saldoNeto = Number((totalViajes - totalCargas).toFixed(2));

        return {
          cliente: cli,
          fechaCierre,
          viajesPend,
          cargasPend,
          totalViajes,
          totalCargas,
          saldoNeto,
        };
      });
  }, [
    clientes,
    estaciones,
    proveedores,
    viajes,
    consumos,
    fechasCierreCliente,
  ]);

  const ejecutarSaldarCuenta = async (cuenta) => {
    const {
      cliente,
      fechaCierre,
      viajesPend,
      cargasPend,
      totalViajes,
      totalCargas,
      saldoNeto,
    } = cuenta;

    setConfirmSaldarCuenta(null);
    setSaldandoClienteId(cliente.id);
    setError("");
    setAvisoOk("");
    try {
      const detalleViajes = viajesPend.map((v) => ({
        viaje_id: Number(v.id),
        fecha: v.fecha_inicio_viaje,
        camion_patente: v.camion_patente || null,
        importe: Number(montoDeViaje(v).toFixed(2)),
      }));

      const detalleCargas = cargasPend.map((c) => ({
        consumo_id: Number(c.id),
        fecha: c.fecha,
        camion_patente: c.camion_patente || null,
        importe: Number(Number(c.importe || 0).toFixed(2)),
      }));

      await apiRequest(`/finanzas/clientes/${cliente.id}/saldar`, {
        method: "POST",
        body: JSON.stringify({
          cliente_id: Number(cliente.id),
          fecha_cierre: fechaCierre,
          periodo_hasta: fechaCierre,
          viaje_ids: viajesPend.map((v) => Number(v.id)),
          consumo_ids: cargasPend.map((c) => Number(c.id)),
          viajes: detalleViajes,
          cargas_combustible: detalleCargas,
          total_viajes: Number(totalViajes.toFixed(2)),
          total_cargas: Number(totalCargas.toFixed(2)),
          saldo_neto: saldoNeto,
          diferencia: saldoNeto,
          observaciones: `Liquidación al ${formatearFecha(fechaCierre)} (${viajesPend.length} viajes · ${cargasPend.length} cargas)`,
        }),
      });
      setAvisoOk(
        `Cuenta de ${cliente.nombre} saldada al ${formatearFecha(fechaCierre)}.`,
      );
      await cargarTodo();
    } catch (err) {
      setError(err.message || "No se pudo saldar la cuenta");
    } finally {
      setSaldandoClienteId(null);
    }
  };

  const handleTogglePendientePago = (itemId) => {
    setFormPago((prev) => {
      const yaEsta = prev.ids_seleccionados.includes(itemId);
      const nuevosIds = yaEsta
        ? prev.ids_seleccionados.filter((x) => x !== itemId)
        : [...prev.ids_seleccionados, itemId];

      const sumaTildados = comprasGastos
        .filter((cg) => nuevosIds.includes(Number(cg.id)))
        .reduce((acc, cg) => acc + Number(cg.importe_total || 0), 0);

      return {
        ...prev,
        ids_seleccionados: nuevosIds,
        importe_total: nuevosIds.length > 0 ? String(sumaTildados) : "",
      };
    });
  };

  const handleRegistrarPago = async (e) => {
    e.preventDefault();
    setGuardandoPago(true);
    setError("");
    try {
      const seleccionados = comprasGastos.filter((cg) =>
        formPago.ids_seleccionados.includes(Number(cg.id)),
      );
      const totalOrden = Number(formPago.importe_total || 0);

      const items = seleccionados.map((cg) => ({
        compra_gasto_id: Number(cg.id),
        importe_abonado:
          seleccionados.length === 1
            ? totalOrden
            : Number(cg.importe_total || 0),
      }));

      const extraCheque = [
        formPago.banco ? `Banco: ${formPago.banco}` : null,
        formPago.fecha_vencimiento
          ? `Vto: ${formatearFecha(formPago.fecha_vencimiento)}`
          : null,
      ]
        .filter(Boolean)
        .join(" · ");

      const obsFinal = [formPago.observaciones, extraCheque]
        .filter(Boolean)
        .join(" | ");

      await apiRequest("/finanzas/ordenes-pago/completa", {
        method: "POST",
        body: JSON.stringify({
          proveedor_id: Number(formPago.proveedor_id),
          fecha: formPago.fecha,
          metodo_pago: formPago.metodo_pago,
          numero_referencia: formPago.numero_referencia || null,
          importe_total: totalOrden,
          observaciones: obsFinal || null,
          items,
        }),
      });
      setModalPagoOpen(false);
      setFormPago(EMPTY_ORDEN_PAGO);
      setAvisoOk("Orden de pago registrada.");
      await cargarTodo();
    } catch (err) {
      setError(err.message || "No se pudo registrar la orden de pago");
    } finally {
      setGuardandoPago(false);
    }
  };

  const handleSeleccionarClienteCobro = (nuevoClienteId) => {
    setFormCobro((prev) => ({
      ...prev,
      cliente_id: nuevoClienteId,
      viaje_id: "",
      importe: "",
    }));
  };

  const handleSeleccionarViajeCobro = (nuevoViajeId) => {
    const viajeObj = viajesPendientesClienteCobro.find(
      (v) => Number(v.id) === Number(nuevoViajeId),
    );
    setFormCobro((prev) => ({
      ...prev,
      viaje_id: nuevoViajeId,
      importe: viajeObj ? String(montoDeViaje(viajeObj) || "") : prev.importe,
    }));
  };

  const handleRegistrarCobro = async (e) => {
    e.preventDefault();
    setGuardandoCobro(true);
    setError("");
    try {
      const viajeObj = formCobro.viaje_id
        ? viajesPendientesClienteCobro.find(
            (v) => Number(v.id) === Number(formCobro.viaje_id),
          )
        : null;

      const detalleViaje = viajeObj
        ? `Viaje #${viajeObj.id} (${formatearFecha(viajeObj.fecha_inicio_viaje)}${viajeObj.camion_patente ? ` · ${viajeObj.camion_patente}` : ""})`
        : null;

      const detalleExtra = [
        detalleViaje,
        formCobro.banco ? `Banco: ${formCobro.banco}` : null,
        formCobro.observaciones || null,
      ]
        .filter(Boolean)
        .join(" · ");

      await apiRequest("/finanzas/cobros", {
        method: "POST",
        body: JSON.stringify({
          cliente_id: Number(formCobro.cliente_id),
          viaje_id: viajeObj ? Number(viajeObj.id) : null,
          fecha: formCobro.fecha,
          tipo_pago: formCobro.tipo_pago,
          numero_comprobante: formCobro.numero_comprobante || null,
          fecha_vencimiento: formCobro.fecha_vencimiento || null,
          importe: Number(formCobro.importe),
          observaciones: detalleExtra || null,
        }),
      });
      setModalCobroOpen(false);
      setFormCobro(EMPTY_COBRO);
      setAvisoOk("Cobro registrado.");
      await cargarTodo();
    } catch (err) {
      setError(err.message || "No se pudo registrar el cobro");
    } finally {
      setGuardandoCobro(false);
    }
  };

  const esChequeOrdenPago = ["CHEQUE", "ECHEQ"].includes(
    String(formPago.metodo_pago || "").toUpperCase(),
  );

  const esChequeCobro = ["CHEQUE", "ECHEQ"].includes(
    String(formCobro.tipo_pago || "").toUpperCase(),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-800">
          Finanzas
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("ordenes_pago")}
            className="neuro-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-bold text-slate-700 cursor-pointer"
          >
            <ListOrdered className="w-4 h-4 text-indigo-700" />
            Ver órdenes de pago ({ordenesPago.length})
          </button>

          <button
            type="button"
            onClick={() => {
              setFormCobro(EMPTY_COBRO);
              setModalCobroOpen(true);
            }}
            className="neuro-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl text-xs font-bold text-slate-700 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-emerald-700" />
            Registrar cobro
          </button>

          <button
            type="button"
            onClick={() => {
              setFormPago(EMPTY_ORDEN_PAGO);
              setModalPagoOpen(true);
            }}
            className="neuro-btn-add inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-xs font-bold text-white cursor-pointer"
          >
            <Wallet className="w-4 h-4" />
            Nueva orden de pago
          </button>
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

      {/* Solapas */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setTab("clientes")}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-2xl text-xs font-semibold transition cursor-pointer ${
            tab === "clientes"
              ? "neuro-btn-active text-white"
              : "neuro-btn text-slate-700"
          }`}
        >
          <Scale className="w-3.5 h-3.5" />
          Clientes / Saldar
        </button>

        <button
          type="button"
          onClick={() => setTab("resumen")}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-2xl text-xs font-semibold transition cursor-pointer ${
            tab === "resumen"
              ? "neuro-btn-active text-white"
              : "neuro-btn text-slate-700"
          }`}
        >
          <CalendarRange className="w-3.5 h-3.5" />
          Resumen
        </button>

        <button
          type="button"
          onClick={() => setTab("ordenes_pago")}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-2xl text-xs font-semibold transition cursor-pointer ${
            tab === "ordenes_pago"
              ? "neuro-btn-active text-white"
              : "neuro-btn text-slate-700"
          }`}
        >
          <ListOrdered className="w-3.5 h-3.5" />
          Órdenes de pago ({ordenesPago.length})
        </button>

        <button
          type="button"
          onClick={() => setTab("cobros")}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-2xl text-xs font-semibold transition cursor-pointer ${
            tab === "cobros"
              ? "neuro-btn-active text-white"
              : "neuro-btn text-slate-700"
          }`}
        >
          <Wallet className="w-3.5 h-3.5" />
          Cobros ({cobros.length})
        </button>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500 py-6">Cargando finanzas...</p>
      ) : tab === "clientes" ? (
        <div className="space-y-3">
          {cuentasClientes.map((cuenta) => {
            const {
              cliente,
              fechaCierre,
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
                className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden"
              >
                <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                    <span className="text-sm sm:text-base font-extrabold text-slate-900">
                      {cliente.nombre}
                    </span>

                    <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full">
                      {viajesPend.length} viajes · {cargasPend.length} cargas
                    </span>

                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold font-mono border ${
                        esPositivo
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : esNegativo
                            ? "bg-rose-50 text-rose-800 border-rose-200"
                            : "bg-slate-50 text-slate-600 border-slate-200"
                      }`}
                    >
                      Saldo: {formatearSaldoConSigno(saldoNeto)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="date"
                      value={fechaCierre}
                      onChange={(e) =>
                        setFechasCierreCliente((prev) => ({
                          ...prev,
                          [cliente.id]: e.target.value || hoyISO(),
                        }))
                      }
                      className="px-2.5 py-1 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700"
                    />

                    <button
                      type="button"
                      disabled={saldandoClienteId === cliente.id}
                      onClick={() => setConfirmSaldarCuenta(cuenta)}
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
                  <div className="px-5 pb-4 pt-3 border-t border-slate-100 bg-slate-50/40 grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div className="rounded-2xl border border-sky-200/80 bg-white p-3 space-y-2">
                      <div className="flex items-center justify-between border-b border-sky-100 pb-1.5">
                        <span className="text-xs font-bold text-sky-900 flex items-center gap-1.5">
                          <Truck className="w-3.5 h-3.5 text-sky-700" />
                          Viajes ({viajesPend.length})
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
                                {v.camion_patente || `Camión #${v.camion_id}`}
                              </span>
                              <span className="font-bold text-emerald-800">
                                {formatearMoneda(montoDeViaje(v))}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-2xl border border-amber-200/80 bg-white p-3 space-y-2">
                      <div className="flex items-center justify-between border-b border-amber-100 pb-1.5">
                        <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                          <Fuel className="w-3.5 h-3.5 text-amber-700" />
                          Combustibles ({cargasPend.length})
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
                                {formatearFecha(c.fecha)} ·{" "}
                                {c.camion_patente || `Camión #${c.camion_id}`}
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
      ) : tab === "resumen" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 px-4 py-3">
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
                      ? "bg-slate-800 text-white border-slate-900"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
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
                  className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-800"
                />
              )}

              {frecuenciaResumen === "semanal" && (
                <>
                  <span className="text-slate-500 font-semibold">
                    {formatearFecha(datosResumen.semana.desde)} al{" "}
                    {formatearFecha(datosResumen.semana.hasta)}
                  </span>
                  <input
                    type="date"
                    value={fechaRefSemana}
                    onChange={(e) =>
                      setFechaRefSemana(e.target.value || hoyISO())
                    }
                    className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-800"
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
                  className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-bold text-slate-800"
                />
              )}

              <span
                className={`px-3 py-1.5 rounded-xl font-mono font-extrabold border ${
                  datosResumen.diferencia > 0
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                    : datosResumen.diferencia < 0
                      ? "bg-rose-50 text-rose-800 border-rose-200"
                      : "bg-slate-50 text-slate-700 border-slate-200"
                }`}
              >
                Saldo: {formatearSaldoConSigno(datosResumen.diferencia)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-3xl border border-emerald-200 shadow-xs p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h2 className="text-sm font-extrabold text-emerald-900 uppercase tracking-wider">
                  Entradas ({datosResumen.entradas.length})
                </h2>
                <span className="text-sm font-black font-mono text-emerald-800">
                  {formatearMoneda(datosResumen.totalEntradas)}
                </span>
              </div>
              {datosResumen.entradas.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  Sin entradas en este período.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-400">
                        <th className="py-2 pr-3">Fecha</th>
                        <th className="py-2 px-3">Detalle</th>
                        <th className="py-2 pl-3 text-right">Monto</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {datosResumen.entradas.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50">
                          <td className="py-2 pr-3 font-semibold text-slate-700 whitespace-nowrap">
                            {formatearFecha(item.fecha)}
                          </td>
                          <td className="py-2 px-3 text-slate-800">
                            {item.detalle}
                          </td>
                          <td className="py-2 pl-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                            {formatearMoneda(item.monto)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="bg-white rounded-3xl border border-rose-200 shadow-xs p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h2 className="text-sm font-extrabold text-rose-900 uppercase tracking-wider">
                  Salidas ({datosResumen.salidas.length})
                </h2>
                <span className="text-sm font-black font-mono text-rose-800">
                  {formatearMoneda(datosResumen.totalSalidas)}
                </span>
              </div>
              {datosResumen.salidas.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  Sin salidas en este período.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-400">
                        <th className="py-2 pr-3">Fecha</th>
                        <th className="py-2 px-3">Detalle</th>
                        <th className="py-2 pl-3 text-right">Monto</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {datosResumen.salidas.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50">
                          <td className="py-2 pr-3 font-semibold text-slate-700 whitespace-nowrap">
                            {formatearFecha(item.fecha)}
                          </td>
                          <td className="py-2 px-3 text-slate-800">
                            {item.detalle}
                          </td>
                          <td className="py-2 pl-3 text-right font-mono font-bold text-rose-700 whitespace-nowrap">
                            {formatearMoneda(item.monto)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : tab === "ordenes_pago" ? (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 className="text-base font-extrabold text-slate-800">
              Órdenes de pago ({ordenesPago.length})
            </h2>
            <button
              type="button"
              onClick={() => {
                setFormPago(EMPTY_ORDEN_PAGO);
                setModalPagoOpen(true);
              }}
              className="neuro-btn-add inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-2xl text-xs font-bold text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Nueva orden de pago
            </button>
          </div>

          {ordenesPago.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              No hay órdenes de pago registradas.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {ordenesPago.map((op) => (
                <div
                  key={op.id}
                  className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-bold text-slate-900">
                      {op.numero_orden || `OP #${op.id}`} ·{" "}
                      {op.proveedor_nombre || `Proveedor #${op.proveedor_id}`}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatearFecha(op.fecha)} · {op.metodo_pago}
                      {op.numero_referencia ? ` #${op.numero_referencia}` : ""}
                      {op.observaciones ? ` · ${op.observaciones}` : ""}
                    </p>
                  </div>
                  <span className="font-extrabold font-mono text-rose-800 shrink-0">
                    {formatearMoneda(op.importe_total)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-slate-800">
            Cobros registrados ({cobros.length})
          </h2>
          {cobros.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">
              Sin cobros registrados.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {cobros.map((cb) => {
                const cliNombre =
                  mapaClientes.get(Number(cb.cliente_id))?.nombre ||
                  `Cliente #${cb.cliente_id}`;
                return (
                  <div
                    key={cb.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-800">
                        {cliNombre} · {cb.tipo_pago}
                        {cb.numero_comprobante
                          ? ` #${cb.numero_comprobante}`
                          : ""}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {formatearFecha(cb.fecha)}
                        {cb.fecha_vencimiento
                          ? ` · Vto: ${formatearFecha(cb.fecha_vencimiento)}`
                          : ""}
                        {cb.observaciones ? ` · ${cb.observaciones}` : ""}
                      </p>
                    </div>
                    <span className="font-extrabold text-emerald-800 font-mono shrink-0">
                      {formatearMoneda(cb.importe)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal de confirmación para Saldar cuenta (reemplaza alerta del navegador) */}
      {confirmSaldarCuenta && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-800">
                Confirmar saldado de cuenta
              </h2>
              <button
                type="button"
                onClick={() => setConfirmSaldarCuenta(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-sm">
              <p className="text-slate-700">
                Vas a registrar el cierre de{" "}
                <strong className="text-slate-900">
                  {confirmSaldarCuenta.cliente.nombre}
                </strong>{" "}
                al{" "}
                <strong className="text-slate-900">
                  {formatearFecha(confirmSaldarCuenta.fechaCierre)}
                </strong>{" "}
                con {confirmSaldarCuenta.viajesPend.length} viajes y{" "}
                {confirmSaldarCuenta.cargasPend.length} cargas de combustible.
              </p>

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600">Total viajes:</span>
                  <span className="font-mono font-bold text-emerald-800">
                    {formatearMoneda(confirmSaldarCuenta.totalViajes)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total combustibles:</span>
                  <span className="font-mono font-bold text-rose-800">
                    {formatearMoneda(confirmSaldarCuenta.totalCargas)}
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-200 font-bold">
                  <span className="text-slate-800">Saldo:</span>
                  <span className="font-mono text-slate-900">
                    {formatearSaldoConSigno(confirmSaldarCuenta.saldoNeto)}
                  </span>
                </div>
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
                  className="neuro-btn-add px-4 py-2 rounded-2xl font-semibold text-white cursor-pointer"
                >
                  Confirmar saldar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Nueva Orden de Pago */}
      {modalPagoOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-800">
                Nueva orden de pago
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
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Proveedor *
                </label>
                <select
                  required
                  value={formPago.proveedor_id}
                  onChange={(e) =>
                    setFormPago({
                      ...formPago,
                      proveedor_id: e.target.value,
                      ids_seleccionados: [],
                      importe_total: "",
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 bg-white"
                >
                  <option value="">Seleccionar proveedor...</option>
                  {proveedores.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre} ({p.rubro})
                    </option>
                  ))}
                </select>
              </div>

              {formPago.proveedor_id &&
                pendientesProveedorSeleccionado.length > 0 && (
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                    <p className="text-xs font-bold text-slate-700">
                      Pendientes del proveedor:
                    </p>
                    <div className="max-h-36 overflow-y-auto divide-y divide-slate-200/70">
                      {pendientesProveedorSeleccionado.map((cg) => {
                        const checked = formPago.ids_seleccionados.includes(
                          Number(cg.id),
                        );
                        return (
                          <label
                            key={cg.id}
                            className="py-1.5 flex items-center justify-between gap-2 text-xs cursor-pointer"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  handleTogglePendientePago(Number(cg.id))
                                }
                                className="rounded border-slate-300"
                              />
                              <span className="font-semibold text-slate-800 truncate">
                                {formatearFecha(cg.fecha)} · {cg.concepto}
                              </span>
                            </span>
                            <span className="font-mono font-bold text-slate-900 shrink-0">
                              {formatearMoneda(cg.importe_total)}
                            </span>
                          </label>
                        );
                      })}
                    </div>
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
                    <option value="TRANSFERENCIA">TRANSFERENCIA</option>
                    <option value="ECHEQ">ECHEQ</option>
                    <option value="CHEQUE">CHEQUE</option>
                    <option value="EFECTIVO">EFECTIVO</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Importe abonado *
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={formPago.importe_total}
                  onChange={(e) =>
                    setFormPago({
                      ...formPago,
                      importe_total: e.target.value,
                    })
                  }
                  className="w-full px-3.5 py-2 rounded-2xl border border-slate-200"
                />
              </div>

              {esChequeOrdenPago ? (
                <div className="space-y-3 p-3 rounded-2xl bg-sky-50/50 border border-sky-200/80">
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
                  className="neuro-btn-add px-4 py-2 rounded-2xl font-semibold text-white cursor-pointer"
                >
                  {guardandoPago ? "Guardando..." : "Registrar pago"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Registrar Cobro */}
      {modalCobroOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-lg rounded-3xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-800">
                Registrar cobro
              </h2>
              <button
                type="button"
                onClick={() => setModalCobroOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={handleRegistrarCobro}
              className="p-5 space-y-3.5 text-sm"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Cliente *
                </label>
                <select
                  required
                  value={formCobro.cliente_id}
                  onChange={(e) =>
                    handleSeleccionarClienteCobro(e.target.value)
                  }
                  className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 bg-white"
                >
                  <option value="">Seleccionar cliente...</option>
                  {clientes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              </div>

              {formCobro.cliente_id &&
                viajesPendientesClienteCobro.length > 0 && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Viaje pendiente a cobrar
                    </label>
                    <select
                      value={formCobro.viaje_id}
                      onChange={(e) =>
                        handleSeleccionarViajeCobro(e.target.value)
                      }
                      className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 bg-white"
                    >
                      <option value="">Seleccionar viaje...</option>
                      {viajesPendientesClienteCobro.map((v) => (
                        <option key={v.id} value={v.id}>
                          #{v.id} · {formatearFecha(v.fecha_inicio_viaje)} ·{" "}
                          {v.camion_patente || `Camión #${v.camion_id}`} ·{" "}
                          {formatearMoneda(montoDeViaje(v))}
                        </option>
                      ))}
                    </select>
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
                    value={formCobro.fecha}
                    onChange={(e) =>
                      setFormCobro({ ...formCobro, fecha: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Medio de cobro *
                  </label>
                  <select
                    value={formCobro.tipo_pago}
                    onChange={(e) =>
                      setFormCobro({ ...formCobro, tipo_pago: e.target.value })
                    }
                    className="w-full px-3.5 py-2 rounded-2xl border border-slate-200 bg-white"
                  >
                    <option value="TRANSFERENCIA">TRANSFERENCIA</option>
                    <option value="EFECTIVO">EFECTIVO</option>
                    <option value="CHEQUE">CHEQUE</option>
                    <option value="ECHEQ">ECHEQ</option>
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
                  value={formCobro.importe}
                  onChange={(e) =>
                    setFormCobro({ ...formCobro, importe: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-2xl border border-slate-200"
                />
              </div>

              {esChequeCobro && (
                <div className="space-y-3 p-3 rounded-2xl bg-emerald-50/50 border border-emerald-200/80">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Número de cheque / ECHEQ
                      </label>
                      <input
                        type="text"
                        value={formCobro.numero_comprobante}
                        onChange={(e) =>
                          setFormCobro({
                            ...formCobro,
                            numero_comprobante: e.target.value,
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
                        value={formCobro.banco}
                        onChange={(e) =>
                          setFormCobro({ ...formCobro, banco: e.target.value })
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
                      value={formCobro.fecha_vencimiento}
                      onChange={(e) =>
                        setFormCobro({
                          ...formCobro,
                          fecha_vencimiento: e.target.value,
                        })
                      }
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalCobroOpen(false)}
                  className="px-4 py-2 rounded-2xl text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoCobro}
                  className="neuro-btn-add px-4 py-2 rounded-2xl font-semibold text-white cursor-pointer"
                >
                  {guardandoCobro ? "Guardando..." : "Guardar cobro"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
