import { Router } from "express";
import {
  listarPrefacturas,
  listarPrefacturaViajes,
  crearPrefactura,
  listarCobros,
  crearCobro,
  listarComprasGastos,
  crearCompraGasto,
  actualizarEstadoCompraGasto,
  listarOrdenesPago,
  crearOrdenPago,
  registrarOrdenPagoCompleta,
  actualizarObservacionOrdenPago,
  saldarCuentaCliente,
  listarSaldadosCliente,
} from "../controllers/finanzas.controller.js";
import { listarNovedadesChofer } from "../controllers/choferes.controller.js";

const router = Router();

router.get("/prefacturas", listarPrefacturas);
router.get("/prefacturas-viajes", listarPrefacturaViajes);
router.post("/prefacturas", crearPrefactura);

router.get("/cobros", listarCobros);
router.post("/cobros", crearCobro);

router.get("/compras-gastos", listarComprasGastos);
router.post("/compras-gastos", crearCompraGasto);
router.patch("/compras-gastos/:id/estado", actualizarEstadoCompraGasto);

router.get("/ordenes-pago", listarOrdenesPago);
router.post("/ordenes-pago", crearOrdenPago);
router.post("/ordenes-pago/completa", registrarOrdenPagoCompleta);
router.patch("/ordenes-pago/:id", actualizarObservacionOrdenPago);

router.get("/novedades-chofer", listarNovedadesChofer);

router.post("/clientes/:id/saldar", saldarCuentaCliente);
router.get("/clientes/:id/saldados", listarSaldadosCliente);

export default router;
