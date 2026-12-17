import pool from "../config/db.js";

const ESTADOS_COMPRA_VALIDOS = new Set([
  "PENDIENTE",
  "PAGADA_PARCIAL",
  "PAGADA",
]);

export const listarPrefacturas = async (_req, res) => {
  const [rows] = await pool.query(
    "SELECT * FROM prefacturas ORDER BY fecha_emision DESC, id DESC",
  );
  res.json(rows);
};

export const crearPrefactura = async (req, res) => {
  const {
    cliente_id,
    fecha_emision,
    periodo_desde,
    periodo_hasta,
    importe_neto,
    iva_monto,
    importe_total,
    numero_factura_arca,
    estado,
    observaciones,
  } = req.body;
  const [result] = await pool.query(
    `INSERT INTO prefacturas
     (cliente_id, fecha_emision, periodo_desde, periodo_hasta, importe_neto, iva_monto, importe_total, numero_factura_arca, estado, observaciones)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      cliente_id,
      fecha_emision,
      periodo_desde || null,
      periodo_hasta || null,
      importe_neto || 0,
      iva_monto || 0,
      importe_total || 0,
      numero_factura_arca || null,
      estado || "BORRADOR",
      observaciones || null,
    ],
  );
  res.status(201).json({ id: result.insertId });
};

export const listarCobros = async (_req, res) => {
  const [rows] = await pool.query(
    "SELECT * FROM cobros_clientes ORDER BY fecha DESC, id DESC",
  );
  res.json(rows);
};

export const crearCobro = async (req, res) => {
  const {
    cliente_id,
    prefactura_id,
    fecha,
    tipo_pago,
    numero_comprobante,
    fecha_vencimiento,
    importe,
    observaciones,
  } = req.body;
  const [result] = await pool.query(
    `INSERT INTO cobros_clientes
     (cliente_id, prefactura_id, fecha, tipo_pago, numero_comprobante, fecha_vencimiento, importe, observaciones)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      cliente_id,
      prefactura_id || null,
      fecha,
      tipo_pago,
      numero_comprobante || null,
      fecha_vencimiento || null,
      importe,
      observaciones || null,
    ],
  );
  res.status(201).json({ id: result.insertId });
};

export const listarComprasGastos = async (_req, res) => {
  const [rows] = await pool.query(`
    SELECT
      cg.*,
      p.nombre AS proveedor_nombre,
      p.rubro AS proveedor_rubro,
      p.cliente_id AS proveedor_cliente_id,
      cm.patente AS camion_patente
    FROM compras_gastos cg
    LEFT JOIN proveedores p ON p.id = cg.proveedor_id
    LEFT JOIN camiones cm ON cm.id = cg.camion_id
    ORDER BY cg.fecha DESC, cg.id DESC
  `);
  res.json(rows);
};

