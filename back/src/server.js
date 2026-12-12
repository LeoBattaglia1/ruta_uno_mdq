import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import pool from "./config/db.js";
import authRoutes from "./routes/auth.routes.js";
import catalogosRoutes from "./routes/catalogos.routes.js";
import flotaRoutes from "./routes/flota.routes.js";
import viajesRoutes from "./routes/viajes.routes.js";
import finanzasRoutes from "./routes/finanzas.routes.js";
import { verificarToken } from "./middlewares/auth.middleware.js";
import choferesRoutes from "./routes/choferes.routes.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

app.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ ok: true, db: "connected" });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/catalogos", catalogosRoutes);
app.use("/api/flota", flotaRoutes);
app.use("/api/viajes", viajesRoutes);
app.use("/api/finanzas", finanzasRoutes);
app.use("/api/catalogos", verificarToken, catalogosRoutes);
app.use("/api/flota", verificarToken, flotaRoutes);
app.use("/api/viajes", verificarToken, viajesRoutes);
app.use("/api/finanzas", verificarToken, finanzasRoutes);
app.use("/api/flota/choferes", choferesRoutes);

app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});
