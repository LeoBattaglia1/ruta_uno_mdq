import bcrypt from "bcryptjs";
import pool from "../config/db.js";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "ruta_uno_mdq_secret_2026";

const TABLA_A_MODULO = {
  viajes: "viajes",
  viaje_recorrido: "viajes",
  viaje_cargas: "viajes",
  camiones: "flota",
  services: "flota",
  consumos_combustible: "flota",
  choferes: "choferes",
  chofer_novedades: "choferes",
  chofer_licencias: "choferes",
  clientes: "clientes",
  estaciones_cliente: "clientes",
  saldado_clientes: "clientes",
  proveedores: "proveedores",
  ordenes_pago: "proveedores",
  prefacturas: "finanzas",
  cobros_clientes: "finanzas",
  compras_gastos: "finanzas",
  usuarios: "configuracion",
  ubicaciones: "configuracion",
};

export async function registrarAuditoria(
  connOrPool,
  { usuarioId, tabla, registroId, accion, detalle },
) {
  const db = connOrPool || pool;
  if (!tabla || registroId == null || !accion) return;

  try {
    await db.query(
      `INSERT INTO auditoria_logs
        (usuario_id, tabla_afectada, registro_id, accion, detalle)
       VALUES (?, ?, ?, ?, ?)`,
      [
        usuarioId != null ? Number(usuarioId) : null,
        String(tabla).slice(0, 60),
        Number(registroId),
        String(accion).toUpperCase(),
        detalle ? String(detalle).slice(0, 255) : null,
      ],
    );
  } catch (err) {
    console.error("Error al registrar auditoría:", err.message);
  }
}

export const login = async (req, res) => {
  try {
    const { usuario, password } = req.body;

    if (!usuario?.trim() || !password) {
      return res.status(400).json({ error: "Ingresá usuario y contraseña" });
    }

    const [[user]] = await pool.query(
      "SELECT id, nombre, usuario, password_hash, activo FROM usuarios WHERE usuario = ?",
      [usuario.trim()],
    );

    if (!user) {
      return res
        .status(401)
        .json({ error: "Usuario o contraseña incorrectos" });
    }

    if (!user.activo) {
      return res.status(403).json({ error: "El usuario está inactivo" });
    }

    const passwordValida = await bcrypt.compare(password, user.password_hash);
    if (!passwordValida) {
      return res
        .status(401)
        .json({ error: "Usuario o contraseña incorrectos" });
    }

    const payloadToken = {
      id: user.id,
      nombre: user.nombre,
      usuario: user.usuario,
    };

    const token = jwt.sign(payloadToken, JWT_SECRET, { expiresIn: "12h" });

    res.json({
      token,
      usuario: payloadToken,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || "Error al iniciar sesión" });
  }
};

export const me = async (req, res) => {
  res.json({ usuario: req.user });
};

export const listarUsuarios = async (_req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT id, nombre, usuario, activo, created_at FROM usuarios ORDER BY nombre ASC",
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message || "Error al listar usuarios" });
  }
};

export const crearUsuario = async (req, res) => {
  try {
    const { nombre, usuario, password, activo = 1 } = req.body;

    if (!nombre?.trim() || !usuario?.trim() || !password) {
      return res.status(400).json({
        error: "Nombre, usuario y contraseña son obligatorios",
      });
    }

    const usuarioLimpio = usuario.trim();
    const [existente] = await pool.query(
      "SELECT id FROM usuarios WHERE usuario = ?",
      [usuarioLimpio],
    );
    if (existente.length > 0) {
      return res.status(409).json({ error: "Ese nombre de usuario ya existe" });
    }

    const password_hash = await bcrypt.hash(password, 10);
    const valorActivo = activo ? 1 : 0;

    const [result] = await pool.query(
      `INSERT INTO usuarios (nombre, usuario, password_hash, activo)
       VALUES (?, ?, ?, ?)`,
      [nombre.trim(), usuarioLimpio, password_hash, valorActivo],
    );

    await registrarAuditoria(pool, {
      usuarioId: req.user?.id,
      tabla: "usuarios",
      registroId: result.insertId,
      accion: "CREAR",
      detalle: `Crear usuario · ${nombre.trim()}`,
    });

    const [[creado]] = await pool.query(
      "SELECT id, nombre, usuario, activo, created_at FROM usuarios WHERE id = ?",
      [result.insertId],
    );
    res.status(201).json(creado);
  } catch (err) {
    res.status(500).json({ error: err.message || "Error al crear usuario" });
  }
};

