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
  actualizarEstacionCliente,
  cambiarEstadoUbicacion,
  eliminarUbicacion,
  obtenerPreciosViaje,
  guardarPreciosViaje,
  obtenerSeguroFlota,
  guardarSeguroFlota,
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

router.get("/precios-viaje", obtenerPreciosViaje);
router.put("/precios-viaje", guardarPreciosViaje);

router.get("/seguros-flota", obtenerSeguroFlota);
router.put("/seguros-flota", guardarSeguroFlota);

router.get("/estaciones-cliente", listarEstacionesCliente);
router.post("/estaciones-cliente", crearEstacionCliente);
router.put("/estaciones-cliente/:id", actualizarEstacionCliente);
export default router;
