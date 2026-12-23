import pool from "../config/db.js";
import { registrarAuditoria } from "./auth.controller.js";

const TIPOS_COBRO_VALIDOS = new Set(["KILOMETRO", "LITRO", "METRO_CUBICO"]);
const RUBROS_PROVEEDOR_VALIDOS = new Set([
  "TALLER",
  "REPUESTOS",
  "GOMERIA",
  "ESTACION_SERVICIO",
  "SEGUROS",
  "OTRO",
]);

export const listarUbicaciones = async (_req, res) => {
  const [rows] = await pool.query(
    "SELECT * FROM ubicaciones WHERE activo = 1 ORDER BY nombre",
  );
  res.json(rows);
};

export const crearUbicacion = async (req, res) => {
  const { nombre, direccion, localidad, latitud, longitud, es_eventual } =
    req.body;
  const eventualFlag = es_eventual ? 1 : 0;

  const [result] = await pool.query(
    "INSERT INTO ubicaciones (nombre, direccion, localidad, latitud, longitud, es_eventual) VALUES (?, ?, ?, ?, ?, ?)",
    [
      nombre,
      direccion || null,
      localidad || null,
      latitud || null,
      longitud || null,
      eventualFlag,
    ],
  );

  await registrarAuditoria(pool, {
    usuarioId: req.user?.id,
    tabla: "ubicaciones",
    registroId: result.insertId,
    accion: "CREAR",
    detalle: ["Crear ubicación", nombre, localidad].filter(Boolean).join(" · "),
  });

  const [[creada]] = await pool.query(
    "SELECT * FROM ubicaciones WHERE id = ?",
    [result.insertId],
  );

  res.status(201).json(creada);
};

export const listarClientes = async (_req, res) => {
  const [rows] = await pool.query("SELECT * FROM clientes ORDER BY nombre");
  res.json(rows);
};

export const listarEstacionesCliente = async (_req, res) => {
  const [rows] = await pool.query(`
    SELECT
      ec.id,
      ec.cliente_id,
      ec.ubicacion_id,
      ec.nombre_estacion,
      ec.cuit_estacion,
      ec.activo,
      u.nombre AS ubicacion_nombre,
      u.direccion,
      u.localidad,
      u.latitud,
      u.longitud
    FROM estaciones_cliente ec
    LEFT JOIN ubicaciones u ON u.id = ec.ubicacion_id
    WHERE ec.activo = 1
  `);
  res.json(rows);
};

export const crearEstacionCliente = async (req, res) => {
  const { cliente_id, ubicacion_id, nombre_estacion, cuit_estacion } = req.body;
  const [result] = await pool.query(
    "INSERT INTO estaciones_cliente (cliente_id, ubicacion_id, nombre_estacion, cuit_estacion) VALUES (?, ?, ?, ?)",
    [cliente_id, ubicacion_id, nombre_estacion || null, cuit_estacion || null],
  );

  const [[cli]] = await pool.query("SELECT nombre FROM clientes WHERE id = ?", [
    cliente_id,
  ]);

  await registrarAuditoria(pool, {
    usuarioId: req.user?.id,
    tabla: "estaciones_cliente",
    registroId: result.insertId,
    accion: "CREAR",
    detalle: [
      "Crear estación",
      nombre_estacion?.trim() || "Sin nombre",
      cli?.nombre || null,
    ]
      .filter(Boolean)
      .join(" · "),
  });

  res.status(201).json({ id: result.insertId });
};

export const listarProveedores = async (_req, res) => {
  const [rows] = await pool.query(`
    SELECT
      p.id,
      p.cliente_id,
      COALESCE(c.nombre, p.nombre) AS nombre,
      COALESCE(c.razon_social, p.razon_social) AS razon_social,
      COALESCE(c.cuit, p.cuit) AS cuit,
      p.rubro,
      COALESCE(c.telefono, p.telefono) AS telefono,
      COALESCE(c.mail, p.mail) AS mail,
      p.direccion,
      p.activo,
      p.created_at
    FROM proveedores p
    LEFT JOIN clientes c ON c.id = p.cliente_id
    ORDER BY p.rubro, nombre
  `);
  res.json(rows);
};

