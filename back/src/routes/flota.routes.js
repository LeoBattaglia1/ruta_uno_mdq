import { Router } from "express";
import {
  listarCamiones,
  crearCamion,
  actualizarCamion,
  listarChoferes,
  crearChofer,
  listarNovedadesChofer,
  crearNovedadChofer,
  listarServices,
  crearService,
  listarConsumos,
  crearConsumo,
} from "../controllers/flota.controller.js";

const router = Router();

router.get("/camiones", listarCamiones);
router.post("/camiones", crearCamion);
router.put("/camiones/:id", actualizarCamion);

router.get("/choferes", listarChoferes);
router.post("/choferes", crearChofer);

router.get("/novedades", listarNovedadesChofer);
router.post("/novedades", crearNovedadChofer);

router.get("/services", listarServices);
router.post("/services", crearService);

router.get("/consumos", listarConsumos);
router.post("/consumos", crearConsumo);

export default router;
