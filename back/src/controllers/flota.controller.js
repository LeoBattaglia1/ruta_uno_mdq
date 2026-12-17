import pool from "../config/db.js";

export const listarCamiones = async (req, res) => {
  try {
    const incluirInactivos = req.query.incluirInactivos === "1";
    const whereSql = incluirInactivos ? "" : "WHERE activo = 1";

    const [rows] = await pool.query(
      `SELECT * FROM camiones ${whereSql} ORDER BY patente`,
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message || "Error al listar camiones" });
  }
};

export const crearCamion = async (req, res) => {
  try {
    const {
      patente,
      marca_modelo,
      anio,
      kilometros_actuales,
      vencimiento_vtv,
      vencimiento_seguro,
      vencimiento_habilitacion,
    } = req.body;

    if (!String(patente || "").trim()) {
      return res.status(400).json({ error: "La patente es obligatoria" });
    }

    const [result] = await pool.query(
      `INSERT INTO camiones
       (patente, marca_modelo, anio, kilometros_actuales, vencimiento_vtv, vencimiento_seguro, vencimiento_habilitacion, activo)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        String(patente).trim().toUpperCase(),
        marca_modelo?.trim() || null,
        anio !== "" && anio != null ? Number(anio) : null,
        kilometros_actuales !== "" && kilometros_actuales != null
          ? Number(kilometros_actuales)
          : 0,
        vencimiento_vtv || null,
        vencimiento_seguro || null,
        vencimiento_habilitacion || null,
      ],
    );

    const [[creado]] = await pool.query("SELECT * FROM camiones WHERE id = ?", [
      result.insertId,
    ]);
    res.status(201).json(creado);
  } catch (err) {
    res.status(500).json({ error: err.message || "Error al crear camión" });
  }
};

export const actualizarCamion = async (req, res) => {
  try {
    const { id } = req.params;
    const [[existente]] = await pool.query(
      "SELECT * FROM camiones WHERE id = ?",
      [id],
    );

    if (!existente) {
      return res.status(404).json({ error: "Camión no encontrado" });
    }

    const {
      patente,
      marca_modelo,
      anio,
      kilometros_actuales,
      vencimiento_vtv,
      vencimiento_seguro,
      vencimiento_habilitacion,
      activo,
    } = req.body;

    const patenteFinal =
      patente !== undefined
        ? String(patente).trim().toUpperCase()
        : existente.patente;

    if (!patenteFinal) {
      return res.status(400).json({ error: "La patente es obligatoria" });
    }

    const activoFinal =
      activo !== undefined ? (activo ? 1 : 0) : Number(existente.activo ?? 1);

    await pool.query(
      `UPDATE camiones
       SET
         patente = ?,
         marca_modelo = ?,
         anio = ?,
         kilometros_actuales = ?,
         vencimiento_vtv = ?,
         vencimiento_seguro = ?,
         vencimiento_habilitacion = ?,
         activo = ?
       WHERE id = ?`,
      [
        patenteFinal,
        marca_modelo !== undefined
          ? marca_modelo?.trim() || null
          : existente.marca_modelo,
        anio !== undefined
          ? anio !== "" && anio != null
            ? Number(anio)
            : null
          : existente.anio,
        kilometros_actuales !== undefined
          ? kilometros_actuales !== "" && kilometros_actuales != null
            ? Number(kilometros_actuales)
            : 0
          : existente.kilometros_actuales,
        vencimiento_vtv !== undefined
          ? vencimiento_vtv || null
          : existente.vencimiento_vtv,
        vencimiento_seguro !== undefined
          ? vencimiento_seguro || null
          : existente.vencimiento_seguro,
        vencimiento_habilitacion !== undefined
          ? vencimiento_habilitacion || null
          : existente.vencimiento_habilitacion,
        activoFinal,
        id,
      ],
    );

    const [[actualizado]] = await pool.query(
      "SELECT * FROM camiones WHERE id = ?",
      [id],
    );
    res.json(actualizado);
  } catch (err) {
    res
      .status(500)
      .json({ error: err.message || "Error al actualizar camión" });
  }
};

export const listarChoferes = async (_req, res) => {
  const [rows] = await pool.query(
    "SELECT * FROM choferes WHERE activo = 1 ORDER BY apellido, nombre",
  );
  res.json(rows);
};

export const crearChofer = async (req, res) => {
  const {
    nombre,
    apellido,
    cuil,
    telefono,
    mail,
    fecha_ingreso,
    obra_social,
    banco,
    vencimiento_licencia,
    foto_url,
    camion_habitual_id,
  } = req.body;
  const [result] = await pool.query(
    `INSERT INTO choferes
     (nombre, apellido, cuil, telefono, mail, fecha_ingreso, obra_social, banco, vencimiento_licencia, foto_url, camion_habitual_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      nombre,
      apellido,
      cuil,
      telefono || null,
      mail || null,
      fecha_ingreso || null,
      obra_social || null,
      banco || null,
      vencimiento_licencia || null,
      foto_url || null,
      camion_habitual_id || null,
    ],
  );
  res.status(201).json({ id: result.insertId });
};

export const listarNovedadesChofer = async (_req, res) => {
  const [rows] = await pool.query(
    "SELECT * FROM chofer_novedades ORDER BY fecha DESC",
  );
  res.json(rows);
};

export const crearNovedadChofer = async (req, res) => {
  const { chofer_id, fecha, tipo, monto, dias, observaciones } = req.body;
  const [result] = await pool.query(
    "INSERT INTO chofer_novedades (chofer_id, fecha, tipo, monto, dias, observaciones) VALUES (?, ?, ?, ?, ?, ?)",
    [chofer_id, fecha, tipo, monto || 0, dias || 0, observaciones || null],
  );
  res.status(201).json({ id: result.insertId });
};

export const listarServices = async (_req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        s.*,
        COALESCE(c_prov.nombre, p.nombre) AS proveedor_nombre,
        p.rubro AS proveedor_rubro,
        cm.patente AS camion_patente
      FROM services s
      LEFT JOIN proveedores p ON p.id = s.proveedor_id
      LEFT JOIN clientes c_prov ON c_prov.id = p.cliente_id
      LEFT JOIN camiones cm ON cm.id = s.camion_id
      ORDER BY s.fecha DESC, s.id DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message || "Error al listar services" });
  }
};

