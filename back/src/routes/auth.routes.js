import { Router } from "express";
import { login, perfil } from "../controllers/auth.controller.js";

const router = Router();
router.post("/login", login);
router.get("/perfil", perfil);
export default router;
