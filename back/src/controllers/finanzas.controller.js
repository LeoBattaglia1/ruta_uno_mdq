import pool from "../config/db.js";
import { registrarAuditoria } from "./auth.controller.js";

const ESTADOS_COMPRA_VALIDOS = new Set([
  "PENDIENTE",
  "PAGADA_PARCIAL",
  "PAGADA",
]);

const TIPOS_PAGO_COBRO_VALIDOS = new Set(["TRANSFERENCIA", "CHEQUE", "ECHEQ"]);

function normalizarTipoPagoCobro(valor, fallback = "TRANSFERENCIA") {
  const upper = String(valor || "").toUpperCase();
  return TIPOS_PAGO_COBRO_VALIDOS.has(upper) ? upper : fallback;
}

function normalizarComputaIva(valor, fallback = 1) {
  if (valor === undefined || valor === null || valor === "") return fallback;
  if (valor === false || valor === "false") return 0;
  if (valor === true || valor === "true") return 1;
  return Number(valor) ? 1 : 0;
}

async function obtenerNombreCliente(conn, clienteId) {
  if (!clienteId) return null;
  const [[row]] = await conn.query("SELECT nombre FROM clientes WHERE id = ?", [
    clienteId,
  ]);
  return row?.nombre || null;
}

async function obtenerNombreProveedor(conn, proveedorId) {
  if (!proveedorId) return null;
  const [[row]] = await conn.query(
    `SELECT COALESCE(c.nombre, p.nombre) AS nombre
     FROM proveedores p
     LEFT JOIN clientes c ON c.id = p.cliente_id
     WHERE p.id = ?`,
    [proveedorId],
  );
  return row?.nombre || null;
}

export const listarPrefacturas = async (_req, res) => {
  const [rows] = await pool.query(
    "SELECT * FROM prefacturas ORDER BY fecha_emision DESC, id DESC",
  );
  res.json(rows);
};

