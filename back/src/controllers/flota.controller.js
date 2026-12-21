import pool from "../config/db.js";

const CAMPO_VENCIMIENTO_POR_TIPO = {
  VTV: "vencimiento_vtv",
  SEGURO: "vencimiento_seguro",
  HABILITACION: "vencimiento_habilitacion",
};

const METODOS_PAGO_OP = new Set(["TRANSFERENCIA", "ECHEQ", "EFECTIVO"]);

async function resolverProveedorGenericoId(conn) {
  const [[existente]] = await conn.query(
    "SELECT id FROM proveedores WHERE LOWER(nombre) = 'otros' LIMIT 1",
  );
  if (existente?.id) return Number(existente.id);

  const [[cualquiera]] = await conn.query(
    "SELECT id FROM proveedores ORDER BY id ASC LIMIT 1",
  );
  if (cualquiera?.id) return Number(cualquiera.id);

  const [insertado] = await conn.query(
    "INSERT INTO proveedores (nombre, rubro, activo) VALUES ('Otros', 'OTRO', 1)",
  );
  return Number(insertado.insertId);
}

export const listarCamiones = async (req, res) => {
  try {
    const incluirInactivos = req.query.incluirInactivos === "1";
    const whereSql = incluirInactivos ? "" : "WHERE activo = 1";

    const [rows] = await pool.query(
      `SELECT * FROM camiones ${whereSql} ORDER BY patente`,
    );
    res.json(rows);
  } catch (err) {
    console.error("[listarCamiones]", err);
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
    console.error("[crearCamion]", err);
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
    console.error("[actualizarCamion]", err);
    res
      .status(500)
      .json({ error: err.message || "Error al actualizar camión" });
  }
};

export const renovarVencimientoCamion = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    const {
      tipo,
      nueva_fecha,
      fecha_pago,
      importe,
      proveedor_id,
      metodo_pago = "TRANSFERENCIA",
      numero_referencia,
      observaciones,
    } = req.body;

    const tipoNorm = String(tipo || "")
      .trim()
      .toUpperCase();
    const columnaVenc = CAMPO_VENCIMIENTO_POR_TIPO[tipoNorm];

    if (!columnaVenc) {
      conn.release();
      return res.status(400).json({
        error: "Tipo de vencimiento inválido (VTV, SEGURO o HABILITACION)",
      });
    }
    if (!nueva_fecha) {
      conn.release();
      return res.status(400).json({ error: "La nueva fecha es obligatoria" });
    }

    const [[camion]] = await conn.query("SELECT * FROM camiones WHERE id = ?", [
      id,
    ]);
    if (!camion) {
      conn.release();
      return res.status(404).json({ error: "Camión no encontrado" });
    }

    const importeNum = importe !== "" && importe != null ? Number(importe) : 0;
    if (Number.isNaN(importeNum) || importeNum < 0) {
      conn.release();
      return res.status(400).json({ error: "Importe inválido" });
    }

    const metodoNorm = String(metodo_pago || "TRANSFERENCIA")
      .trim()
      .toUpperCase();
    const metodoFinal = METODOS_PAGO_OP.has(metodoNorm)
      ? metodoNorm
      : "TRANSFERENCIA";

    const refFinal =
      metodoFinal === "ECHEQ" ? numero_referencia?.trim() || null : null;

    const fechaPagoFinal = fecha_pago || new Date().toISOString().slice(0, 10);
    const concepto = `Renovación ${tipoNorm} · ${camion.patente}`;
    const obsFinal =
      [concepto, observaciones?.trim() || ""].filter(Boolean).join(" · ") ||
      null;

    await conn.beginTransaction();

    await conn.query(`UPDATE camiones SET ${columnaVenc} = ? WHERE id = ?`, [
      nueva_fecha,
      Number(id),
    ]);

    let compraGastoId = null;
    let ordenPagoId = null;

    if (importeNum > 0) {
      const proveedorIdFinal = proveedor_id
        ? Number(proveedor_id)
        : await resolverProveedorGenericoId(conn);

      const [cgRes] = await conn.query(
        `INSERT INTO compras_gastos
         (proveedor_id, camion_id, fecha, tipo_comprobante, concepto, importe_neto, iva_monto, importe_total, estado_pago)
         VALUES (?, ?, ?, ?, ?, ?, 0.00, ?, 'PAGADA')`,
        [
          proveedorIdFinal,
          Number(id),
          fechaPagoFinal,
          tipoNorm,
          concepto,
          importeNum,
          importeNum,
        ],
      );
      compraGastoId = cgRes.insertId;

      const numeroOrden = `OP-REN-${Date.now()}`;
      const [opRes] = await conn.query(
        `INSERT INTO ordenes_pago
         (proveedor_id, numero_orden, fecha, metodo_pago, numero_referencia, importe_total, observaciones)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          proveedorIdFinal,
          numeroOrden,
          fechaPagoFinal,
          metodoFinal,
          refFinal,
          importeNum,
          obsFinal,
        ],
      );
      ordenPagoId = opRes.insertId;

      try {
        await conn.query(
          `INSERT INTO orden_pago_items (orden_pago_id, compra_gasto_id, importe_abonado)
           VALUES (?, ?, ?)`,
          [ordenPagoId, compraGastoId, importeNum],
        );
      } catch {
        // Ignorar si la tabla puente no existe
      }
    }

    await conn.commit();

    const [[camionActualizado]] = await conn.query(
      "SELECT * FROM camiones WHERE id = ?",
      [Number(id)],
    );

    res.status(200).json({
      camion: camionActualizado,
      compra_gasto_id: compraGastoId,
      orden_pago_id: ordenPagoId,
    });
  } catch (err) {
    await conn.rollback();
    console.error("[renovarVencimientoCamion]", err);
    res
      .status(500)
      .json({ error: err.message || "Error al renovar vencimiento" });
  } finally {
    conn.release();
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
        s.id,
        s.camion_id,
        s.proveedor_id,
        s.fecha,
        s.tipo,
        s.kilometros,
        s.proximo_service_km,
        s.detalle,
        s.costo,
        s.observaciones,
        COALESCE(c_prov.nombre, p.nombre) AS proveedor_nombre,
        p.rubro AS proveedor_rubro,
        cm.patente AS camion_patente,
        cm.marca_modelo AS camion_marca_modelo
      FROM services s
      LEFT JOIN proveedores p ON p.id = s.proveedor_id
      LEFT JOIN clientes c_prov ON c_prov.id = p.cliente_id
      LEFT JOIN camiones cm ON cm.id = s.camion_id
      ORDER BY s.fecha DESC, s.id DESC
    `);
    res.json(rows);
  } catch (err) {
    console.error("[listarServices]", err);
    res.status(500).json({ error: err.message || "Error al listar services" });
  }
};

