import { Router } from "express";
import {
  listarCamiones,
  crearCamion,
  actualizarCamion,
  renovarVencimientoCamion,
  listarChoferes,
  crearChofer,
  listarNovedadesChofer,
  crearNovedadChofer,
  listarServices,
  crearService,
  listarConsumos,
  crearConsumo,
  actualizarService,
  actualizarConsumo,
  eliminarService,
  eliminarConsumo,
} from "../controllers/flota.controller.js";

const router = Router();

router.get("/camiones", listarCamiones);
router.post("/camiones", crearCamion);
router.put("/camiones/:id", actualizarCamion);
router.post("/camiones/:id/renovar-vencimiento", renovarVencimientoCamion);

router.get("/choferes", listarChoferes);
router.post("/choferes", crearChofer);

router.get("/novedades", listarNovedadesChofer);
router.get("/novedades-chofer", listarNovedadesChofer);
router.post("/novedades", crearNovedadChofer);

router.get("/services", listarServices);
router.post("/services", crearService);

router.get("/consumos", listarConsumos);
router.post("/consumos", crearConsumo);
router.put("/services/:id", actualizarService);
router.delete("/services/:id", eliminarService);
router.put("/consumos/:id", actualizarConsumo);
router.delete("/consumos/:id", eliminarConsumo);

export default router;