export const crearProveedor = async (req, res) => {
  const {
    nombre,
    razon_social,
    cuit,
    rubro,
    telefono,
    mail,
    direccion,
    cliente_id,
  } = req.body;
  const rubroFinal = RUBROS_PROVEEDOR_VALIDOS.has(
    String(rubro || "").toUpperCase(),
  )
    ? String(rubro).toUpperCase()
    : "OTRO";

  const [result] = await pool.query(
    "INSERT INTO proveedores (nombre, razon_social, cuit, rubro, telefono, mail, direccion, cliente_id, activo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)",
    [
      nombre?.trim(),
      razon_social?.trim() || null,
      cuit?.trim() || null,
      rubroFinal,
      telefono?.trim() || null,
      mail?.trim() || null,
      direccion?.trim() || null,
      cliente_id ? Number(cliente_id) : null,
    ],
  );

  await registrarAuditoria(pool, {
    usuarioId: req.user?.id,
    tabla: "proveedores",
    registroId: result.insertId,
    accion: "CREAR",
    detalle: ["Crear proveedor", nombre?.trim(), rubroFinal]
      .filter(Boolean)
      .join(" · "),
  });

  const [[creado]] = await pool.query(
    "SELECT * FROM proveedores WHERE id = ?",
    [result.insertId],
  );
  res.status(201).json(creado);
};

export const actualizarProveedor = async (req, res) => {
  const { id } = req.params;
  const { nombre, razon_social, cuit, rubro, telefono, mail, direccion } =
    req.body;

  const [[existente]] = await pool.query(
    "SELECT * FROM proveedores WHERE id = ?",
    [id],
  );
  if (!existente) {
    return res.status(404).json({ error: "Proveedor no encontrado" });
  }

  const rubroFinal = RUBROS_PROVEEDOR_VALIDOS.has(
    String(rubro || "").toUpperCase(),
  )
    ? String(rubro).toUpperCase()
    : existente.rubro;

  const nombreFinal = nombre?.trim() || existente.nombre;

  await pool.query(
    `UPDATE proveedores
     SET nombre = ?, razon_social = ?, cuit = ?, rubro = ?, telefono = ?, mail = ?, direccion = ?
     WHERE id = ?`,
    [
      nombreFinal,
      razon_social !== undefined
        ? razon_social?.trim() || null
        : existente.razon_social,
      cuit !== undefined ? cuit?.trim() || null : existente.cuit,
      rubroFinal,
      telefono !== undefined ? telefono?.trim() || null : existente.telefono,
      mail !== undefined ? mail?.trim() || null : existente.mail,
      direccion !== undefined ? direccion?.trim() || null : existente.direccion,
      id,
    ],
  );

  await registrarAuditoria(pool, {
    usuarioId: req.user?.id,
    tabla: "proveedores",
    registroId: Number(id),
    accion: "EDITAR",
    detalle: ["Editar proveedor", nombreFinal, rubroFinal]
      .filter(Boolean)
      .join(" · "),
  });

  const [[actualizado]] = await pool.query(
    "SELECT * FROM proveedores WHERE id = ?",
    [id],
  );
  res.json(actualizado);
};

export const cambiarEstadoProveedor = async (req, res) => {
  const { id } = req.params;
  const valorActivo = req.body?.activo ? 1 : 0;

  const [[prov]] = await pool.query(
    "SELECT nombre FROM proveedores WHERE id = ?",
    [id],
  );

  const [result] = await pool.query(
    "UPDATE proveedores SET activo = ? WHERE id = ?",
    [valorActivo, id],
  );
  if (result.affectedRows === 0) {
    return res.status(404).json({ error: "Proveedor no encontrado" });
  }

  await registrarAuditoria(pool, {
    usuarioId: req.user?.id,
    tabla: "proveedores",
    registroId: Number(id),
    accion: "EDITAR",
    detalle: [
      "Estado proveedor",
      prov?.nombre || "Proveedor",
      valorActivo ? "Activo" : "Inactivo",
    ]
      .filter(Boolean)
      .join(" · "),
  });

  res.json({ id: Number(id), activo: valorActivo });
};

