import { Router } from "express";
import {
  listarPrefacturas,
  crearPrefactura,
  listarCobros,
  crearCobro,
  listarComprasGastos,
  crearCompraGasto,
  listarOrdenesPago,
  crearOrdenPago,
} from "../controllers/finanzas.controller.js";

const router = Router();

router.get("/prefacturas", listarPrefacturas);
router.post("/prefacturas", crearPrefactura);

router.get("/cobros", listarCobros);
router.post("/cobros", crearCobro);

router.get("/compras-gastos", listarComprasGastos);
router.post("/compras-gastos", crearCompraGasto);

router.get("/ordenes-pago", listarOrdenesPago);
router.post("/ordenes-pago", crearOrdenPago);

export default router;
