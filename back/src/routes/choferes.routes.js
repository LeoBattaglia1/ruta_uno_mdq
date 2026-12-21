import { Router } from "express";
import {
  listarChoferes,
  listarNovedadesChofer,
  obtenerChoferDetalle,
  crearChofer,
  actualizarChofer,
  cambiarEstadoChofer,
  crearNovedadChofer,
  crearLicenciaChofer,
} from "../controllers/choferes.controller.js";

const router = Router();
router.get("/", listarChoferes);
router.get("/novedades-chofer", listarNovedadesChofer);
router.get("/:id", obtenerChoferDetalle);
router.post("/", crearChofer);
router.put("/:id", actualizarChofer);
router.patch("/:id/estado", cambiarEstadoChofer);
router.post("/:id/novedades", crearNovedadChofer);
router.post("/:id/licencias", crearLicenciaChofer);
export default router;