export const crearCompraGasto = async (req, res) => {
  const {
    proveedor_id,
    camion_id,
    fecha,
    tipo_comprobante,
    numero_comprobante,
    concepto,
    importe_neto,
    iva_monto,
    importe_total,
    estado_pago,
  } = req.body;

  if (!proveedor_id || !fecha || !concepto?.trim()) {
    return res.status(400).json({
      error: "proveedor_id, fecha y concepto son obligatorios",
    });
  }

  const neto = Number(importe_neto ?? importe_total ?? 0) || 0;
  const iva = Number(iva_monto ?? 0) || 0;
  const total =
    importe_total !== undefined &&
    importe_total !== null &&
    importe_total !== ""
      ? Number(importe_total) || 0
      : Number((neto + iva).toFixed(2));

  const estadoFinal = ESTADOS_COMPRA_VALIDOS.has(
    String(estado_pago || "").toUpperCase(),
  )
    ? String(estado_pago).toUpperCase()
    : "PENDIENTE";

  const [result] = await pool.query(
    `INSERT INTO compras_gastos
     (proveedor_id, camion_id, fecha, tipo_comprobante, numero_comprobante, concepto, importe_neto, iva_monto, importe_total, estado_pago)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      Number(proveedor_id),
      camion_id ? Number(camion_id) : null,
      fecha,
      tipo_comprobante?.trim() || null,
      numero_comprobante?.trim() || null,
      concepto.trim(),
      neto,
      iva,
      total,
      estadoFinal,
    ],
  );

  const [[creado]] = await pool.query(
    `
    SELECT
      cg.*,
      p.nombre AS proveedor_nombre,
      p.rubro AS proveedor_rubro,
      p.cliente_id AS proveedor_cliente_id,
      cm.patente AS camion_patente
    FROM compras_gastos cg
    LEFT JOIN proveedores p ON p.id = cg.proveedor_id
    LEFT JOIN camiones cm ON cm.id = cg.camion_id
    WHERE cg.id = ?
    `,
    [result.insertId],
  );

  res.status(201).json(creado);
};

export const actualizarEstadoCompraGasto = async (req, res) => {
  const { id } = req.params;
  const estadoNuevo = String(req.body?.estado_pago || "").toUpperCase();
  if (!ESTADOS_COMPRA_VALIDOS.has(estadoNuevo)) {
    return res.status(400).json({
      error: "Estado inválido. Use PENDIENTE, PAGADA_PARCIAL o PAGADA",
    });
  }

  const [result] = await pool.query(
    "UPDATE compras_gastos SET estado_pago = ? WHERE id = ?",
    [estadoNuevo, id],
  );
  if (result.affectedRows === 0) {
    return res.status(404).json({ error: "Comprobante/gasto no encontrado" });
  }
  res.json({ id: Number(id), estado_pago: estadoNuevo });
};

export const listarOrdenesPago = async (_req, res) => {
  const [rows] = await pool.query(`
    SELECT
      op.*,
      p.nombre AS proveedor_nombre,
      p.rubro AS proveedor_rubro
    FROM ordenes_pago op
    LEFT JOIN proveedores p ON p.id = op.proveedor_id
    ORDER BY op.fecha DESC, op.id DESC
  `);
  res.json(rows);
};

export const crearOrdenPago = async (req, res) => {
  const {
    proveedor_id,
    numero_orden,
    fecha,
    metodo_pago,
    numero_referencia,
    importe_total,
    observaciones,
  } = req.body;
  const [result] = await pool.query(
    `INSERT INTO ordenes_pago
     (proveedor_id, numero_orden, fecha, metodo_pago, numero_referencia, importe_total, observaciones)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      proveedor_id,
      numero_orden,
      fecha,
      metodo_pago,
      numero_referencia || null,
      importe_total || 0,
      observaciones || null,
    ],
  );
  res.status(201).json({ id: result.insertId });
};

