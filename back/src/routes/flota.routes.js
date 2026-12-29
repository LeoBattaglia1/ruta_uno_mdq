import { Router } from "express";
import {
  listarCamiones,
  crearCamion,
  actualizarCamion,
  renovarVencimientoCamion,
  listarCisternas,
  crearCisterna,
  actualizarCisterna,
  listarChoferes,
  crearChofer,
  listarNovedadesChofer,
  crearNovedadChofer,
  listarServices,
  crearService,
  actualizarService,
  eliminarService,
  listarConsumos,
  crearConsumo,
  actualizarConsumo,
  eliminarConsumo,
} from "../controllers/flota.controller.js";

const router = Router();

router.get("/camiones", listarCamiones);
router.post("/camiones", crearCamion);
router.put("/camiones/:id", actualizarCamion);
router.post("/camiones/:id/renovar-vencimiento", renovarVencimientoCamion);

router.get("/cisternas", listarCisternas);
router.post("/cisternas", crearCisterna);
router.put("/cisternas/:id", actualizarCisterna);

router.get("/choferes", listarChoferes);
router.post("/choferes", crearChofer);

router.get("/novedades", listarNovedadesChofer);
router.get("/novedades-chofer", listarNovedadesChofer);
router.post("/novedades", crearNovedadChofer);

router.get("/services", listarServices);
router.post("/services", crearService);
router.put("/services/:id", actualizarService);
router.delete("/services/:id", eliminarService);

router.get("/consumos", listarConsumos);
router.post("/consumos", crearConsumo);
router.put("/consumos/:id", actualizarConsumo);
router.delete("/consumos/:id", eliminarConsumo);

export default router;
