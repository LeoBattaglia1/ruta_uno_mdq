import { Router } from "express";
import {
  listarViajes,
  obtenerViaje,
  crearViaje,
  actualizarViaje,
  cambiarEstadoViaje,
  eliminarViaje,
  actualizarPuntoRecorrido,
} from "../controllers/viajes.controller.js";

const router = Router();

router.get("/", listarViajes);
router.get("/:id", obtenerViaje);
router.post("/", crearViaje);
router.put("/:id", actualizarViaje);
router.patch("/:id/estado", cambiarEstadoViaje);
router.put("/:viajeId/recorrido/:paradaId", actualizarPuntoRecorrido);
router.delete("/:id", eliminarViaje);

export default router;
