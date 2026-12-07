import pool from "../config/db.js";

export const listarPrefacturas = async (_req, res) => {
  const [rows] = await pool.query(
    "SELECT * FROM prefacturas ORDER BY fecha_emision DESC",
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
    "SELECT * FROM cobros_clientes ORDER BY fecha DESC",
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
  const [rows] = await pool.query(
    "SELECT * FROM compras_gastos ORDER BY fecha DESC",
  );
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
  const [result] = await pool.query(
    `INSERT INTO compras_gastos
     (proveedor_id, camion_id, fecha, tipo_comprobante, numero_comprobante, concepto, importe_neto, iva_monto, importe_total, estado_pago)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      proveedor_id,
      camion_id || null,
      fecha,
      tipo_comprobante || null,
      numero_comprobante || null,
      concepto,
      importe_neto || 0,
      iva_monto || 0,
      importe_total || 0,
      estado_pago || "PENDIENTE",
    ],
  );
  res.status(201).json({ id: result.insertId });
};

export const listarOrdenesPago = async (_req, res) => {
  const [rows] = await pool.query(
    "SELECT * FROM ordenes_pago ORDER BY fecha DESC",
  );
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