export const registrarOrdenPagoCompleta = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const {
      proveedor_id,
      numero_orden,
      fecha,
      metodo_pago = "TRANSFERENCIA",
      numero_referencia,
      importe_total,
      observaciones,
      items = [],
    } = req.body;

    if (!proveedor_id || !fecha) {
      return res.status(400).json({
        error: "proveedor_id y fecha son obligatorios",
      });
    }

    const totalNum = Number(importe_total || 0);
    if (Number.isNaN(totalNum) || totalNum <= 0) {
      return res.status(400).json({
        error: "El importe_total debe ser mayor a 0",
      });
    }

    const nroOrdenFinal =
      numero_orden?.trim() ||
      `OP-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    await conn.beginTransaction();

    const [resOp] = await conn.query(
      `INSERT INTO ordenes_pago
       (proveedor_id, numero_orden, fecha, metodo_pago, numero_referencia, importe_total, observaciones)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(proveedor_id),
        nroOrdenFinal,
        fecha,
        metodo_pago,
        numero_referencia?.trim() || null,
        Number(totalNum.toFixed(2)),
        observaciones?.trim() || null,
      ],
    );
    const ordenPagoId = resOp.insertId;

    for (const item of Array.isArray(items) ? items : []) {
      const compraId = Number(item.compra_gasto_id);
      const abonado = Number(item.importe_abonado || 0);
      if (!compraId || abonado <= 0) continue;

      await conn.query(
        `INSERT INTO orden_pago_items (orden_pago_id, compra_gasto_id, importe_abonado)
         VALUES (?, ?, ?)`,
        [ordenPagoId, compraId, Number(abonado.toFixed(2))],
      );

      const [[compra]] = await conn.query(
        "SELECT id, importe_total FROM compras_gastos WHERE id = ?",
        [compraId],
      );
      if (compra) {
        const [[pagosPrev]] = await conn.query(
          `SELECT COALESCE(SUM(importe_abonado), 0) AS total_pagado
           FROM orden_pago_items
           WHERE compra_gasto_id = ?`,
          [compraId],
        );
        const totalPagado = Number(pagosPrev?.total_pagado || 0);
        const totalCompra = Number(compra.importe_total || 0);
        const nuevoEstado =
          totalPagado + 0.01 >= totalCompra ? "PAGADA" : "PAGADA_PARCIAL";

        await conn.query(
          "UPDATE compras_gastos SET estado_pago = ? WHERE id = ?",
          [nuevoEstado, compraId],
        );
      }
    }

    await conn.commit();

    res.status(201).json({
      ok: true,
      id: ordenPagoId,
      numero_orden: nroOrdenFinal,
      importe_total: Number(totalNum.toFixed(2)),
    });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({
      error: err.message || "Error al registrar la orden de pago",
    });
  } finally {
    conn.release();
  }
};

