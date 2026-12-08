import { Router } from "express";
import {
  listarViajes,
  obtenerViaje,
  crearViaje,
  actualizarViaje,
  cambiarEstadoViaje,
  eliminarViaje,
} from "../controllers/viajes.controller.js";

const router = Router();

router.get("/", listarViajes);
router.get("/:id", obtenerViaje);
router.post("/", crearViaje);
router.put("/:id", actualizarViaje);
router.patch("/:id/estado", cambiarEstadoViaje);
router.delete("/:id", eliminarViaje);

export default router;
