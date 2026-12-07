import { Router } from "express";
import {
  listarViajes,
  obtenerViajeDetalle,
  crearViaje,
  actualizarEstadoViaje,
  agregarParadaViaje,
  agregarCargaViaje,
} from "../controllers/viajes.controller.js";

const router = Router();

router.get("/", listarViajes);
router.get("/:id", obtenerViajeDetalle);
router.post("/", crearViaje);
router.patch("/:id/estado", actualizarEstadoViaje);
router.post("/:id/recorrido", agregarParadaViaje);
router.post("/:id/cargas", agregarCargaViaje);

export default router;