export const actualizarUbicacion = async (req, res) => {
  const { id } = req.params;
  const { nombre, direccion, localidad, latitud, longitud } = req.body;

  const [result] = await pool.query(
    `UPDATE ubicaciones
     SET nombre = ?, direccion = ?, localidad = ?, latitud = ?, longitud = ?
     WHERE id = ?`,
    [
      nombre,
      direccion || null,
      localidad || null,
      latitud !== "" && latitud != null ? latitud : null,
      longitud !== "" && longitud != null ? longitud : null,
      id,
    ],
  );

  if (result.affectedRows === 0) {
    return res.status(404).json({ error: "Ubicación no encontrada" });
  }

  await registrarAuditoria(pool, {
    usuarioId: req.user?.id,
    tabla: "ubicaciones",
    registroId: Number(id),
    accion: "EDITAR",
    detalle: ["Editar ubicación", nombre, localidad]
      .filter(Boolean)
      .join(" · "),
  });

  const [[actualizada]] = await pool.query(
    "SELECT * FROM ubicaciones WHERE id = ?",
    [id],
  );
  res.json(actualizada);
};

export const cambiarEstadoUbicacion = async (req, res) => {
  const { id } = req.params;
  const { activo } = req.body;
  const valorActivo = activo ? 1 : 0;

  const [[ub]] = await pool.query(
    "SELECT nombre FROM ubicaciones WHERE id = ?",
    [id],
  );

  const [result] = await pool.query(
    "UPDATE ubicaciones SET activo = ? WHERE id = ?",
    [valorActivo, id],
  );

  if (result.affectedRows === 0) {
    return res.status(404).json({ error: "Ubicación no encontrada" });
  }

  await registrarAuditoria(pool, {
    usuarioId: req.user?.id,
    tabla: "ubicaciones",
    registroId: Number(id),
    accion: "EDITAR",
    detalle: [
      "Estado ubicación",
      ub?.nombre || "Ubicación",
      valorActivo ? "Activa" : "Inactiva",
    ]
      .filter(Boolean)
      .join(" · "),
  });

  res.json({ id: Number(id), activo: valorActivo });
};

export const eliminarUbicacion = async (req, res) => {
  const { id } = req.params;
  const [[ub]] = await pool.query(
    "SELECT id, nombre, localidad FROM ubicaciones WHERE id = ?",
    [id],
  );

  await pool.query(
    "UPDATE estaciones_cliente SET ubicacion_id = NULL WHERE ubicacion_id = ?",
    [id],
  );

  const [result] = await pool.query("DELETE FROM ubicaciones WHERE id = ?", [
    id,
  ]);
  if (result.affectedRows === 0) {
    return res.status(404).json({ error: "Ubicación no encontrada" });
  }

  await registrarAuditoria(pool, {
    usuarioId: req.user?.id,
    tabla: "ubicaciones",
    registroId: Number(id),
    accion: "ELIMINAR",
    detalle: ["Eliminar ubicación", ub?.nombre || "Ubicación", ub?.localidad]
      .filter(Boolean)
      .join(" · "),
  });

  res.json({ ok: true, id: Number(id) });
};

export const cambiarEstadoCliente = async (req, res) => {
  const { id } = req.params;
  const { activo } = req.body;
  const valorActivo = activo ? 1 : 0;

  const [[cli]] = await pool.query("SELECT nombre FROM clientes WHERE id = ?", [
    id,
  ]);

  const [result] = await pool.query(
    "UPDATE clientes SET activo = ? WHERE id = ?",
    [valorActivo, id],
  );

  if (result.affectedRows === 0) {
    return res.status(404).json({ error: "Cliente no encontrado" });
  }

  await pool.query("UPDATE proveedores SET activo = ? WHERE cliente_id = ?", [
    valorActivo,
    id,
  ]);

  await registrarAuditoria(pool, {
    usuarioId: req.user?.id,
    tabla: "clientes",
    registroId: Number(id),
    accion: "EDITAR",
    detalle: [
      "Estado cliente",
      cli?.nombre || "Cliente",
      valorActivo ? "Activo" : "Inactivo",
    ]
      .filter(Boolean)
      .join(" · "),
  });

  res.json({ id: Number(id), activo: valorActivo });
};