export const listarPrefacturaViajes = async (_req, res) => {
  const [rows] = await pool.query(
    "SELECT id, prefactura_id, viaje_id, importe FROM prefactura_viajes",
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

  const clienteNombre = await obtenerNombreCliente(pool, cliente_id);

  await registrarAuditoria(pool, {
    usuarioId: req.user?.id,
    tabla: "prefacturas",
    registroId: result.insertId,
    accion: "CREAR",
    detalle: [
      "Crear prefactura",
      clienteNombre,
      numero_factura_arca ? `Factura ${numero_factura_arca}` : null,
      `$${importe_total || 0}`,
    ]
      .filter(Boolean)
      .join(" · "),
  });

  res.status(201).json({ id: result.insertId });
};

export const listarCobros = async (_req, res) => {
  const [rows] = await pool.query(
    "SELECT * FROM cobros_clientes ORDER BY fecha DESC, id DESC",
  );
  res.json(rows);
};

export const crearCobro = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const {
      cliente_id,
      prefactura_id,
      viaje_id,
      fecha,
      tipo_pago,
      numero_comprobante,
      fecha_vencimiento,
      importe,
      observaciones,
    } = req.body;

    if (!cliente_id || !fecha || !tipo_pago) {
      conn.release();
      return res.status(400).json({
        error: "cliente_id, fecha y tipo_pago son obligatorios",
      });
    }

    const tipoPagoFinal = normalizarTipoPagoCobro(tipo_pago);
    const importeNum = Number(importe || 0);
    const prefacturaIdNum = prefactura_id ? Number(prefactura_id) : null;

    await conn.beginTransaction();

    const [result] = await conn.query(
      `INSERT INTO cobros_clientes
       (cliente_id, prefactura_id, fecha, tipo_pago, numero_comprobante, fecha_vencimiento, importe, observaciones)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(cliente_id),
        prefacturaIdNum,
        fecha,
        tipoPagoFinal,
        numero_comprobante || null,
        fecha_vencimiento || null,
        importeNum,
        observaciones || null,
      ],
    );

    if (viaje_id) {
      await conn.query("UPDATE viajes SET saldado = 1 WHERE id = ?", [
        Number(viaje_id),
      ]);
    }

    let estadoPrefactura = null;
    if (prefacturaIdNum) {
      const [[pf]] = await conn.query(
        "SELECT id, importe_total FROM prefacturas WHERE id = ?",
        [prefacturaIdNum],
      );
      if (pf) {
        const [[sumCobros]] = await conn.query(
          `SELECT COALESCE(SUM(importe), 0) AS total_cobrado
           FROM cobros_clientes
           WHERE prefactura_id = ?`,
          [prefacturaIdNum],
        );
        const totalCobrado = Number(sumCobros?.total_cobrado || 0);
        const totalPf = Number(pf.importe_total || 0);
        estadoPrefactura =
          totalPf > 0 && totalCobrado + 0.01 >= totalPf
            ? "COBRADA"
            : totalCobrado > 0.01
              ? "COBRADA_PARCIAL"
              : "EMITIDA";

        await conn.query(
          "UPDATE prefacturas SET estado = ?, estado_cobro = ? WHERE id = ?",
          [
            estadoPrefactura,
            estadoPrefactura === "COBRADA"
              ? "COBRADA"
              : estadoPrefactura === "COBRADA_PARCIAL"
                ? "PARCIAL"
                : "PENDIENTE",
            prefacturaIdNum,
          ],
        );
      }
    }

    const clienteNombre = await obtenerNombreCliente(conn, Number(cliente_id));

    await registrarAuditoria(conn, {
      usuarioId: req.user?.id,
      tabla: "cobros_clientes",
      registroId: result.insertId,
      accion: "CREAR",
      detalle: ["Cobro cliente", clienteNombre, tipoPagoFinal, `$${importeNum}`]
        .filter(Boolean)
        .join(" · "),
    });

    await conn.commit();
    res.status(201).json({
      id: result.insertId,
      prefactura_id: prefacturaIdNum,
      prefactura_estado: estadoPrefactura,
      viaje_id: viaje_id ? Number(viaje_id) : null,
      saldado: Boolean(viaje_id),
    });
  } catch (err) {
    await conn.rollback();
    console.error("[crearCobro]", err);
    res.status(500).json({ error: err.message || "Error al registrar cobro" });
  } finally {
    conn.release();
  }
};

export const listarComprasGastos = async (_req, res) => {
  const [rows] = await pool.query(`
    SELECT
      cg.*,
      p.nombre AS proveedor_nombre,
      p.rubro AS proveedor_rubro,
      p.cliente_id AS proveedor_cliente_id,
      cm.patente AS camion_patente,
      cm.marca_modelo AS camion_marca_modelo,
      COALESCE(pag.total_abonado, 0) AS monto_pagado,
      GREATEST(0, cg.importe_total - COALESCE(pag.total_abonado, 0)) AS saldo_pendiente
    FROM compras_gastos cg
    LEFT JOIN proveedores p ON p.id = cg.proveedor_id
    LEFT JOIN camiones cm ON cm.id = cg.camion_id
    LEFT JOIN (
      SELECT compra_gasto_id, SUM(importe_abonado) AS total_abonado
      FROM orden_pago_items
      WHERE compra_gasto_id IS NOT NULL
      GROUP BY compra_gasto_id
    ) pag ON pag.compra_gasto_id = cg.id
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
    computa_iva,
  } = req.body;

  if (!fecha || !concepto?.trim()) {
    return res.status(400).json({
      error: "fecha y concepto son obligatorios",
    });
  }

  const computaIvaFinal = normalizarComputaIva(computa_iva, 1);
  const total =
    importe_total !== undefined &&
    importe_total !== null &&
    importe_total !== ""
      ? Number(importe_total) || 0
      : Number(
          (
            (Number(importe_neto ?? 0) || 0) + (Number(iva_monto ?? 0) || 0)
          ).toFixed(2),
        );

  const iva =
    computaIvaFinal === 0
      ? 0
      : iva_monto !== undefined && iva_monto !== null && iva_monto !== ""
        ? Number(iva_monto) || 0
        : Number((total - total / 1.21).toFixed(2));

  const neto =
    importe_neto !== undefined && importe_neto !== null && importe_neto !== ""
      ? Number(importe_neto) || 0
      : Number((total - iva).toFixed(2));

  const estadoFinal = ESTADOS_COMPRA_VALIDOS.has(
    String(estado_pago || "").toUpperCase(),
  )
    ? String(estado_pago).toUpperCase()
    : "PENDIENTE";

  const [result] = await pool.query(
    `INSERT INTO compras_gastos
     (proveedor_id, camion_id, fecha, tipo_comprobante, numero_comprobante, concepto, importe_neto, iva_monto, importe_total, estado_pago, computa_iva)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      proveedor_id ? Number(proveedor_id) : null,
      camion_id ? Number(camion_id) : null,
      fecha,
      tipo_comprobante?.trim() || null,
      numero_comprobante?.trim() || null,
      concepto.trim(),
      neto,
      iva,
      total,
      estadoFinal,
      computaIvaFinal,
    ],
  );

  const proveedorNombre = await obtenerNombreProveedor(
    pool,
    proveedor_id ? Number(proveedor_id) : null,
  );

  await registrarAuditoria(pool, {
    usuarioId: req.user?.id,
    tabla: "compras_gastos",
    registroId: result.insertId,
    accion: "CREAR",
    detalle: ["Cargar gasto", proveedorNombre, concepto.trim(), `$${total}`]
      .filter(Boolean)
      .join(" · "),
  });

  const [[creado]] = await pool.query(
    `
    SELECT
      cg.*,
      p.nombre AS proveedor_nombre,
      p.rubro AS proveedor_rubro,
      p.cliente_id AS proveedor_cliente_id,
      cm.patente AS camion_patente,
      cm.marca_modelo AS camion_marca_modelo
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

  const [[compra]] = await pool.query(
    `SELECT cg.concepto, COALESCE(c.nombre, p.nombre) AS proveedor_nombre
     FROM compras_gastos cg
     LEFT JOIN proveedores p ON p.id = cg.proveedor_id
     LEFT JOIN clientes c ON c.id = p.cliente_id
     WHERE cg.id = ?`,
    [id],
  );

  const [result] = await pool.query(
    "UPDATE compras_gastos SET estado_pago = ? WHERE id = ?",
    [estadoNuevo, id],
  );
  if (result.affectedRows === 0) {
    return res.status(404).json({ error: "Comprobante/gasto no encontrado" });
  }

  await registrarAuditoria(pool, {
    usuarioId: req.user?.id,
    tabla: "compras_gastos",
    registroId: Number(id),
    accion: "EDITAR",
    detalle: [
      "Estado gasto",
      compra?.proveedor_nombre,
      compra?.concepto,
      estadoNuevo,
    ]
      .filter(Boolean)
      .join(" · "),
  });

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

  if (rows.length === 0) {
    return res.json([]);
  }

  const ids = rows.map((r) => Number(r.id));
  const ph = ids.map(() => "?").join(",");
  const [items] = await pool.query(
    `
    SELECT
      opi.*,
      s.tipo AS service_tipo,
      s.detalle AS service_detalle,
      s.importe_total AS service_importe_total,
      s.importe_neto AS service_importe_neto,
      s.iva_monto AS service_iva_monto,
      s.computa_iva AS service_computa_iva,
      s.camion_id,
      s.cisterna_id,
      cm.patente AS camion_patente,
      cm.marca_modelo AS camion_marca_modelo,
      COALESCE(ci_dir.patente, ci_cam.patente) AS cisterna_patente,
      COALESCE(ci_dir.marca_modelo, ci_cam.marca_modelo) AS cisterna_marca_modelo,
      cg.concepto AS compra_concepto,
      cg.tipo_comprobante AS compra_tipo_comprobante,
      cg.computa_iva AS compra_computa_iva
    FROM orden_pago_items opi
    LEFT JOIN services s ON s.id = opi.service_id
    LEFT JOIN camiones cm ON cm.id = s.camion_id
    LEFT JOIN cisternas ci_dir ON ci_dir.id = s.cisterna_id
    LEFT JOIN cisternas ci_cam ON ci_cam.camion_id = s.camion_id
    LEFT JOIN compras_gastos cg ON cg.id = opi.compra_gasto_id
    WHERE opi.orden_pago_id IN (${ph})
    ORDER BY opi.id ASC
    `,
    ids,
  );

  const itemsPorOrden = new Map();
  for (const it of items) {
    const k = Number(it.orden_pago_id);
    if (!itemsPorOrden.has(k)) itemsPorOrden.set(k, []);
    itemsPorOrden.get(k).push(it);
  }

  const resultado = rows.map((op) => {
    const opItems = itemsPorOrden.get(Number(op.id)) || [];
    const primerService = opItems.find((i) => i.service_id != null);
    return {
      ...op,
      items: opItems,
      service_id: primerService ? Number(primerService.service_id) : null,
      tipo_concepto: primerService?.service_tipo || null,
      detalle_servicio: primerService?.service_detalle || null,
      camion_patente: primerService?.camion_patente || null,
      camion_marca_modelo: primerService?.camion_marca_modelo || null,
      cisterna_patente: primerService?.cisterna_patente || null,
      cisterna_marca_modelo: primerService?.cisterna_marca_modelo || null,
    };
  });

  res.json(resultado);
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
      proveedor_id || null,
      numero_orden,
      fecha,
      metodo_pago,
      numero_referencia || null,
      importe_total || 0,
      observaciones || null,
    ],
  );

  const proveedorNombre = await obtenerNombreProveedor(
    pool,
    proveedor_id ? Number(proveedor_id) : null,
  );

  await registrarAuditoria(pool, {
    usuarioId: req.user?.id,
    tabla: "ordenes_pago",
    registroId: result.insertId,
    accion: "CREAR",
    detalle: [
      "Orden de pago",
      proveedorNombre || "Gasto administrativo",
      numero_orden || null,
      metodo_pago,
      `$${importe_total || 0}`,
    ]
      .filter(Boolean)
      .join(" · "),
  });

  res.status(201).json({ id: result.insertId });
};

