import { Router } from "express";
import {
  login,
  me,
  listarUsuarios,
  crearUsuario,
  actualizarUsuario,
  eliminarUsuario,
} from "../controllers/auth.controller.js";
import { verificarToken } from "../middlewares/auth.middleware.js";

const router = Router();

router.post("/login", login);
router.get("/me", verificarToken, me);

router.get("/usuarios", verificarToken, listarUsuarios);
router.post("/usuarios", verificarToken, crearUsuario);
router.put("/usuarios/:id", verificarToken, actualizarUsuario);
router.delete("/usuarios/:id", verificarToken, eliminarUsuario);

export default router;