export const crearService = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const {
      camion_id,
      proveedor_id,
      proveedor_nombre_libre,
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
    const tipoNorm = String(tipo || "")
      .trim()
      .toUpperCase();
    const provLibreInput = String(proveedor_nombre_libre || "").trim();

    await conn.beginTransaction();

    let provIdNum = proveedor_id ? Number(proveedor_id) : null;
    let proveedorCreado = null;

    if (!provIdNum && provLibreInput) {
      const [[provExistente]] = await conn.query(
        "SELECT id, nombre, rubro FROM proveedores WHERE LOWER(TRIM(nombre)) = LOWER(?) LIMIT 1",
        [provLibreInput],
      );

      if (provExistente?.id) {
        provIdNum = Number(provExistente.id);
        proveedorCreado = provExistente;
      } else {
        const rubroNuevo = tipoNorm === "REPARACION" ? "OTRO" : "TALLER";
        const [provRes] = await conn.query(
          "INSERT INTO proveedores (nombre, rubro, activo) VALUES (?, ?, 1)",
          [provLibreInput, rubroNuevo],
        );
        provIdNum = Number(provRes.insertId);
        const [[nuevoProv]] = await conn.query(
          "SELECT * FROM proveedores WHERE id = ?",
          [provIdNum],
        );
        proveedorCreado = nuevoProv || {
          id: provIdNum,
          nombre: provLibreInput,
          rubro: rubroNuevo,
          activo: 1,
        };
      }
    }

    const detalleLimpio = String(detalle).trim();
    const obsLimpia = observaciones?.trim() || null;

    const [result] = await conn.query(
      `INSERT INTO services
       (camion_id, proveedor_id, fecha, tipo, kilometros, proximo_service_km, detalle, costo, observaciones)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(camion_id),
        provIdNum,
        fecha,
        tipoNorm,
        kilometros !== "" && kilometros != null ? Number(kilometros) : null,
        proximo_service_km !== "" && proximo_service_km != null
          ? Number(proximo_service_km)
          : null,
        detalleLimpio,
        costoNum,
        obsLimpia,
      ],
    );
    const insertId = result.insertId;

    if (provIdNum && costoNum > 0) {
      await conn.query(
        `INSERT INTO compras_gastos
         (proveedor_id, camion_id, fecha, tipo_comprobante, concepto, importe_neto, iva_monto, importe_total, estado_pago)
         VALUES (?, ?, ?, 'SERVICE', ?, ?, 0.00, ?, 'PENDIENTE')`,
        [
          provIdNum,
          Number(camion_id),
          fecha,
          `${tipoNorm}: ${detalleLimpio}`,
          costoNum,
          costoNum,
        ],
      );
    }

    await conn.commit();

    const [[creado]] = await conn.query(
      `
      SELECT
        s.id,
        s.camion_id,
        s.proveedor_id,
        s.fecha,
        s.tipo,
        s.kilometros,
        s.proximo_service_km,
        s.detalle,
        s.costo,
        s.observaciones,
        COALESCE(c_prov.nombre, p.nombre) AS proveedor_nombre,
        p.rubro AS proveedor_rubro,
        cm.patente AS camion_patente,
        cm.marca_modelo AS camion_marca_modelo
      FROM services s
      LEFT JOIN proveedores p ON p.id = s.proveedor_id
      LEFT JOIN clientes c_prov ON c_prov.id = p.cliente_id
      LEFT JOIN camiones cm ON cm.id = s.camion_id
      WHERE s.id = ?
      `,
      [insertId],
    );

    res.status(201).json({
      ...(creado || { id: insertId }),
      proveedor_nombre:
        creado?.proveedor_nombre ||
        proveedorCreado?.nombre ||
        provLibreInput ||
        null,
      proveedor_creado: proveedorCreado,
    });
  } catch (err) {
    await conn.rollback();
    console.error("[crearService]", err);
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
    console.error("[listarConsumos]", err);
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

    if (!camion_id || !fecha || litros == null) {
      return res.status(400).json({ error: "Completá camión, fecha y litros" });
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
        importe !== "" && importe != null ? Number(importe) : 0,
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
    console.error("[crearConsumo]", err);
    res.status(500).json({ error: err.message || "Error al crear consumo" });
  }
};