export const saldarCuentaCliente = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const clienteId = Number(req.params.id || req.body.cliente_id);
    const {
      fecha_cierre,
      periodo_desde,
      periodo_hasta,
      viaje_ids,
      consumo_ids,
      tipo_pago = "COMPENSACION_GASOIL",
      observaciones = "",
    } = req.body;

    const fechaCierreFinal =
      fecha_cierre || periodo_hasta || new Date().toISOString().slice(0, 10);

    if (!clienteId || !fechaCierreFinal) {
      return res.status(400).json({
        error: "cliente_id y fecha_cierre son obligatorios",
      });
    }

    const [[cliente]] = await conn.query(
      "SELECT id, nombre FROM clientes WHERE id = ?",
      [clienteId],
    );
    if (!cliente) {
      return res.status(404).json({ error: "Cliente no encontrado" });
    }

    await conn.beginTransaction();

    let viajesPendientes = [];
    if (Array.isArray(viaje_ids) && viaje_ids.length > 0) {
      const ids = viaje_ids.map(Number).filter(Boolean);
      const ph = ids.map(() => "?").join(",");
      const [rows] = await conn.query(
        `
        SELECT v.id, COALESCE(v.importe_estimado, 0) AS importe
        FROM viajes v
        LEFT JOIN prefactura_viajes pv ON pv.viaje_id = v.id
        WHERE v.cliente_id = ?
          AND COALESCE(v.saldado, 0) = 0
          AND pv.id IS NULL
          AND v.id IN (${ph})
        `,
        [clienteId, ...ids],
      );
      viajesPendientes = rows;
    } else {
      const [rows] = await conn.query(
        `
        SELECT v.id, COALESCE(v.importe_estimado, 0) AS importe
        FROM viajes v
        LEFT JOIN prefactura_viajes pv ON pv.viaje_id = v.id
        WHERE v.cliente_id = ?
          AND COALESCE(v.saldado, 0) = 0
          AND pv.id IS NULL
          AND v.fecha_inicio_viaje <= ?
        `,
        [clienteId, fechaCierreFinal],
      );
      viajesPendientes = rows;
    }

    let consumosPendientes = [];
    if (Array.isArray(consumo_ids) && consumo_ids.length > 0) {
      const ids = consumo_ids.map(Number).filter(Boolean);
      const ph = ids.map(() => "?").join(",");
      const [rows] = await conn.query(
        `
        SELECT cc.id, COALESCE(cc.importe, 0) AS importe
        FROM consumos_combustible cc
        LEFT JOIN estaciones_cliente ec ON ec.id = cc.estacion_cliente_id
        LEFT JOIN proveedores p ON p.id = cc.proveedor_id
        WHERE (cc.cliente_id = ? OR ec.cliente_id = ? OR p.cliente_id = ?)
          AND COALESCE(cc.compensado, 0) = 0
          AND cc.id IN (${ph})
        `,
        [clienteId, clienteId, clienteId, ...ids],
      );
      consumosPendientes = rows;
    } else {
      const [rows] = await conn.query(
        `
        SELECT cc.id, COALESCE(cc.importe, 0) AS importe
        FROM consumos_combustible cc
        LEFT JOIN estaciones_cliente ec ON ec.id = cc.estacion_cliente_id
        LEFT JOIN proveedores p ON p.id = cc.proveedor_id
        WHERE (cc.cliente_id = ? OR ec.cliente_id = ? OR p.cliente_id = ?)
          AND COALESCE(cc.compensado, 0) = 0
          AND cc.fecha <= ?
        `,
        [clienteId, clienteId, clienteId, fechaCierreFinal],
      );
      consumosPendientes = rows;
    }

    if (viajesPendientes.length === 0 && consumosPendientes.length === 0) {
      await conn.rollback();
      return res.status(400).json({
        error: "No hay viajes ni combustibles sin saldar hasta esa fecha",
      });
    }

    const totalViajes = Number(
      viajesPendientes
        .reduce((acc, v) => acc + Number(v.importe || 0), 0)
        .toFixed(2),
    );
    const totalCargas = Number(
      consumosPendientes
        .reduce((acc, c) => acc + Number(c.importe || 0), 0)
        .toFixed(2),
    );
    const saldoNeto = Number((totalViajes - totalCargas).toFixed(2));
    const importePrefactura = Math.max(0, saldoNeto);

    const [resPf] = await conn.query(
      `
      INSERT INTO prefacturas (
        cliente_id,
        fecha_emision,
        periodo_desde,
        periodo_hasta,
        importe_neto,
        iva_monto,
        importe_total,
        estado,
        observaciones
      ) VALUES (?, ?, ?, ?, ?, 0.00, ?, 'COBRADA', ?)
      `,
      [
        clienteId,
        fechaCierreFinal,
        periodo_desde || null,
        fechaCierreFinal,
        importePrefactura,
        importePrefactura,
        observaciones || `Saldado al ${fechaCierreFinal}`,
      ],
    );
    const prefacturaId = resPf.insertId;

    for (const v of viajesPendientes) {
      await conn.query(
        `INSERT INTO prefactura_viajes (prefactura_id, viaje_id, importe) VALUES (?, ?, ?)`,
        [prefacturaId, v.id, Number(v.importe || 0)],
      );
      await conn.query("UPDATE viajes SET saldado = 1 WHERE id = ?", [v.id]);
    }

    if (consumosPendientes.length > 0) {
      const idsCons = consumosPendientes.map((c) => Number(c.id));
      const ph = idsCons.map(() => "?").join(",");
      await conn.query(
        `UPDATE consumos_combustible SET compensado = 1, prefactura_id = ? WHERE id IN (${ph})`,
        [prefacturaId, ...idsCons],
      );
    }

    let cobroId = null;
    if (saldoNeto > 0) {
      const [resCobro] = await conn.query(
        `
        INSERT INTO cobros_clientes (
          cliente_id,
          prefactura_id,
          fecha,
          tipo_pago,
          importe,
          observaciones
        ) VALUES (?, ?, ?, ?, ?, ?)
        `,
        [
          clienteId,
          prefacturaId,
          fechaCierreFinal,
          tipo_pago,
          saldoNeto,
          `Viajes ${totalViajes.toFixed(2)} - Cargas ${totalCargas.toFixed(2)} (Cierre ${fechaCierreFinal})`,
        ],
      );
      cobroId = resCobro.insertId;
    }

    await conn.commit();

    res.status(201).json({
      ok: true,
      prefactura_id: prefacturaId,
      cobro_id: cobroId,
      fecha_cierre: fechaCierreFinal,
      viajes_saldados: viajesPendientes.length,
      consumos_compensados: consumosPendientes.length,
      total_viajes: totalViajes,
      total_cargas: totalCargas,
      saldo_neto: saldoNeto,
    });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message || "Error al saldar cuenta" });
  } finally {
    conn.release();
  }
};

