import { Router } from "express";
import {
  listarViajes,
  obtenerViaje,
  crearViaje,
  actualizarViaje,
  cambiarEstadoViaje,
  eliminarViaje,
  actualizarPuntoRecorrido,
  listarDistancias,
  guardarDistancia,
  actualizarDistancia,
  eliminarDistancia,
} from "../controllers/viajes.controller.js";
const router = Router();

// Distancias (deben ir antes de /:id para evitar colisión de rutas)
router.get("/distancias", listarDistancias);
router.post("/distancias", guardarDistancia);
router.put("/distancias/:id", actualizarDistancia);
router.delete("/distancias/:id", eliminarDistancia);

// Viajes
router.get("/", listarViajes);
router.get("/:id", obtenerViaje);
router.post("/", crearViaje);
router.put("/:id", actualizarViaje);
router.patch("/:id/estado", cambiarEstadoViaje);
router.delete("/:id", eliminarViaje);

// Puntos de recorrido (viaje en proceso)
router.put("/:viajeId/recorrido/:paradaId", actualizarPuntoRecorrido);

export default router;