export const crearCliente = async (req, res) => {
  const { nombre, razon_social, cuit, telefono, mail, tipo_cobro } = req.body;

  const nombreFinal = nombre?.trim() || razon_social?.trim();
  const razonFinal = razon_social?.trim() || nombre?.trim();
  const tipoCobroFinal = TIPOS_COBRO_VALIDOS.has(
    String(tipo_cobro || "").toUpperCase(),
  )
    ? String(tipo_cobro).toUpperCase()
    : "KILOMETRO";

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [result] = await conn.query(
      `INSERT INTO clientes
        (nombre, razon_social, cuit, telefono, mail, tipo_cobro)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        nombreFinal,
        razonFinal,
        cuit || null,
        telefono || null,
        mail || null,
        tipoCobroFinal,
      ],
    );

    const clienteId = result.insertId;

    await conn.query(
      `INSERT INTO proveedores (nombre, rubro, cliente_id, activo)
       VALUES (?, 'ESTACION_SERVICIO', ?, 1)`,
      [nombreFinal, clienteId],
    );

    await registrarAuditoria(conn, {
      usuarioId: req.user?.id,
      tabla: "clientes",
      registroId: clienteId,
      accion: "CREAR",
      detalle: ["Crear cliente", nombreFinal, cuit ? `CUIT ${cuit}` : null]
        .filter(Boolean)
        .join(" · "),
    });

    await conn.commit();

    const [[creado]] = await pool.query("SELECT * FROM clientes WHERE id = ?", [
      clienteId,
    ]);

    res.status(201).json(creado);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

export const actualizarCliente = async (req, res) => {
  const { id } = req.params;
  const { nombre, razon_social, cuit, telefono, mail, tipo_cobro } = req.body;

  const nombreFinal = nombre?.trim() || razon_social?.trim();
  const razonFinal = razon_social?.trim() || nombre?.trim();
  const tipoCobroFinal = TIPOS_COBRO_VALIDOS.has(
    String(tipo_cobro || "").toUpperCase(),
  )
    ? String(tipo_cobro).toUpperCase()
    : "KILOMETRO";

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [result] = await conn.query(
      `UPDATE clientes
       SET nombre = ?, razon_social = ?, cuit = ?, telefono = ?, mail = ?, tipo_cobro = ?
       WHERE id = ?`,
      [
        nombreFinal,
        razonFinal,
        cuit || null,
        telefono || null,
        mail || null,
        tipoCobroFinal,
        id,
      ],
    );

    if (result.affectedRows === 0) {
      await conn.rollback();
      return res.status(404).json({ error: "Cliente no encontrado" });
    }

    const [provActualizado] = await conn.query(
      "UPDATE proveedores SET nombre = ? WHERE cliente_id = ?",
      [nombreFinal, id],
    );

    if (provActualizado.affectedRows === 0) {
      await conn.query(
        `INSERT INTO proveedores (nombre, rubro, cliente_id, activo)
         VALUES (?, 'ESTACION_SERVICIO', ?, 1)`,
        [nombreFinal, id],
      );
    }

    await registrarAuditoria(conn, {
      usuarioId: req.user?.id,
      tabla: "clientes",
      registroId: Number(id),
      accion: "EDITAR",
      detalle: ["Editar cliente", nombreFinal, cuit ? `CUIT ${cuit}` : null]
        .filter(Boolean)
        .join(" · "),
    });

    await conn.commit();

    const [[actualizado]] = await pool.query(
      "SELECT * FROM clientes WHERE id = ?",
      [id],
    );

    res.json(actualizado);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};