export const listarSaldadosCliente = async (req, res) => {
  try {
    const clienteId = Number(req.params.id);
    if (!clienteId) {
      return res.status(400).json({ error: "cliente_id inválido" });
    }

    const [prefacturas] = await pool.query(
      `
      SELECT *
      FROM prefacturas
      WHERE cliente_id = ?
      ORDER BY fecha_emision DESC, id DESC
      `,
      [clienteId],
    );

    if (prefacturas.length === 0) {
      return res.json([]);
    }

    const pfIds = prefacturas.map((p) => Number(p.id));
    const ph = pfIds.map(() => "?").join(",");

    const [viajesRows] = await pool.query(
      `
      SELECT
        pv.prefactura_id,
        pv.importe AS importe_saldado,
        v.*,
        cm.patente AS camion_patente
      FROM prefactura_viajes pv
      INNER JOIN viajes v ON v.id = pv.viaje_id
      LEFT JOIN camiones cm ON cm.id = v.camion_id
      WHERE pv.prefactura_id IN (${ph})
      ORDER BY v.fecha_inicio_viaje ASC, v.id ASC
      `,
      pfIds,
    );

    const [consumosRows] = await pool.query(
      `
      SELECT
        cc.*,
        ec.nombre_estacion AS estacion_nombre,
        cm.patente AS camion_patente
      FROM consumos_combustible cc
      LEFT JOIN estaciones_cliente ec ON ec.id = cc.estacion_cliente_id
      LEFT JOIN camiones cm ON cm.id = cc.camion_id
      WHERE cc.prefactura_id IN (${ph})
      ORDER BY cc.fecha ASC, cc.id ASC
      `,
      pfIds,
    );

    const viajesPorPf = new Map();
    for (const v of viajesRows) {
      const k = Number(v.prefactura_id);
      if (!viajesPorPf.has(k)) viajesPorPf.set(k, []);
      viajesPorPf.get(k).push(v);
    }

    const consumosPorPf = new Map();
    for (const c of consumosRows) {
      const k = Number(c.prefactura_id);
      if (!consumosPorPf.has(k)) consumosPorPf.set(k, []);
      consumosPorPf.get(k).push(c);
    }

    const resultado = prefacturas.map((pf) => {
      const viajesLista = viajesPorPf.get(Number(pf.id)) || [];
      const consumosLista = consumosPorPf.get(Number(pf.id)) || [];

      const totalViajes = Number(
        viajesLista
          .reduce(
            (acc, v) =>
              acc + Number(v.importe_saldado ?? v.importe_estimado ?? 0),
            0,
          )
          .toFixed(2),
      );

      const totalCargas = Number(
        consumosLista
          .reduce((acc, c) => acc + Number(c.importe || 0), 0)
          .toFixed(2),
      );

      const saldoNeto = Number((totalViajes - totalCargas).toFixed(2));

      return {
        id: pf.id,
        cliente_id: pf.cliente_id,
        fecha_cierre: pf.periodo_hasta || pf.fecha_emision,
        periodo_desde: pf.periodo_desde,
        periodo_hasta: pf.periodo_hasta,
        total_viajes: totalViajes,
        total_cargas: totalCargas,
        saldo_neto: saldoNeto,
        estado: pf.estado,
        observaciones: pf.observaciones,
        viajes: viajesLista,
        consumos: consumosLista,
      };
    });

    res.json(resultado);
  } catch (err) {
    res
      .status(500)
      .json({ error: err.message || "Error al listar saldados del cliente" });
  }
};
