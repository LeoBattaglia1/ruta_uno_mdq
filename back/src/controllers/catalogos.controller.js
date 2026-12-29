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

function calcularFechaMasMeses(fechaIso, meses) {
  const base = new Date(`${fechaIso}T12:00:00`);
  if (Number.isNaN(base.getTime())) return fechaIso;
  base.setMonth(base.getMonth() + meses);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, "0");
  const d = String(base.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export const listarUbicaciones = async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT *
     FROM ubicaciones
     WHERE activo = 1
       AND COALESCE(es_eventual, 0) = 0
     ORDER BY nombre`,
  );
  res.json(rows);
};

export const crearUbicacion = async (req, res) => {
  const { nombre, direccion, localidad, latitud, longitud, es_eventual } =
    req.body;
  const nombreLimpio = String(nombre || "").trim();
  if (!nombreLimpio) {
    return res
      .status(400)
      .json({ error: "El nombre de la ubicación es obligatorio" });
  }
  const eventualFlag = es_eventual ? 1 : 0;

  const [result] = await pool.query(
    `INSERT INTO ubicaciones
      (nombre, direccion, localidad, latitud, longitud, es_eventual)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      nombreLimpio,
      direccion?.trim() || null,
      localidad?.trim() || null,
      latitud !== "" && latitud != null ? latitud : null,
      longitud !== "" && longitud != null ? longitud : null,
      eventualFlag,
    ],
  );

  await registrarAuditoria(pool, {
    usuarioId: req.user?.id,
    tabla: "ubicaciones",
    registroId: result.insertId,
    accion: "CREAR",
    detalle: ["Crear ubicación", nombreLimpio, localidad?.trim()]
      .filter(Boolean)
      .join(" · "),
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
      COALESCE(c.razon_social, c.nombre) AS cliente_nombre,
      u.nombre AS ubicacion_nombre,
      u.direccion,
      u.localidad,
      u.latitud,
      u.longitud,
      u.es_eventual
    FROM estaciones_cliente ec
    LEFT JOIN clientes c ON c.id = ec.cliente_id
    LEFT JOIN ubicaciones u ON u.id = ec.ubicacion_id
    WHERE ec.activo = 1
      AND COALESCE(u.es_eventual, 0) = 0
    ORDER BY COALESCE(ec.nombre_estacion, u.nombre), cliente_nombre
  `);
  res.json(rows);
};

export const crearEstacionCliente = async (req, res) => {
  const {
    cliente_id,
    ubicacion_id,
    nombre_estacion,
    cuit_estacion,
    direccion,
    localidad,
    latitud,
    longitud,
  } = req.body;

  const nombreLimpio = String(nombre_estacion || "").trim();
  if (!cliente_id || !nombreLimpio) {
    return res
      .status(400)
      .json({ error: "cliente_id y nombre_estacion son obligatorios" });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    let ubId = ubicacion_id ? Number(ubicacion_id) : null;

    if (ubId) {
      await conn.query(
        `UPDATE ubicaciones
         SET nombre = ?,
             direccion = COALESCE(?, direccion),
             localidad = COALESCE(?, localidad),
             latitud = COALESCE(?, latitud),
             longitud = COALESCE(?, longitud)
         WHERE id = ?`,
        [
          nombreLimpio,
          direccion?.trim() || null,
          localidad?.trim() || null,
          latitud !== "" && latitud != null ? latitud : null,
          longitud !== "" && longitud != null ? longitud : null,
          ubId,
        ],
      );
    } else {
      const [ubIns] = await conn.query(
        `INSERT INTO ubicaciones
          (nombre, direccion, localidad, latitud, longitud, es_eventual, activo)
         VALUES (?, ?, ?, ?, ?, 0, 1)`,
        [
          nombreLimpio,
          direccion?.trim() || null,
          localidad?.trim() || null,
          latitud !== "" && latitud != null ? latitud : null,
          longitud !== "" && longitud != null ? longitud : null,
        ],
      );
      ubId = ubIns.insertId;
    }

    const [result] = await conn.query(
      `INSERT INTO estaciones_cliente
        (cliente_id, ubicacion_id, nombre_estacion, cuit_estacion, activo)
       VALUES (?, ?, ?, ?, 1)`,
      [Number(cliente_id), ubId, nombreLimpio, cuit_estacion?.trim() || null],
    );

    const [[cli]] = await conn.query(
      "SELECT nombre FROM clientes WHERE id = ?",
      [cliente_id],
    );

    await registrarAuditoria(conn, {
      usuarioId: req.user?.id,
      tabla: "estaciones_cliente",
      registroId: result.insertId,
      accion: "CREAR",
      detalle: ["Crear estación", nombreLimpio, cli?.nombre || null]
        .filter(Boolean)
        .join(" · "),
    });

    await conn.commit();
    res.status(201).json({
      id: result.insertId,
      ubicacion_id: ubId,
      nombre_estacion: nombreLimpio,
    });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
};

export const actualizarEstacionCliente = async (req, res) => {
  const { id } = req.params;
  const {
    cliente_id,
    ubicacion_id,
    nombre_estacion,
    cuit_estacion,
    direccion,
    localidad,
    latitud,
    longitud,
  } = req.body;

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [[actual]] = await conn.query(
      "SELECT * FROM estaciones_cliente WHERE id = ?",
      [id],
    );
    if (!actual) {
      await conn.rollback();
      return res.status(404).json({ error: "Estación no encontrada" });
    }

    const nombreFinal = String(
      nombre_estacion ?? actual.nombre_estacion ?? "",
    ).trim();
    const ubId =
      ubicacion_id !== undefined
        ? ubicacion_id
          ? Number(ubicacion_id)
          : null
        : actual.ubicacion_id;
    const clienteFinal = cliente_id ? Number(cliente_id) : actual.cliente_id;
    const cuitFinal =
      cuit_estacion !== undefined
        ? cuit_estacion?.trim() || null
        : actual.cuit_estacion;

    await conn.query(
      `UPDATE estaciones_cliente
       SET cliente_id = ?, ubicacion_id = ?, nombre_estacion = ?, cuit_estacion = ?
       WHERE id = ?`,
      [clienteFinal, ubId, nombreFinal || null, cuitFinal, id],
    );

    if (ubId && nombreFinal) {
      await conn.query(
        `UPDATE ubicaciones
         SET nombre = ?,
             direccion = COALESCE(?, direccion),
             localidad = COALESCE(?, localidad),
             latitud = COALESCE(?, latitud),
             longitud = COALESCE(?, longitud)
         WHERE id = ?`,
        [
          nombreFinal,
          direccion !== undefined ? direccion?.trim() || null : null,
          localidad !== undefined ? localidad?.trim() || null : null,
          latitud !== undefined && latitud !== "" ? latitud : null,
          longitud !== undefined && longitud !== "" ? longitud : null,
          ubId,
        ],
      );
    }

    await registrarAuditoria(conn, {
      usuarioId: req.user?.id,
      tabla: "estaciones_cliente",
      registroId: Number(id),
      accion: "EDITAR",
      detalle: ["Editar estación", nombreFinal || "Sin nombre"].join(" · "),
    });

    await conn.commit();
    res.json({
      id: Number(id),
      cliente_id: clienteFinal,
      ubicacion_id: ubId,
      nombre_estacion: nombreFinal,
      cuit_estacion: cuitFinal,
    });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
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
    `INSERT INTO proveedores
      (nombre, razon_social, cuit, rubro, telefono, mail, direccion, cliente_id, activo)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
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
  const { nombre, direccion, localidad, latitud, longitud, es_eventual } =
    req.body;

  const [[existente]] = await pool.query(
    "SELECT * FROM ubicaciones WHERE id = ?",
    [id],
  );
  if (!existente) {
    return res.status(404).json({ error: "Ubicación no encontrada" });
  }

  const nombreFinal = String(nombre || "").trim() || existente.nombre;
  const eventualFinal =
    es_eventual !== undefined ? (es_eventual ? 1 : 0) : existente.es_eventual;

  await pool.query(
    `UPDATE ubicaciones
     SET nombre = ?, direccion = ?, localidad = ?, latitud = ?, longitud = ?, es_eventual = ?
     WHERE id = ?`,
    [
      nombreFinal,
      direccion !== undefined ? direccion?.trim() || null : existente.direccion,
      localidad !== undefined ? localidad?.trim() || null : existente.localidad,
      latitud !== undefined
        ? latitud !== "" && latitud != null
          ? latitud
          : null
        : existente.latitud,
      longitud !== undefined
        ? longitud !== "" && longitud != null
          ? longitud
          : null
        : existente.longitud,
      eventualFinal,
      id,
    ],
  );

  await registrarAuditoria(pool, {
    usuarioId: req.user?.id,
    tabla: "ubicaciones",
    registroId: Number(id),
    accion: "EDITAR",
    detalle: [
      "Editar ubicación",
      nombreFinal,
      localidad?.trim() || existente.localidad,
    ]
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
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [[ub]] = await conn.query(
      "SELECT id, nombre, localidad FROM ubicaciones WHERE id = ?",
      [id],
    );
    if (!ub) {
      await conn.rollback();
      return res.status(404).json({ error: "Ubicación no encontrada" });
    }

    const [resDist] = await conn.query(
      `DELETE FROM distancias
       WHERE ubicacion_origen_id = ? OR ubicacion_destino_id = ?`,
      [id, id],
    );

    await conn.query(
      "UPDATE estaciones_cliente SET ubicacion_id = NULL WHERE ubicacion_id = ?",
      [id],
    );

    try {
      const [result] = await conn.query(
        "DELETE FROM ubicaciones WHERE id = ?",
        [id],
      );
      if (result.affectedRows === 0) {
        await conn.rollback();
        return res.status(404).json({ error: "Ubicación no encontrada" });
      }

      await registrarAuditoria(conn, {
        usuarioId: req.user?.id,
        tabla: "ubicaciones",
        registroId: Number(id),
        accion: "ELIMINAR",
        detalle: [
          "Eliminar ubicación",
          ub.nombre || "Ubicación",
          ub.localidad,
          resDist.affectedRows > 0
            ? `${resDist.affectedRows} distancia(s) eliminada(s)`
            : null,
        ]
          .filter(Boolean)
          .join(" · "),
      });

      await conn.commit();
      return res.json({
        ok: true,
        id: Number(id),
        archivada: false,
        distanciasEliminadas: resDist.affectedRows,
      });
    } catch (err) {
      if (err?.code === "ER_ROW_IS_REFERENCED_2" || err?.errno === 1451) {
        await conn.query("UPDATE ubicaciones SET activo = 0 WHERE id = ?", [
          id,
        ]);

        await registrarAuditoria(conn, {
          usuarioId: req.user?.id,
          tabla: "ubicaciones",
          registroId: Number(id),
          accion: "EDITAR",
          detalle: [
            "Desactivar ubicación (usada en viajes)",
            ub.nombre || "Ubicación",
            resDist.affectedRows > 0
              ? `${resDist.affectedRows} distancia(s) eliminada(s)`
              : null,
          ]
            .filter(Boolean)
            .join(" · "),
        });

        await conn.commit();
        return res.json({
          ok: true,
          id: Number(id),
          archivada: true,
          motivo: "en_uso_en_viajes",
          distanciasEliminadas: resDist.affectedRows,
        });
      }
      throw err;
    }
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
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

export const obtenerPreciosViaje = async (_req, res) => {
  try {
    const [[row]] = await pool.query(
      "SELECT * FROM precios_viaje ORDER BY id DESC LIMIT 1",
    );
    res.json(
      row || {
        id: null,
        precio_km_ruta: 0,
        precio_km_zona_fria: 0,
        precio_metro_cubico: 0,
        precio_litro: 0,
        observaciones: null,
      },
    );
  } catch (err) {
    res
      .status(500)
      .json({ error: err.message || "Error al obtener precios de viaje" });
  }
};

export const guardarPreciosViaje = async (req, res) => {
  try {
    const kmRuta = Number(req.body?.precio_km_ruta ?? 0);
    const kmFria = Number(req.body?.precio_km_zona_fria ?? 0);
    const m3 = Number(req.body?.precio_metro_cubico ?? 0);
    const litro = Number(req.body?.precio_litro ?? 0);
    const obs = req.body?.observaciones?.trim() || null;

    if ([kmRuta, kmFria, m3, litro].some((n) => Number.isNaN(n) || n < 0)) {
      return res
        .status(400)
        .json({ error: "Los precios deben ser números mayores o iguales a 0" });
    }

    const [[existente]] = await pool.query(
      "SELECT id FROM precios_viaje ORDER BY id DESC LIMIT 1",
    );

    let registroId;
    if (existente?.id) {
      registroId = existente.id;
      await pool.query(
        `UPDATE precios_viaje
         SET precio_km_ruta = ?, precio_km_zona_fria = ?, precio_metro_cubico = ?, precio_litro = ?, observaciones = ?
         WHERE id = ?`,
        [kmRuta, kmFria, m3, litro, obs, registroId],
      );
    } else {
      const [ins] = await pool.query(
        `INSERT INTO precios_viaje
          (precio_km_ruta, precio_km_zona_fria, precio_metro_cubico, precio_litro, observaciones)
         VALUES (?, ?, ?, ?, ?)`,
        [kmRuta, kmFria, m3, litro, obs],
      );
      registroId = ins.insertId;
    }

    await registrarAuditoria(pool, {
      usuarioId: req.user?.id,
      tabla: "precios_viaje",
      registroId,
      accion: existente?.id ? "EDITAR" : "CREAR",
      detalle: `Precios viaje · KM $${kmRuta} · Fría $${kmFria} · m³ $${m3} · Litro $${litro}`,
    });

    const [[actualizado]] = await pool.query(
      "SELECT * FROM precios_viaje WHERE id = ?",
      [registroId],
    );
    res.json(actualizado);
  } catch (err) {
    res
      .status(500)
      .json({ error: err.message || "Error al guardar precios de viaje" });
  }
};

export const obtenerSeguroFlota = async (_req, res) => {
  try {
    const [[row]] = await pool.query(
      "SELECT * FROM seguros_flota WHERE activo = 1 ORDER BY id DESC LIMIT 1",
    );
    res.json(row || null);
  } catch (err) {
    res
      .status(500)
      .json({ error: err.message || "Error al obtener seguro de la flota" });
  }
};

export const guardarSeguroFlota = async (req, res) => {
  try {
    const montoSemestral = Number(req.body?.monto_semestral);
    const ivaPct = Number(req.body?.iva_porcentaje ?? 21);
    const fechaInicio = String(req.body?.fecha_inicio || "").slice(0, 10);
    const obs = req.body?.observaciones?.trim() || null;

    if (Number.isNaN(montoSemestral) || montoSemestral <= 0) {
      return res
        .status(400)
        .json({ error: "Ingresá un monto semestral válido mayor a 0" });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaInicio)) {
      return res
        .status(400)
        .json({ error: "Ingresá una fecha de inicio válida" });
    }

    const ivaTotal = Number(((montoSemestral * ivaPct) / 100).toFixed(2));
    const cuotaMensual = Number((montoSemestral / 6).toFixed(2));
    const montoPrimerMes = Number((cuotaMensual + ivaTotal).toFixed(2));
    const fechaVencimiento = calcularFechaMasMeses(fechaInicio, 6);

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.query("UPDATE seguros_flota SET activo = 0 WHERE activo = 1");

      const [ins] = await conn.query(
        `INSERT INTO seguros_flota
          (monto_semestral, iva_porcentaje, iva_total, cuota_mensual, monto_primer_mes, fecha_inicio, fecha_vencimiento, observaciones, activo)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          montoSemestral,
          ivaPct,
          ivaTotal,
          cuotaMensual,
          montoPrimerMes,
          fechaInicio,
          fechaVencimiento,
          obs,
        ],
      );

      await registrarAuditoria(conn, {
        usuarioId: req.user?.id,
        tabla: "seguros_flota",
        registroId: ins.insertId,
        accion: "CREAR",
        detalle: `Seguro flota semestral $${montoSemestral} · IVA $${ivaTotal} · Cuota $${cuotaMensual} · 1° mes $${montoPrimerMes}`,
      });

      await conn.commit();

      const [[creado]] = await pool.query(
        "SELECT * FROM seguros_flota WHERE id = ?",
        [ins.insertId],
      );
      res.status(201).json(creado);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  } catch (err) {
    res
      .status(500)
      .json({ error: err.message || "Error al guardar seguro de la flota" });
  }
};
