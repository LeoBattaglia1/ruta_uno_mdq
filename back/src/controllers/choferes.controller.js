import pool from "../config/db.js";
import { registrarAuditoria } from "./auth.controller.js";

const TIPOS_NOVEDAD_VALIDOS = new Set(["ADELANTO", "VIATICO", "SUELDO"]);

async function obtenerNombreChofer(id) {
  const [[row]] = await pool.query(
    "SELECT TRIM(CONCAT(COALESCE(apellido, ''), ' ', COALESCE(nombre, ''))) AS nombre_completo FROM choferes WHERE id = ?",
    [id],
  );
  return row?.nombre_completo || "Chofer";
}

export const listarChoferes = async (req, res) => {
  try {
    const incluirInactivos = req.query.incluirInactivos === "1";
    const whereClause = incluirInactivos ? "" : "WHERE ch.activo = 1";

    const [rows] = await pool.query(`
      SELECT
        ch.*,
        cm.patente AS camion_habitual_patente,
        cm.marca_modelo AS camion_habitual_modelo
      FROM choferes ch
      LEFT JOIN camiones cm ON cm.id = ch.camion_habitual_id
      ${whereClause}
      ORDER BY ch.apellido, ch.nombre
    `);

    res.json(rows);
  } catch (err) {
    console.error("[listarChoferes]", err);
    res.status(500).json({ error: err.message || "Error al listar choferes" });
  }
};