export const actualizarUsuario = async (req, res) => {
  try {
    const { id } = req.params;
    const { nombre, usuario, password, activo } = req.body;

    const [[actual]] = await pool.query(
      "SELECT id, nombre, usuario, activo FROM usuarios WHERE id = ?",
      [id],
    );
    if (!actual) {
      return res.status(404).json({ error: "Usuario no encontrado" });
    }

    const nuevoNombre = nombre?.trim() || actual.nombre;
    const nuevoUsuario = usuario?.trim() || actual.usuario;
    const nuevoActivo = activo !== undefined ? (activo ? 1 : 0) : actual.activo;

    const [duplicado] = await pool.query(
      "SELECT id FROM usuarios WHERE usuario = ? AND id <> ?",
      [nuevoUsuario, id],
    );
    if (duplicado.length > 0) {
      return res.status(409).json({ error: "Ese nombre de usuario ya existe" });
    }

    let cambioClave = false;
    if (password && password.trim().length > 0) {
      const password_hash = await bcrypt.hash(password.trim(), 10);
      cambioClave = true;
      await pool.query(
        `UPDATE usuarios
         SET nombre = ?, usuario = ?, password_hash = ?, activo = ?
         WHERE id = ?`,
        [nuevoNombre, nuevoUsuario, password_hash, nuevoActivo, id],
      );
    } else {
      await pool.query(
        `UPDATE usuarios
         SET nombre = ?, usuario = ?, activo = ?
         WHERE id = ?`,
        [nuevoNombre, nuevoUsuario, nuevoActivo, id],
      );
    }

    await registrarAuditoria(pool, {
      usuarioId: req.user?.id,
      tabla: "usuarios",
      registroId: Number(id),
      accion: "EDITAR",
      detalle: `Editar usuario · ${nuevoNombre}${cambioClave ? " · Cambio de contraseña" : ""}`,
    });

    const [[editado]] = await pool.query(
      "SELECT id, nombre, usuario, activo, created_at FROM usuarios WHERE id = ?",
      [id],
    );
    res.json(editado);
  } catch (err) {
    res
      .status(500)
      .json({ error: err.message || "Error al actualizar usuario" });
  }
};

export const eliminarUsuario = async (req, res) => {
  try {
    const { id } = req.params;

    const [[actual]] = await pool.query(
      "SELECT id, nombre, usuario FROM usuarios WHERE id = ?",
      [id],
    );
    if (!actual) {
      return res.status(404).json({ error: "Usuario no encontrado" });
    }

    const [result] = await pool.query("DELETE FROM usuarios WHERE id = ?", [
      id,
    ]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Usuario no encontrado" });
    }

    await registrarAuditoria(pool, {
      usuarioId: req.user?.id,
      tabla: "usuarios",
      registroId: Number(id),
      accion: "ELIMINAR",
      detalle: `Eliminar usuario · ${actual.nombre}`,
    });

    res.json({ ok: true, id: Number(id) });
  } catch (err) {
    res.status(500).json({ error: err.message || "Error al eliminar usuario" });
  }
};

export const listarAuditoria = async (req, res) => {
  try {
    const { usuario_id, modulo, accion, limit = 500 } = req.query;
    const limiteSeguro = Math.min(Math.max(Number(limit) || 500, 1), 1000);

    const condiciones = [];
    const params = [];

    if (usuario_id) {
      condiciones.push("a.usuario_id = ?");
      params.push(Number(usuario_id));
    }
    if (
      accion &&
      ["CREAR", "EDITAR", "ELIMINAR"].includes(String(accion).toUpperCase())
    ) {
      condiciones.push("a.accion = ?");
      params.push(String(accion).toUpperCase());
    }

    const whereSql = condiciones.length
      ? `WHERE ${condiciones.join(" AND ")}`
      : "";

    const usuarioSesionId = req.user?.id ? Number(req.user.id) : null;
    const usuarioSesionNombre = req.user?.nombre || req.user?.usuario || null;
    const usuarioSesionLogin = req.user?.usuario || null;

    const [rows] = await pool.query(
      `SELECT
         a.id,
         COALESCE(a.usuario_id, ?) AS usuario_id,
         COALESCE(u.nombre, u.usuario, ?) AS usuario_nombre,
         COALESCE(u.usuario, ?) AS usuario_login,
         a.tabla_afectada,
         a.registro_id,
         a.accion,
         a.detalle,
         DATE_FORMAT(CONVERT_TZ(a.created_at, '+00:00', '-03:00'), '%Y-%m-%d %H:%i:%s') AS created_at_ar,
         a.created_at
       FROM auditoria_logs a
       LEFT JOIN usuarios u ON u.id = COALESCE(a.usuario_id, ?)
       ${whereSql}
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT ?`,
      [
        usuarioSesionId,
        usuarioSesionNombre,
        usuarioSesionLogin,
        usuarioSesionId,
        ...params,
        limiteSeguro,
      ],
    );

    const enriquecidas = rows.map((r) => {
      const moduloCalc =
        TABLA_A_MODULO[String(r.tabla_afectada || "").toLowerCase()] ||
        "configuracion";
      return {
        ...r,
        modulo: moduloCalc,
      };
    });

    const filtradas = modulo
      ? enriquecidas.filter((r) => r.modulo === String(modulo).toLowerCase())
      : enriquecidas;

    res.json(filtradas);
  } catch (err) {
    res
      .status(500)
      .json({ error: err.message || "Error al consultar auditoría" });
  }
};