export const crearService = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const {
      camion_id,
      proveedor_id,
      fecha,
      tipo,
      kilometros,
      proximo_service_km,
      detalle,
      costo,
      observaciones,
    } = req.body;

    if (!camion_id || !fecha || !tipo || !String(detalle || "").trim()) {
      conn.release();
      return res
        .status(400)
        .json({ error: "Completá camión, fecha, tipo y detalle" });
    }

    const costoNum = costo !== "" && costo != null ? Number(costo) : 0;
    const provIdNum = proveedor_id ? Number(proveedor_id) : null;
    const detalleLimpio = String(detalle).trim();

    await conn.beginTransaction();

    const [result] = await conn.query(
      `INSERT INTO services
       (camion_id, proveedor_id, fecha, tipo, kilometros, proximo_service_km, detalle, costo, observaciones)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(camion_id),
        provIdNum,
        fecha,
        tipo,
        kilometros !== "" && kilometros != null ? Number(kilometros) : null,
        proximo_service_km !== "" && proximo_service_km != null
          ? Number(proximo_service_km)
          : null,
        detalleLimpio,
        costoNum,
        observaciones?.trim() || null,
      ],
    );

    if (provIdNum && costoNum > 0) {
      await conn.query(
        `INSERT INTO compras_gastos
         (proveedor_id, camion_id, fecha, tipo_comprobante, concepto, importe_neto, iva_monto, importe_total, estado_pago)
         VALUES (?, ?, ?, 'SERVICE', ?, ?, 0.00, ?, 'PENDIENTE')`,
        [
          provIdNum,
          Number(camion_id),
          fecha,
          `${tipo}: ${detalleLimpio}`,
          costoNum,
          costoNum,
        ],
      );
    }

    await conn.commit();

    const [[creado]] = await pool.query(
      `
      SELECT
        s.*,
        COALESCE(c_prov.nombre, p.nombre) AS proveedor_nombre,
        p.rubro AS proveedor_rubro,
        cm.patente AS camion_patente
      FROM services s
      LEFT JOIN proveedores p ON p.id = s.proveedor_id
      LEFT JOIN clientes c_prov ON c_prov.id = p.cliente_id
      LEFT JOIN camiones cm ON cm.id = s.camion_id
      WHERE s.id = ?
      `,
      [result.insertId],
    );
    res.status(201).json(creado);
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message || "Error al crear service" });
  } finally {
    conn.release();
  }
};

export const listarConsumos = async (_req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        cc.*,
        ec.nombre_estacion,
        c.nombre AS cliente_nombre,
        COALESCE(c_prov.nombre, p.nombre) AS proveedor_nombre
      FROM consumos_combustible cc
      LEFT JOIN estaciones_cliente ec ON ec.id = cc.estacion_cliente_id
      LEFT JOIN clientes c ON c.id = cc.cliente_id
      LEFT JOIN proveedores p ON p.id = cc.proveedor_id
      LEFT JOIN clientes c_prov ON c_prov.id = p.cliente_id
      ORDER BY cc.fecha DESC, cc.id DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message || "Error al listar consumos" });
  }
};

export const crearConsumo = async (req, res) => {
  try {
    const {
      camion_id,
      chofer_id,
      estacion_cliente_id,
      ubicacion_id,
      cliente_id,
      proveedor_id,
      fecha,
      numero_remito,
      litros,
      importe,
      kilometros,
      observaciones,
    } = req.body;

    if (!camion_id || !fecha || litros == null || importe == null) {
      return res
        .status(400)
        .json({ error: "Completá camión, fecha, litros e importe" });
    }

    let estacionIdFinal = estacion_cliente_id
      ? Number(estacion_cliente_id)
      : null;
    let ubicacionIdFinal = ubicacion_id ? Number(ubicacion_id) : null;
    let clienteIdFinal = cliente_id ? Number(cliente_id) : null;
    let proveedorIdFinal = proveedor_id ? Number(proveedor_id) : null;

    if (estacionIdFinal) {
      const [[estacion]] = await pool.query(
        "SELECT id, cliente_id, ubicacion_id FROM estaciones_cliente WHERE id = ?",
        [estacionIdFinal],
      );
      if (estacion) {
        if (!clienteIdFinal && estacion.cliente_id) {
          clienteIdFinal = Number(estacion.cliente_id);
        }
        if (!ubicacionIdFinal && estacion.ubicacion_id) {
          ubicacionIdFinal = Number(estacion.ubicacion_id);
        }
      }
    }

    if (!proveedorIdFinal && clienteIdFinal) {
      const [[provVinculado]] = await pool.query(
        "SELECT id FROM proveedores WHERE cliente_id = ? LIMIT 1",
        [clienteIdFinal],
      );
      if (provVinculado) {
        proveedorIdFinal = Number(provVinculado.id);
      }
    }

    const [result] = await pool.query(
      `INSERT INTO consumos_combustible
       (camion_id, chofer_id, estacion_cliente_id, ubicacion_id, cliente_id, proveedor_id, fecha, numero_remito, litros, importe, kilometros, observaciones)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(camion_id),
        chofer_id ? Number(chofer_id) : null,
        estacionIdFinal,
        ubicacionIdFinal,
        clienteIdFinal,
        proveedorIdFinal,
        fecha,
        numero_remito?.trim() || null,
        Number(litros),
        Number(importe),
        kilometros !== "" && kilometros != null ? Number(kilometros) : null,
        observaciones?.trim() || null,
      ],
    );

    const [[creado]] = await pool.query(
      `SELECT
        cc.*,
        ec.nombre_estacion,
        c.nombre AS cliente_nombre,
        COALESCE(c_prov.nombre, p.nombre) AS proveedor_nombre
       FROM consumos_combustible cc
       LEFT JOIN estaciones_cliente ec ON ec.id = cc.estacion_cliente_id
       LEFT JOIN clientes c ON c.id = cc.cliente_id
       LEFT JOIN proveedores p ON p.id = cc.proveedor_id
       LEFT JOIN clientes c_prov ON c_prov.id = p.cliente_id
       WHERE cc.id = ?`,
      [result.insertId],
    );
    res.status(201).json(creado);
  } catch (err) {
    res.status(500).json({ error: err.message || "Error al crear consumo" });
  }
};