async function intentarActualizarEstadoService(conn, serviceId) {
  try {
    const [[srv]] = await conn.query(
      "SELECT id, importe_total FROM services WHERE id = ?",
      [serviceId],
    );
    if (!srv) return;
    const [[pagos]] = await conn.query(
      `SELECT COALESCE(SUM(importe_abonado), 0) AS total_pagado
       FROM orden_pago_items
       WHERE service_id = ?`,
      [serviceId],
    );
    const totalPagado = Number(pagos?.total_pagado || 0);
    const importeTotal = Number(srv.importe_total || 0);
    const estado =
      totalPagado <= 0.01
        ? "PENDIENTE"
        : totalPagado + 0.01 >= importeTotal
          ? "PAGADO"
          : "PARCIAL";

    await conn.query(
      "UPDATE services SET monto_pagado = ?, estado_pago = ? WHERE id = ?",
      [Number(totalPagado.toFixed(2)), estado, serviceId],
    );
  } catch {
    // Si services no tiene monto_pagado / estado_pago, no interrumpe la OP
  }
}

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
      importe_neto,
      iva_monto,
      computa_iva,
      tipo_iva,
      observaciones,
      items = [],
      crear_compra_administrativa = false,
      concepto_compra,
      consumo_id,
    } = req.body;

    if (!fecha) {
      conn.release();
      return res.status(400).json({ error: "fecha es obligatoria" });
    }

    const totalNum = Number(importe_total || 0);
    if (Number.isNaN(totalNum) || totalNum <= 0) {
      conn.release();
      return res.status(400).json({
        error: "El importe_total debe ser mayor a 0",
      });
    }

    const nroOrdenFinal =
      numero_orden?.trim() ||
      `OP-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    const provIdNum =
      proveedor_id === "" ||
      proveedor_id === undefined ||
      proveedor_id === null ||
      proveedor_id === "OTROS"
        ? null
        : Number(proveedor_id) || null;

    const listaItems = Array.isArray(items) ? items : [];
    const itemsValidos = listaItems.filter(
      (it) =>
        (Number(it.compra_gasto_id) > 0 || Number(it.service_id) > 0) &&
        Number(it.importe_abonado || 0) > 0,
    );

    const esCompraAdmin =
      itemsValidos.length === 0 && (crear_compra_administrativa || !provIdNum);

    const tipoIvaNormalizado = String(tipo_iva || "").toUpperCase();
    const computaIvaFinal =
      tipoIvaNormalizado === "SIN_IVA"
        ? 0
        : tipoIvaNormalizado === "INCLUIDO_21" ||
            tipoIvaNormalizado === "ADICIONAL_21"
          ? 1
          : normalizarComputaIva(computa_iva, 1);

    const totalRedondeado = Number(totalNum.toFixed(2));
    let netoFinal = totalRedondeado;
    let ivaFinal = 0;
    let totalFinalOrden = totalRedondeado;

    if (esCompraAdmin) {
      if (computaIvaFinal === 1) {
        if (tipoIvaNormalizado === "ADICIONAL_21") {
          const baseNeto =
            importe_neto !== undefined &&
            importe_neto !== null &&
            importe_neto !== ""
              ? Number(Number(importe_neto).toFixed(2))
              : Number((totalRedondeado / 1.21).toFixed(2));
          ivaFinal =
            iva_monto !== undefined && iva_monto !== null && iva_monto !== ""
              ? Number(Number(iva_monto).toFixed(2))
              : Number((baseNeto * 0.21).toFixed(2));
          netoFinal = baseNeto;
          totalFinalOrden = Number((netoFinal + ivaFinal).toFixed(2));
        } else {
          netoFinal =
            importe_neto !== undefined &&
            importe_neto !== null &&
            importe_neto !== ""
              ? Number(Number(importe_neto).toFixed(2))
              : Number((totalRedondeado / 1.21).toFixed(2));
          ivaFinal =
            iva_monto !== undefined && iva_monto !== null && iva_monto !== ""
              ? Number(Number(iva_monto).toFixed(2))
              : Number((totalRedondeado - netoFinal).toFixed(2));
          totalFinalOrden = totalRedondeado;
        }
      }
    }

    await conn.beginTransaction();

    for (const item of itemsValidos) {
      const compraId = item.compra_gasto_id
        ? Number(item.compra_gasto_id)
        : null;
      const serviceId = item.service_id ? Number(item.service_id) : null;
      const abonado = Number(Number(item.importe_abonado).toFixed(2));

      if (serviceId) {
        const [[srv]] = await conn.query(
          "SELECT id, importe_total FROM services WHERE id = ? FOR UPDATE",
          [serviceId],
        );
        if (!srv) {
          await conn.rollback();
          return res
            .status(404)
            .json({ error: `Service #${serviceId} no encontrado` });
        }
        const [[pagosSrv]] = await conn.query(
          `SELECT COALESCE(SUM(importe_abonado), 0) AS total_pagado
           FROM orden_pago_items
           WHERE service_id = ?`,
          [serviceId],
        );
        const saldoSrv = Number(
          (
            Number(srv.importe_total || 0) - Number(pagosSrv?.total_pagado || 0)
          ).toFixed(2),
        );
        if (abonado > saldoSrv + 0.01) {
          await conn.rollback();
          return res.status(400).json({
            error: `El pago ($${abonado}) supera el saldo pendiente del service ($${Math.max(0, saldoSrv).toFixed(2)})`,
          });
        }
      }

      if (compraId) {
        const [[compra]] = await conn.query(
          "SELECT id, importe_total FROM compras_gastos WHERE id = ? FOR UPDATE",
          [compraId],
        );
        if (!compra) {
          await conn.rollback();
          return res
            .status(404)
            .json({ error: `Compra/gasto #${compraId} no encontrado` });
        }
        const [[pagosCompra]] = await conn.query(
          `SELECT COALESCE(SUM(importe_abonado), 0) AS total_pagado
           FROM orden_pago_items
           WHERE compra_gasto_id = ?`,
          [compraId],
        );
        const saldoCompra = Number(
          (
            Number(compra.importe_total || 0) -
            Number(pagosCompra?.total_pagado || 0)
          ).toFixed(2),
        );
        if (abonado > saldoCompra + 0.01) {
          await conn.rollback();
          return res.status(400).json({
            error: `El pago ($${abonado}) supera el saldo pendiente del comprobante ($${Math.max(0, saldoCompra).toFixed(2)})`,
          });
        }
      }
    }

    const [resOp] = await conn.query(
      `INSERT INTO ordenes_pago
       (proveedor_id, numero_orden, fecha, metodo_pago, numero_referencia, importe_total, observaciones)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        provIdNum,
        nroOrdenFinal,
        fecha,
        metodo_pago,
        numero_referencia?.trim() || null,
        totalFinalOrden,
        observaciones?.trim() || null,
      ],
    );
    const ordenPagoId = resOp.insertId;

    if (itemsValidos.length > 0) {
      for (const item of itemsValidos) {
        const compraId = item.compra_gasto_id
          ? Number(item.compra_gasto_id)
          : null;
        const serviceId = item.service_id ? Number(item.service_id) : null;
        const abonado = Number(Number(item.importe_abonado).toFixed(2));

        await conn.query(
          `INSERT INTO orden_pago_items (orden_pago_id, compra_gasto_id, service_id, importe_abonado)
           VALUES (?, ?, ?, ?)`,
          [ordenPagoId, compraId, serviceId, abonado],
        );

        if (compraId) {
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
              totalPagado + 0.01 >= totalCompra
                ? "PAGADA"
                : totalPagado > 0.01
                  ? "PAGADA_PARCIAL"
                  : "PENDIENTE";

            await conn.query(
              "UPDATE compras_gastos SET estado_pago = ? WHERE id = ?",
              [nuevoEstado, compraId],
            );
          }
        }

        if (serviceId) {
          await intentarActualizarEstadoService(conn, serviceId);
        }
      }
    } else if (esCompraAdmin) {
      const conceptoFinal =
        concepto_compra?.trim() ||
        observaciones?.trim() ||
        "Compra / gasto administrativo";

      const [resCompra] = await conn.query(
        `INSERT INTO compras_gastos
         (proveedor_id, camion_id, fecha, tipo_comprobante, numero_comprobante, concepto, importe_neto, iva_monto, importe_total, estado_pago, computa_iva)
         VALUES (?, NULL, ?, 'GASTO_ADMIN', ?, ?, ?, ?, ?, 'PAGADA', ?)`,
        [
          provIdNum,
          fecha,
          numero_referencia?.trim() || null,
          conceptoFinal,
          netoFinal,
          ivaFinal,
          totalFinalOrden,
          computaIvaFinal,
        ],
      );

      await conn.query(
        `INSERT INTO orden_pago_items (orden_pago_id, compra_gasto_id, service_id, importe_abonado)
         VALUES (?, ?, NULL, ?)`,
        [ordenPagoId, resCompra.insertId, totalFinalOrden],
      );
    }

    if (consumo_id) {
      await conn.query(
        "UPDATE consumos_combustible SET pagado = 1 WHERE id = ?",
        [Number(consumo_id)],
      );
    }

    const proveedorNombre =
      (await obtenerNombreProveedor(conn, provIdNum)) || "Gasto administrativo";

    await registrarAuditoria(conn, {
      usuarioId: req.user?.id,
      tabla: "ordenes_pago",
      registroId: ordenPagoId,
      accion: "CREAR",
      detalle: [
        "Pagar cuenta proveedor",
        proveedorNombre,
        nroOrdenFinal,
        metodo_pago,
        `$${totalFinalOrden}`,
        itemsValidos.length > 0
          ? `${itemsValidos.length} comprobante(s)`
          : concepto_compra?.trim() || null,
      ]
        .filter(Boolean)
        .join(" · "),
    });

    await conn.commit();

    res.status(201).json({
      ok: true,
      id: ordenPagoId,
      numero_orden: nroOrdenFinal,
      importe_neto: netoFinal,
      iva_monto: ivaFinal,
      importe_total: totalFinalOrden,
    });
  } catch (err) {
    await conn.rollback();
    console.error("[registrarOrdenPagoCompleta]", err);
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
      prefactura_ids,
      viaje_ids,
      consumo_ids,
      pagos,
      metodo_pago,
      tipo_pago,
      numero_cheque,
      numero_comprobante,
      fecha_vencimiento,
      observaciones = "",
    } = req.body;

    const fechaCierreFinal =
      fecha_cierre ||
      req.body.periodo_hasta ||
      new Date().toISOString().slice(0, 10);

    if (!clienteId || !fechaCierreFinal) {
      conn.release();
      return res.status(400).json({
        error: "cliente_id y fecha_cierre son obligatorios",
      });
    }

    const [[cliente]] = await conn.query(
      "SELECT id, nombre FROM clientes WHERE id = ?",
      [clienteId],
    );
    if (!cliente) {
      conn.release();
      return res.status(404).json({ error: "Cliente no encontrado" });
    }

    await conn.beginTransaction();

    let prefacturasPendientes = [];
    if (Array.isArray(prefactura_ids) && prefactura_ids.length > 0) {
      const ids = prefactura_ids.map(Number).filter(Boolean);
      const ph = ids.map(() => "?").join(",");
      const [rows] = await conn.query(
        `
        SELECT id, COALESCE(importe_total, importe_neto, 0) AS importe_total
        FROM prefacturas
        WHERE cliente_id = ?
          AND COALESCE(estado_cobro, 'PENDIENTE') <> 'COBRADA'
          AND id IN (${ph})
        `,
        [clienteId, ...ids],
      );
      prefacturasPendientes = rows;
    } else {
      const [rows] = await conn.query(
        `
        SELECT id, COALESCE(importe_total, importe_neto, 0) AS importe_total
        FROM prefacturas
        WHERE cliente_id = ?
          AND COALESCE(estado_cobro, 'PENDIENTE') <> 'COBRADA'
          AND fecha_emision <= ?
        `,
        [clienteId, fechaCierreFinal],
      );
      prefacturasPendientes = rows;
    }

    let viajesPendientes = [];
    if (Array.isArray(viaje_ids) && viaje_ids.length > 0) {
      const ids = viaje_ids.map(Number).filter(Boolean);
      const ph = ids.map(() => "?").join(",");
      const [rows] = await conn.query(
        `
        SELECT
          v.id,
          COALESCE(SUM(COALESCE(p.importe_total, pv.importe, 0)), 0) AS importe
        FROM viajes v
        LEFT JOIN prefactura_viajes pv ON pv.viaje_id = v.id
        LEFT JOIN prefacturas p ON p.id = pv.prefactura_id
        WHERE v.cliente_id = ?
          AND COALESCE(v.saldado, 0) = 0
          AND v.id IN (${ph})
        GROUP BY v.id
        `,
        [clienteId, ...ids],
      );
      viajesPendientes = rows;
    } else {
      const [rows] = await conn.query(
        `
        SELECT
          v.id,
          COALESCE(SUM(COALESCE(p.importe_total, pv.importe, 0)), 0) AS importe
        FROM viajes v
        LEFT JOIN prefactura_viajes pv ON pv.viaje_id = v.id
        LEFT JOIN prefacturas p ON p.id = pv.prefactura_id
        WHERE v.cliente_id = ?
          AND COALESCE(v.saldado, 0) = 0
          AND v.fecha_inicio_viaje <= ?
        GROUP BY v.id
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
          AND COALESCE(cc.pagado, 0) = 0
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
          AND COALESCE(cc.pagado, 0) = 0
          AND cc.fecha <= ?
        `,
        [clienteId, clienteId, clienteId, fechaCierreFinal],
      );
      consumosPendientes = rows;
    }

    if (
      prefacturasPendientes.length === 0 &&
      viajesPendientes.length === 0 &&
      consumosPendientes.length === 0
    ) {
      await conn.rollback();
      return res.status(400).json({
        error:
          "No hay prefacturas, viajes ni combustibles sin saldar hasta esa fecha",
      });
    }

    const totalPrefacturas = Number(
      prefacturasPendientes
        .reduce((acc, pf) => acc + Number(pf.importe_total || 0), 0)
        .toFixed(2),
    );
    const totalViajes =
      totalPrefacturas > 0
        ? totalPrefacturas
        : Number(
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

    let pagosNormalizados = [];
    if (Array.isArray(pagos) && pagos.length > 0) {
      pagosNormalizados = pagos
        .map((p) => ({
          tipo_pago: normalizarTipoPagoCobro(p.tipo_pago),
          importe: Number(Number(p.importe || 0).toFixed(2)),
          numero_comprobante: p.numero_comprobante
            ? String(p.numero_comprobante).trim()
            : null,
          fecha_vencimiento: p.fecha_vencimiento || null,
        }))
        .filter((p) => p.importe > 0);
    } else {
      const importeFallback = Math.max(0, saldoNeto);
      if (importeFallback > 0) {
        pagosNormalizados = [
          {
            tipo_pago: normalizarTipoPagoCobro(metodo_pago || tipo_pago),
            importe: importeFallback,
            numero_comprobante:
              String(numero_cheque || numero_comprobante || "").trim() || null,
            fecha_vencimiento: fecha_vencimiento || null,
          },
        ];
      }
    }

    // 1. Marcar viajes como saldados y reunir prefacturas asociadas
    const prefacturaIdsSet = new Set(
      prefacturasPendientes.map((pf) => Number(pf.id)).filter(Boolean),
    );

    if (viajesPendientes.length > 0) {
      const viajeIdsNum = viajesPendientes.map((v) => Number(v.id));
      const phViajes = viajeIdsNum.map(() => "?").join(",");

      const [pfLinks] = await conn.query(
        `SELECT DISTINCT prefactura_id
         FROM prefactura_viajes
         WHERE viaje_id IN (${phViajes}) AND prefactura_id IS NOT NULL`,
        viajeIdsNum,
      );
      for (const r of pfLinks) {
        if (r.prefactura_id) prefacturaIdsSet.add(Number(r.prefactura_id));
      }

      await conn.query(
        `UPDATE viajes SET saldado = 1 WHERE id IN (${phViajes})`,
        viajeIdsNum,
      );
    }

    const prefacturaIdsActualizadas = Array.from(prefacturaIdsSet);
    if (prefacturaIdsActualizadas.length > 0) {
      const phPf = prefacturaIdsActualizadas.map(() => "?").join(",");
      await conn.query(
        `UPDATE prefacturas
         SET estado = 'COBRADA', estado_cobro = 'COBRADA', fecha_cobro = COALESCE(fecha_cobro, ?)
         WHERE id IN (${phPf})`,
        [fechaCierreFinal, ...prefacturaIdsActualizadas],
      );
    }

    // 2. Marcar consumos/cargas compensados como pagados
    if (consumosPendientes.length > 0) {
      const idsCons = consumosPendientes.map((c) => Number(c.id));
      const phCons = idsCons.map(() => "?").join(",");
      await conn.query(
        `UPDATE consumos_combustible SET pagado = 1 WHERE id IN (${phCons})`,
        idsCons,
      );
    }

    // 3. Insertar un registro en cobros_clientes por cada pago/cheque con el mismo prefactura_id
    const cobroIds = [];
    const prefacturaRef =
      prefacturaIdsActualizadas.length > 0
        ? prefacturaIdsActualizadas[0]
        : null;

    for (const pago of pagosNormalizados) {
      const obsPago = [
        `Saldado al ${fechaCierreFinal}`,
        prefacturaIdsActualizadas.length > 1
          ? `Prefacturas: ${prefacturaIdsActualizadas.join(", ")}`
          : null,
        pago.tipo_pago,
        pago.numero_comprobante ? `Comp. ${pago.numero_comprobante}` : null,
        observaciones?.trim() || null,
      ]
        .filter(Boolean)
        .join(" · ")
        .slice(0, 255);

      const [resCobro] = await conn.query(
        `
        INSERT INTO cobros_clientes (
          cliente_id,
          prefactura_id,
          fecha,
          tipo_pago,
          numero_comprobante,
          fecha_vencimiento,
          importe,
          observaciones
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          clienteId,
          prefacturaRef,
          fechaCierreFinal,
          pago.tipo_pago,
          pago.numero_comprobante,
          pago.fecha_vencimiento,
          pago.importe,
          obsPago,
        ],
      );
      cobroIds.push(resCobro.insertId);
    }

    const totalCobrado = Number(
      pagosNormalizados.reduce((acc, p) => acc + p.importe, 0).toFixed(2),
    );

    await registrarAuditoria(conn, {
      usuarioId: req.user?.id,
      tabla: "saldado_clientes",
      registroId: cobroIds[0] || clienteId,
      accion: "CREAR",
      detalle: [
        "Saldar cuenta",
        cliente.nombre,
        `${pagosNormalizados.length} pago(s)`,
        `${prefacturaIdsActualizadas.length} prefactura(s) cobrada(s)`,
        consumosPendientes.length > 0
          ? `${consumosPendientes.length} carga(s) gasoil`
          : null,
        `Cobro $${totalCobrado}`,
      ]
        .filter(Boolean)
        .join(" · "),
    });

    await conn.commit();

    res.status(201).json({
      ok: true,
      cobro_ids: cobroIds,
      prefactura_id: prefacturaRef,
      prefacturas_cobradas: prefacturaIdsActualizadas,
      fecha_cierre: fechaCierreFinal,
      viajes_saldados: viajesPendientes.length,
      consumos_pagados: consumosPendientes.length,
      total_viajes: totalViajes,
      total_cargas: totalCargas,
      saldo_neto: saldoNeto,
      importe_cobrado: totalCobrado,
    });
  } catch (err) {
    await conn.rollback();
    console.error("[saldarCuentaCliente]", err);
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
          .reduce((acc, v) => acc + Number(v.importe_saldado ?? 0), 0)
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
        importe_neto: Number(pf.importe_neto ?? saldoNeto),
        iva_monto: Number(pf.iva_monto ?? 0),
        importe_total: Number(pf.importe_total ?? saldoNeto),
        numero_factura_arca: pf.numero_factura_arca || null,
        estado: pf.estado,
        observaciones: pf.observaciones,
        viajes: viajesLista,
        consumos: consumosLista,
      };
    });

    res.json(resultado);
  } catch (err) {
    console.error("[listarSaldadosCliente]", err);
    res
      .status(500)
      .json({ error: err.message || "Error al listar saldados del cliente" });
  }
};

