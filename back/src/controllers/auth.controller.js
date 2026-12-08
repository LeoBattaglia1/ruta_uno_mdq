import bcrypt from "bcryptjs";
import pool from "../config/db.js";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "ruta_uno_mdq_secret_2026";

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

// ... acá dejá tu función de login existente si ya la tenés ...

export const listarUsuarios = async (_req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT id, nombre, usuario, activo, created_at FROM usuarios ORDER BY id DESC",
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

    if (password && password.trim().length > 0) {
      const password_hash = await bcrypt.hash(password.trim(), 10);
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
    const [result] = await pool.query("DELETE FROM usuarios WHERE id = ?", [
      id,
    ]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Usuario no encontrado" });
    }
    res.json({ ok: true, id: Number(id) });
  } catch (err) {
    res.status(500).json({ error: err.message || "Error al eliminar usuario" });
  }
};
