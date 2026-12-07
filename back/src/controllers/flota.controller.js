import pool from "../config/db.js";

export const listarCamiones = async (_req, res) => {
  const [rows] = await pool.query(
    "SELECT * FROM camiones WHERE activo = 1 ORDER BY patente",
  );
  res.json(rows);
};

export const crearCamion = async (req, res) => {
  const {
    patente,
    marca_modelo,
    anio,
    kilometros_actuales,
    vencimiento_vtv,
    vencimiento_seguro,
    vencimiento_habilitacion,
  } = req.body;
  const [result] = await pool.query(
    `INSERT INTO camiones
     (patente, marca_modelo, anio, kilometros_actuales, vencimiento_vtv, vencimiento_seguro, vencimiento_habilitacion)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      patente,
      marca_modelo || null,
      anio || null,
      kilometros_actuales || 0,
      vencimiento_vtv || null,
      vencimiento_seguro || null,
      vencimiento_habilitacion || null,
    ],
  );
  res.status(201).json({ id: result.insertId, patente });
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
  const [rows] = await pool.query("SELECT * FROM services ORDER BY fecha DESC");
  res.json(rows);
};

export const crearService = async (req, res) => {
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
  const [result] = await pool.query(
    `INSERT INTO services
     (camion_id, proveedor_id, fecha, tipo, kilometros, proximo_service_km, detalle, costo, observaciones)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      camion_id,
      proveedor_id || null,
      fecha,
      tipo,
      kilometros || null,
      proximo_service_km || null,
      detalle,
      costo || 0,
      observaciones || null,
    ],
  );
  res.status(201).json({ id: result.insertId });
};

export const listarConsumos = async (_req, res) => {
  const [rows] = await pool.query(
    "SELECT * FROM consumos_combustible ORDER BY fecha DESC",
  );
  res.json(rows);
};

export const crearConsumo = async (req, res) => {
  const {
    camion_id,
    chofer_id,
    ubicacion_id,
    cliente_id,
    fecha,
    numero_remito,
    litros,
    importe,
    kilometros,
    observaciones,
  } = req.body;
  const [result] = await pool.query(
    `INSERT INTO consumos_combustible
     (camion_id, chofer_id, ubicacion_id, cliente_id, fecha, numero_remito, litros, importe, kilometros, observaciones)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      camion_id,
      chofer_id || null,
      ubicacion_id || null,
      cliente_id || null,
      fecha,
      numero_remito || null,
      litros,
      importe,
      kilometros || null,
      observaciones || null,
    ],
  );
  res.status(201).json({ id: result.insertId });
};