export const actualizarObservacionOrdenPago = async (req, res) => {
  try {
    const { id } = req.params;
    const observaciones = req.body?.observaciones?.trim() || null;

    const [[op]] = await pool.query(
      `SELECT op.numero_orden, COALESCE(c.nombre, p.nombre) AS proveedor_nombre
       FROM ordenes_pago op
       LEFT JOIN proveedores p ON p.id = op.proveedor_id
       LEFT JOIN clientes c ON c.id = p.cliente_id
       WHERE op.id = ?`,
      [id],
    );

    const [result] = await pool.query(
      "UPDATE ordenes_pago SET observaciones = ? WHERE id = ?",
      [observaciones, id],
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Orden de pago no encontrada" });
    }

    await registrarAuditoria(pool, {
      usuarioId: req.user?.id,
      tabla: "ordenes_pago",
      registroId: Number(id),
      accion: "EDITAR",
      detalle: [
        "Observación orden de pago",
        op?.proveedor_nombre,
        op?.numero_orden,
      ]
        .filter(Boolean)
        .join(" · "),
    });

    res.json({ id: Number(id), observaciones });
  } catch (err) {
    console.error("[actualizarObservacionOrdenPago]", err);
    res
      .status(500)
      .json({ error: err.message || "Error al actualizar observación" });
  }
};
