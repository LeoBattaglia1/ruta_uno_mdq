import pool from "../config/db.js";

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

  const [[creada]] = await pool.query(
    "SELECT * FROM ubicaciones WHERE id = ?",
    [result.insertId],
  );

  res.status(201).json(creada);
};

export const listarClientes = async (_req, res) => {
  const [rows] = await pool.query(
    "SELECT * FROM clientes WHERE activo = 1 ORDER BY nombre",
  );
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
  res.status(201).json({ id: result.insertId });
};

export const listarProveedores = async (_req, res) => {
  const [rows] = await pool.query(
    "SELECT * FROM proveedores WHERE activo = 1 ORDER BY nombre",
  );
  res.json(rows);
};

export const crearProveedor = async (req, res) => {
  const { nombre, razon_social, cuit, rubro, telefono, mail } = req.body;
  const [result] = await pool.query(
    "INSERT INTO proveedores (nombre, razon_social, cuit, rubro, telefono, mail) VALUES (?, ?, ?, ?, ?, ?)",
    [
      nombre,
      razon_social || null,
      cuit || null,
      rubro || "OTRO",
      telefono || null,
      mail || null,
    ],
  );
  res.status(201).json({ id: result.insertId, nombre });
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

  const [result] = await pool.query(
    "UPDATE ubicaciones SET activo = ? WHERE id = ?",
    [valorActivo, id],
  );

  if (result.affectedRows === 0) {
    return res.status(404).json({ error: "Ubicación no encontrada" });
  }

  res.json({ id: Number(id), activo: valorActivo });
};

export const eliminarUbicacion = async (req, res) => {
  const { id } = req.params;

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

  res.json({ ok: true, id: Number(id) });
};

export const cambiarEstadoCliente = async (req, res) => {
  const { id } = req.params;
  const { activo } = req.body;
  const valorActivo = activo ? 1 : 0;

  const [result] = await pool.query(
    "UPDATE clientes SET activo = ? WHERE id = ?",
    [valorActivo, id],
  );

  if (result.affectedRows === 0) {
    return res.status(404).json({ error: "Cliente no encontrado" });
  }

  res.json({ id: Number(id), activo: valorActivo });
};

const TIPOS_COBRO_VALIDOS = new Set(["KILOMETRO", "LITRO", "METRO_CUBICO"]);

export const crearCliente = async (req, res) => {
  const { nombre, razon_social, cuit, telefono, mail, tipo_cobro } = req.body;

  const nombreFinal = nombre?.trim() || razon_social?.trim();
  const razonFinal = razon_social?.trim() || nombre?.trim();
  const tipoCobroFinal = TIPOS_COBRO_VALIDOS.has(
    String(tipo_cobro || "").toUpperCase(),
  )
    ? String(tipo_cobro).toUpperCase()
    : "KILOMETRO";

  const [result] = await pool.query(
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

  const [[creado]] = await pool.query("SELECT * FROM clientes WHERE id = ?", [
    result.insertId,
  ]);

  res.status(201).json(creado);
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

  const [result] = await pool.query(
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
    return res.status(404).json({ error: "Cliente no encontrado" });
  }

  const [[actualizado]] = await pool.query(
    "SELECT * FROM clientes WHERE id = ?",
    [id],
  );

  res.json(actualizado);
};
