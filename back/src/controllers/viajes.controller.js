import pool from "../config/db.js";

export const listarViajes = async (_req, res) => {
  const [rows] = await pool.query(
    "SELECT * FROM viajes ORDER BY fecha_inicio_viaje DESC, id DESC",
  );
  res.json(rows);
};

export const obtenerViajeDetalle = async (req, res) => {
  const { id } = req.params;
  const [[viaje]] = await pool.query("SELECT * FROM viajes WHERE id = ?", [id]);
  if (!viaje) return res.status(404).json({ error: "Viaje no encontrado" });

  const [recorrido] = await pool.query(
    "SELECT * FROM viaje_recorrido WHERE viaje_id = ? ORDER BY orden ASC, id ASC",
    [id],
  );
  const [cargas] = await pool.query(
    "SELECT * FROM viaje_cargas WHERE viaje_id = ?",
    [id],
  );

  res.json({ ...viaje, recorrido, cargas });
};

export const crearViaje = async (req, res) => {
  const {
    fecha_inicio_viaje,
    fecha_fin_viaje,
    cliente_id,
    camion_id,
    chofer_id,
    numero_orden,
    cuenta,
    cot,
    kilometros_totales,
    estado,
    observaciones,
  } = req.body;
  const [result] = await pool.query(
    `INSERT INTO viajes
     (fecha_inicio_viaje, fecha_fin_viaje, cliente_id, camion_id, chofer_id, numero_orden, cuenta, cot, kilometros_totales, estado, observaciones)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      fecha_inicio_viaje,
      fecha_fin_viaje || null,
      cliente_id || null,
      camion_id,
      chofer_id,
      numero_orden || null,
      cuenta || null,
      cot || null,
      kilometros_totales || 0,
      estado || "PROGRAMADO",
      observaciones || null,
    ],
  );
  res.status(201).json({ id: result.insertId });
};

export const actualizarEstadoViaje = async (req, res) => {
  const { id } = req.params;
  const { estado, fecha_fin_viaje } = req.body;
  await pool.query(
    "UPDATE viajes SET estado = ?, fecha_fin_viaje = COALESCE(?, fecha_fin_viaje) WHERE id = ?",
    [estado, fecha_fin_viaje || null, id],
  );
  res.json({ ok: true });
};

export const agregarParadaViaje = async (req, res) => {
  const { id } = req.params;
  const {
    ubicacion_id,
    cliente_id,
    orden,
    tipo_parada,
    numero_remito,
    observaciones,
  } = req.body;
  const [result] = await pool.query(
    `INSERT INTO viaje_recorrido
     (viaje_id, ubicacion_id, cliente_id, orden, tipo_parada, numero_remito, observaciones)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      ubicacion_id,
      cliente_id || null,
      orden || 1,
      tipo_parada || "DESCARGA",
      numero_remito || null,
      observaciones || null,
    ],
  );
  res.status(201).json({ id: result.insertId });
};

export const agregarCargaViaje = async (req, res) => {
  const { id } = req.params;
  const { viaje_recorrido_id, producto, litros, compartimento } = req.body;
  const [result] = await pool.query(
    "INSERT INTO viaje_cargas (viaje_id, viaje_recorrido_id, producto, litros, compartimento) VALUES (?, ?, ?, ?, ?)",
    [id, viaje_recorrido_id || null, producto, litros, compartimento || null],
  );
  res.status(201).json({ id: result.insertId });
};