export const listarNovedadesChofer = async (_req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        cn.*,
        ch.nombre AS chofer_nombre,
        ch.apellido AS chofer_apellido
      FROM chofer_novedades cn
      LEFT JOIN choferes ch ON ch.id = cn.chofer_id
      ORDER BY cn.fecha DESC, cn.id DESC
    `);

    res.json(rows);
  } catch (err) {
    console.error("[listarNovedadesChofer]", err);
    res
      .status(500)
      .json({ error: err.message || "Error al listar novedades de choferes" });
  }
};

export const obtenerChoferDetalle = async (req, res) => {
  try {
    const { id } = req.params;

    const [[chofer]] = await pool.query(
      `
      SELECT
        ch.*,
        cm.patente AS camion_habitual_patente,
        cm.marca_modelo AS camion_habitual_modelo
      FROM choferes ch
      LEFT JOIN camiones cm ON cm.id = ch.camion_habitual_id
      WHERE ch.id = ?
      `,
      [id],
    );

    if (!chofer) {
      return res.status(404).json({ error: "Chofer no encontrado" });
    }

    const [novedades] = await pool.query(
      `
      SELECT *
      FROM chofer_novedades
      WHERE chofer_id = ?
      ORDER BY fecha DESC, id DESC
      `,
      [id],
    );

    const [licencias] = await pool.query(
      `
      SELECT *
      FROM chofer_licencias
      WHERE choferes_id = ?
      ORDER BY fecha_inicio DESC, id DESC
      `,
      [id],
    );

    const [viajes] = await pool.query(
      `
      SELECT
        v.*,
        cl.nombre AS cliente_nombre,
        cm.patente AS camion_patente
      FROM viajes v
      LEFT JOIN clientes cl ON cl.id = v.cliente_id
      LEFT JOIN camiones cm ON cm.id = v.camion_id
      WHERE v.chofer_id = ?
      ORDER BY v.fecha_inicio_viaje DESC, v.id DESC
      `,
      [id],
    );

    res.json({
      ...chofer,
      novedades,
      licencias,
      viajes,
    });
  } catch (err) {
    console.error("[obtenerChoferDetalle]", err);
    res
      .status(500)
      .json({ error: err.message || "Error al obtener detalle del chofer" });
  }
};

export const crearChofer = async (req, res) => {
  try {
    const {
      nombre,
      apellido,
      cuil,
      telefono,
      mail,
      fecha_ingreso,
      vencimiento_licencia,
      banco,
      camion_habitual_id,
      foto_url,
    } = req.body;

    if (!nombre || !String(nombre).trim()) {
      return res.status(400).json({ error: "El nombre es obligatorio" });
    }

    const fotoFinal = req.file
      ? `data:${req.file.mimetype};base64,${req.file.buffer.toString("base64")}`
      : foto_url?.trim() || null;

    const [result] = await pool.query(
      `
      INSERT INTO choferes (
        nombre,
        apellido,
        cuil,
        telefono,
        mail,
        fecha_ingreso,
        vencimiento_licencia,
        banco,
        camion_habitual_id,
        foto_url,
        activo
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `,
      [
        nombre.trim(),
        apellido?.trim() || null,
        cuil?.trim() || null,
        telefono?.trim() || null,
        mail?.trim() || null,
        fecha_ingreso || null,
        vencimiento_licencia || null,
        banco?.trim() || null,
        camion_habitual_id ? Number(camion_habitual_id) : null,
        fotoFinal,
      ],
    );

    const nombreCompleto = [apellido?.trim(), nombre.trim()]
      .filter(Boolean)
      .join(", ");

    await registrarAuditoria(pool, {
      usuarioId: req.user?.id,
      tabla: "choferes",
      registroId: result.insertId,
      accion: "CREAR",
      detalle: ["Crear chofer", nombreCompleto].filter(Boolean).join(" · "),
    });

    const [[creado]] = await pool.query("SELECT * FROM choferes WHERE id = ?", [
      result.insertId,
    ]);
    res.status(201).json(creado);
  } catch (err) {
    console.error("[crearChofer]", err);
    res.status(500).json({ error: err.message || "Error al crear chofer" });
  }
};

export const actualizarChofer = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      nombre,
      apellido,
      cuil,
      telefono,
      mail,
      fecha_ingreso,
      vencimiento_licencia,
      banco,
      camion_habitual_id,
      foto_url,
    } = req.body;

    const [[actual]] = await pool.query(
      "SELECT foto_url FROM choferes WHERE id = ?",
      [id],
    );

    if (!actual) {
      return res.status(404).json({ error: "Chofer no encontrado" });
    }

    const fotoFinal = req.file
      ? `data:${req.file.mimetype};base64,${req.file.buffer.toString("base64")}`
      : foto_url !== undefined
        ? foto_url?.trim() || null
        : actual.foto_url;

    const [result] = await pool.query(
      `
      UPDATE choferes
      SET
        nombre = ?,
        apellido = ?,
        cuil = ?,
        telefono = ?,
        mail = ?,
        fecha_ingreso = ?,
        vencimiento_licencia = ?,
        banco = ?,
        camion_habitual_id = ?,
        foto_url = ?
      WHERE id = ?
      `,
      [
        nombre?.trim(),
        apellido?.trim() || null,
        cuil?.trim() || null,
        telefono?.trim() || null,
        mail?.trim() || null,
        fecha_ingreso || null,
        vencimiento_licencia || null,
        banco?.trim() || null,
        camion_habitual_id ? Number(camion_habitual_id) : null,
        fotoFinal,
        id,
      ],
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Chofer no encontrado" });
    }

    const nombreCompleto =
      [apellido?.trim(), nombre?.trim()].filter(Boolean).join(", ") ||
      (await obtenerNombreChofer(id));

    await registrarAuditoria(pool, {
      usuarioId: req.user?.id,
      tabla: "choferes",
      registroId: Number(id),
      accion: "EDITAR",
      detalle: ["Editar chofer", nombreCompleto].filter(Boolean).join(" · "),
    });

    const [[actualizado]] = await pool.query(
      "SELECT * FROM choferes WHERE id = ?",
      [id],
    );
    res.json(actualizado);
  } catch (err) {
    console.error("[actualizarChofer]", err);
    res
      .status(500)
      .json({ error: err.message || "Error al actualizar chofer" });
  }
};

export const cambiarEstadoChofer = async (req, res) => {
  try {
    const { id } = req.params;
    const valorActivo = req.body.activo ? 1 : 0;

    const nombreCompleto = await obtenerNombreChofer(id);

    const [result] = await pool.query(
      "UPDATE choferes SET activo = ? WHERE id = ?",
      [valorActivo, id],
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Chofer no encontrado" });
    }

    await registrarAuditoria(pool, {
      usuarioId: req.user?.id,
      tabla: "choferes",
      registroId: Number(id),
      accion: "EDITAR",
      detalle: [
        "Estado chofer",
        nombreCompleto,
        valorActivo ? "Activo" : "Inactivo",
      ]
        .filter(Boolean)
        .join(" · "),
    });

    res.json({ id: Number(id), activo: valorActivo });
  } catch (err) {
    console.error("[cambiarEstadoChofer]", err);
    res
      .status(500)
      .json({ error: err.message || "Error al cambiar estado del chofer" });
  }
};

export const crearNovedadChofer = async (req, res) => {
  try {
    const { id } = req.params;
    const { fecha, tipo, monto, dias, observaciones } = req.body;

    const tipoNormalizado = String(tipo || "")
      .trim()
      .toUpperCase();

    if (!fecha || !TIPOS_NOVEDAD_VALIDOS.has(tipoNormalizado)) {
      return res.status(400).json({
        error: "Tipo inválido. Usá ADELANTO, VIATICO o SUELDO",
      });
    }

    const nombreCompleto = await obtenerNombreChofer(id);
    const [[chofer]] = await pool.query(
      "SELECT id FROM choferes WHERE id = ?",
      [id],
    );

    if (!chofer) {
      return res.status(404).json({ error: "Chofer no encontrado" });
    }

    const montoNum = monto !== "" && monto != null ? Number(monto) : null;
    if (montoNum == null || Number.isNaN(montoNum) || montoNum <= 0) {
      return res.status(400).json({ error: "Ingresá un monto válido" });
    }

    const [result] = await pool.query(
      `
      INSERT INTO chofer_novedades (
        chofer_id,
        fecha,
        tipo,
        monto,
        dias,
        observaciones
      ) VALUES (?, ?, ?, ?, ?, ?)
      `,
      [
        Number(id),
        fecha,
        tipoNormalizado,
        montoNum,
        dias !== "" && dias != null ? Number(dias) : null,
        observaciones?.trim() || null,
      ],
    );

    await registrarAuditoria(pool, {
      usuarioId: req.user?.id,
      tabla: "chofer_novedades",
      registroId: result.insertId,
      accion: "CREAR",
      detalle: [
        "Novedad chofer",
        nombreCompleto,
        tipoNormalizado,
        `$${montoNum}`,
      ]
        .filter(Boolean)
        .join(" · "),
    });

    const [[nueva]] = await pool.query(
      "SELECT * FROM chofer_novedades WHERE id = ?",
      [result.insertId],
    );
    res.status(201).json(nueva);
  } catch (err) {
    console.error("[crearNovedadChofer]", err);
    res
      .status(500)
      .json({ error: err.message || "Error al registrar novedad" });
  }
};

export const crearLicenciaChofer = async (req, res) => {
  try {
    const { id } = req.params;
    const { fecha_inicio, fecha_fin, diagnostico } = req.body;

    if (!fecha_inicio || !String(diagnostico || "").trim()) {
      return res
        .status(400)
        .json({ error: "Completá la fecha de inicio y el diagnóstico" });
    }

    const nombreCompleto = await obtenerNombreChofer(id);
    const [[chofer]] = await pool.query(
      "SELECT id FROM choferes WHERE id = ?",
      [id],
    );

    if (!chofer) {
      return res.status(404).json({ error: "Chofer no encontrado" });
    }

    const [result] = await pool.query(
      `
      INSERT INTO chofer_licencias (
        choferes_id,
        fecha_inicio,
        fecha_fin,
        diagnostico
      ) VALUES (?, ?, ?, ?)
      `,
      [Number(id), fecha_inicio, fecha_fin || null, String(diagnostico).trim()],
    );

    await registrarAuditoria(pool, {
      usuarioId: req.user?.id,
      tabla: "chofer_licencias",
      registroId: result.insertId,
      accion: "CREAR",
      detalle: ["Licencia chofer", nombreCompleto, String(diagnostico).trim()]
        .filter(Boolean)
        .join(" · "),
    });

    const [[creada]] = await pool.query(
      "SELECT * FROM chofer_licencias WHERE id = ?",
      [result.insertId],
    );

    res.status(201).json(creada);
  } catch (err) {
    console.error("[crearLicenciaChofer]", err);
    res
      .status(500)
      .json({ error: err.message || "Error al registrar la licencia" });
  }
};
