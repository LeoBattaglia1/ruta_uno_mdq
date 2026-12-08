import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "ruta_uno_mdq_secret_2026";

export function verificarToken(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: "No autorizado. Iniciá sesión." });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded; // { id, nombre, usuario }
    next();
  } catch {
    return res.status(401).json({ error: "Sesión vencida o inválida" });
  }
}
