import { Router } from "express";
import {
  listarUbicaciones,
  crearUbicacion,
  listarClientes,
  crearCliente,
  actualizarCliente,
  cambiarEstadoCliente,
  listarEstacionesCliente,
  crearEstacionCliente,
  listarProveedores,
  crearProveedor,
  actualizarProveedor,
  cambiarEstadoProveedor,
  actualizarUbicacion,
  cambiarEstadoUbicacion,
  eliminarUbicacion,
} from "../controllers/catalogos.controller.js";

const router = Router();

router.get("/ubicaciones", listarUbicaciones);
router.post("/ubicaciones", crearUbicacion);

router.get("/clientes", listarClientes);
router.post("/clientes", crearCliente);
router.put("/clientes/:id", actualizarCliente);
router.patch("/clientes/:id/estado", cambiarEstadoCliente);

router.get("/estaciones-cliente", listarEstacionesCliente);
router.post("/estaciones-cliente", crearEstacionCliente);

router.get("/proveedores", listarProveedores);
router.post("/proveedores", crearProveedor);
router.put("/proveedores/:id", actualizarProveedor);
router.patch("/proveedores/:id/estado", cambiarEstadoProveedor);

router.put("/ubicaciones/:id", actualizarUbicacion);
router.patch("/ubicaciones/:id/estado", cambiarEstadoUbicacion);
router.delete("/ubicaciones/:id", eliminarUbicacion);

export default router;
