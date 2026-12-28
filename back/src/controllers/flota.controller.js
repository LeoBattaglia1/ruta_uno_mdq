import pool from "../config/db.js";
import { registrarAuditoria } from "./auth.controller.js";

const CAMPO_VENCIMIENTO_POR_TIPO = {
  VTV: "vencimiento_vtv",
  SEGURO: "vencimiento_seguro",
  HABILITACION: "vencimiento_habilitacion",
};

const METODOS_PAGO_OP = new Set(["TRANSFERENCIA", "ECHEQ", "EFECTIVO"]);

function normalizarPagado(body, fallback = 0) {
  if (
    body?.pagado !== undefined &&
    body?.pagado !== null &&
    body?.pagado !== ""
  ) {
    return Number(body.pagado) ? 1 : 0;
  }
  if (body?.es_otra_estacion) return 1;
  if (String(body?.estado_pago || "").toUpperCase() === "PAGADA") return 1;
  return Number(fallback) ? 1 : 0;
}

function normalizarComputaIva(valor, fallback = 1) {
  if (valor === undefined || valor === null || valor === "") return fallback;
  if (valor === false || valor === "false") return 0;
  if (valor === true || valor === "true") return 1;
  return Number(valor) ? 1 : 0;
}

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

async function resolverProveedorIdLibre(
  conn,
  provId,
  provLibre,
  tipoNorm = "SERVICE",
) {
  let provIdNum = provId ? Number(provId) : null;
  let proveedorCreado = null;
  const provLibreInput = String(provLibre || "").trim();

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

  return { provIdNum, proveedorCreado, provLibreInput };
}

export const listarCamiones = async (req, res) => {
  try {
    const incluirInactivos = req.query.incluirInactivos === "1";
    const whereSql = incluirInactivos ? "" : "WHERE activo = 1";

    const [rows] = await pool.query(
      `SELECT * FROM camiones ${whereSql} ORDER BY COALESCE(marca_modelo, patente), patente`,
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

    const patenteFinal = String(patente).trim().toUpperCase();

    const [result] = await pool.query(
      `INSERT INTO camiones
       (patente, marca_modelo, anio, kilometros_actuales, vencimiento_vtv, vencimiento_seguro, vencimiento_habilitacion, activo)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        patenteFinal,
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

    await registrarAuditoria(pool, {
      usuarioId: req.user?.id,
      tabla: "camiones",
      registroId: result.insertId,
      accion: "CREAR",
      detalle: ["Crear camión", patenteFinal, marca_modelo?.trim()]
        .filter(Boolean)
        .join(" · "),
    });

    const [[creado]] = await pool.query("SELECT * FROM camiones WHERE id = ?", [
      result.insertId,
    ]);
    res.status(201).json(creado);
  } catch (err) {
    if (err?.code === "ER_DUP_ENTRY") {
      return res
        .status(409)
        .json({ error: "Ya existe un camión con esa patente" });
    }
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

    const modeloFinal =
      marca_modelo !== undefined
        ? marca_modelo?.trim() || null
        : existente.marca_modelo;

    await registrarAuditoria(pool, {
      usuarioId: req.user?.id,
      tabla: "camiones",
      registroId: Number(id),
      accion: "EDITAR",
      detalle: ["Editar camión", patenteFinal, modeloFinal]
        .filter(Boolean)
        .join(" · "),
    });

    const [[actualizado]] = await pool.query(
      "SELECT * FROM camiones WHERE id = ?",
      [id],
    );
    res.json(actualizado);
  } catch (err) {
    if (err?.code === "ER_DUP_ENTRY") {
      return res
        .status(409)
        .json({ error: "Ya existe un camión con esa patente" });
    }
    console.error("[actualizarCamion]", err);
    res
      .status(500)
      .json({ error: err.message || "Error al actualizar camión" });
  }
};

export const renovarVencimientoCamion = async (req, res) => {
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
    computa_iva,
  } = req.body;

  const tipoNorm = String(tipo || "")
    .trim()
    .toUpperCase();
  const columnaVenc = CAMPO_VENCIMIENTO_POR_TIPO[tipoNorm];

  if (!columnaVenc) {
    return res.status(400).json({
      error: "Tipo de vencimiento inválido (VTV, SEGURO o HABILITACION)",
    });
  }
  if (!nueva_fecha) {
    return res.status(400).json({ error: "La nueva fecha es obligatoria" });
  }

  const importeNum = importe !== "" && importe != null ? Number(importe) : 0;
  if (Number.isNaN(importeNum) || importeNum < 0) {
    return res.status(400).json({ error: "Importe inválido" });
  }

  const conn = await pool.getConnection();
  let enTransaccion = false;
  try {
    const [[camion]] = await conn.query("SELECT * FROM camiones WHERE id = ?", [
      id,
    ]);
    if (!camion) {
      return res.status(404).json({ error: "Camión no encontrado" });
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
    enTransaccion = true;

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

      const computaIvaFinal = normalizarComputaIva(computa_iva, 0);

      const [cgRes] = await conn.query(
        `INSERT INTO compras_gastos
         (proveedor_id, camion_id, fecha, tipo_comprobante, concepto, importe_neto, iva_monto, importe_total, estado_pago, computa_iva)
         VALUES (?, ?, ?, ?, ?, ?, 0.00, ?, 'PAGADA', ?)`,
        [
          proveedorIdFinal,
          Number(id),
          fechaPagoFinal,
          tipoNorm,
          concepto,
          importeNum,
          importeNum,
          computaIvaFinal,
        ],
      );
      compraGastoId = cgRes.insertId;

      const numeroOrden = `OP-REN-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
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
      } catch (errItem) {
        if (errItem?.code !== "ER_NO_SUCH_TABLE") {
          throw errItem;
        }
      }
    }

    await registrarAuditoria(conn, {
      usuarioId: req.user?.id,
      tabla: "camiones",
      registroId: Number(id),
      accion: "EDITAR",
      detalle: [
        `Renovar ${tipoNorm}`,
        camion.patente,
        `Hasta ${nueva_fecha}`,
        importeNum > 0 ? `$${importeNum}` : null,
      ]
        .filter(Boolean)
        .join(" · "),
    });

    await conn.commit();
    enTransaccion = false;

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
    if (enTransaccion) await conn.rollback();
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

  const nombreCompleto = [apellido?.trim(), nombre?.trim()]
    .filter(Boolean)
    .join(", ");

  await registrarAuditoria(pool, {
    usuarioId: req.user?.id,
    tabla: "choferes",
    registroId: result.insertId,
    accion: "CREAR",
    detalle: ["Crear chofer", nombreCompleto].filter(Boolean).join(" · "),
  });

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

  const [[ch]] = await pool.query(
    "SELECT TRIM(CONCAT(COALESCE(apellido, ''), ' ', COALESCE(nombre, ''))) AS nombre_completo FROM choferes WHERE id = ?",
    [chofer_id],
  );

  await registrarAuditoria(pool, {
    usuarioId: req.user?.id,
    tabla: "chofer_novedades",
    registroId: result.insertId,
    accion: "CREAR",
    detalle: ["Novedad chofer", ch?.nombre_completo, tipo, `$${monto || 0}`]
      .filter(Boolean)
      .join(" · "),
  });

  res.status(201).json({ id: result.insertId });
};

const SELECT_SERVICE_BASE = `
  SELECT
    s.id,
    s.camion_id,
    s.proveedor_id,
    s.fecha,
    s.tipo,
    s.kilometros,
    s.proximo_service_km,
    s.detalle,
    s.importe_neto,
    s.iva_monto,
    s.importe_total,
    s.computa_iva,
    s.observaciones,
    COALESCE(c_prov.nombre, p.nombre) AS proveedor_nombre,
    p.rubro AS proveedor_rubro,
    cm.patente AS camion_patente,
    cm.marca_modelo AS camion_marca_modelo
  FROM services s
  LEFT JOIN proveedores p ON p.id = s.proveedor_id
  LEFT JOIN clientes c_prov ON c_prov.id = p.cliente_id
  LEFT JOIN camiones cm ON cm.id = s.camion_id
`;

export const listarServices = async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `${SELECT_SERVICE_BASE} ORDER BY s.fecha DESC, s.id DESC`,
    );
    res.json(rows);
  } catch (err) {
    console.error("[listarServices]", err);
    res.status(500).json({ error: err.message || "Error al listar services" });
  }
};

export const crearService = async (req, res) => {
  const {
    camion_id,
    proveedor_id,
    proveedor_nombre_libre,
    fecha,
    tipo,
    kilometros,
    proximo_service_km,
    detalle,
    importe_neto,
    iva_monto,
    importe_total,
    costo,
    computa_iva,
    observaciones,
  } = req.body;

  if (!camion_id || !fecha || !tipo || !String(detalle || "").trim()) {
    return res
      .status(400)
      .json({ error: "Completá camión, fecha, tipo y detalle" });
  }

  const rawTotal =
    importe_total !== undefined && importe_total !== "" && importe_total != null
      ? importe_total
      : costo;
  const totalNum = rawTotal !== "" && rawTotal != null ? Number(rawTotal) : 0;
  if (Number.isNaN(totalNum) || totalNum < 0) {
    return res.status(400).json({ error: "Importe inválido" });
  }

  const computaIvaFinal = normalizarComputaIva(computa_iva, 1);
  const ivaNum =
    computaIvaFinal === 0
      ? 0
      : iva_monto !== undefined && iva_monto !== "" && iva_monto != null
        ? Number(iva_monto) || 0
        : Number((totalNum - totalNum / 1.21).toFixed(2));
  const netoNum =
    importe_neto !== undefined && importe_neto !== "" && importe_neto != null
      ? Number(importe_neto) || 0
      : Number((totalNum - ivaNum).toFixed(2));

  const kmNum =
    kilometros !== "" && kilometros != null ? Number(kilometros) : null;
  const proxKmNum =
    proximo_service_km !== "" && proximo_service_km != null
      ? Number(proximo_service_km)
      : null;

  if (kmNum != null && proxKmNum != null && proxKmNum < kmNum) {
    return res.status(400).json({
      error:
        "El próximo service (KM) no puede ser menor que los kilómetros del service.",
    });
  }

  const tipoNorm = String(tipo || "")
    .trim()
    .toUpperCase();

  const conn = await pool.getConnection();
  let enTransaccion = false;
  try {
    await conn.beginTransaction();
    enTransaccion = true;

    const { provIdNum, proveedorCreado, provLibreInput } =
      await resolverProveedorIdLibre(
        conn,
        proveedor_id,
        proveedor_nombre_libre,
        tipoNorm,
      );

    const detalleLimpio = String(detalle).trim();
    const obsLimpia = observaciones?.trim() || null;

    const [result] = await conn.query(
      `INSERT INTO services
       (camion_id, proveedor_id, fecha, tipo, kilometros, proximo_service_km, detalle, importe_neto, iva_monto, importe_total, computa_iva, observaciones)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(camion_id),
        provIdNum,
        fecha,
        tipoNorm,
        kmNum,
        proxKmNum,
        detalleLimpio,
        netoNum,
        ivaNum,
        totalNum,
        computaIvaFinal,
        obsLimpia,
      ],
    );
    const insertId = result.insertId;

    const [[cm]] = await conn.query(
      "SELECT patente FROM camiones WHERE id = ?",
      [Number(camion_id)],
    );

    await registrarAuditoria(conn, {
      usuarioId: req.user?.id,
      tabla: "services",
      registroId: insertId,
      accion: "CREAR",
      detalle: [
        "Service",
        cm?.patente ? `Camión ${cm.patente}` : null,
        tipoNorm,
        detalleLimpio,
        `$${totalNum}`,
      ]
        .filter(Boolean)
        .join(" · "),
    });

    await conn.commit();
    enTransaccion = false;

    const [[creado]] = await conn.query(
      `${SELECT_SERVICE_BASE} WHERE s.id = ?`,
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
    if (enTransaccion) await conn.rollback();
    console.error("[crearService]", err);
    res.status(500).json({ error: err.message || "Error al crear service" });
  } finally {
    conn.release();
  }
};

export const actualizarService = async (req, res) => {
  const { id } = req.params;
  const {
    camion_id,
    proveedor_id,
    proveedor_nombre_libre,
    fecha,
    tipo,
    kilometros,
    proximo_service_km,
    detalle,
    importe_neto,
    iva_monto,
    importe_total,
    costo,
    computa_iva,
    observaciones,
  } = req.body;

  const rawTotal =
    importe_total !== undefined && importe_total !== "" && importe_total != null
      ? importe_total
      : costo;
  const totalNum =
    rawTotal !== undefined && rawTotal !== "" && rawTotal != null
      ? Number(rawTotal)
      : null;
  if (totalNum !== null && (Number.isNaN(totalNum) || totalNum < 0)) {
    return res.status(400).json({ error: "Importe inválido" });
  }

  const conn = await pool.getConnection();
  let enTransaccion = false;
  try {
    const [[existente]] = await conn.query(
      "SELECT * FROM services WHERE id = ?",
      [id],
    );
    if (!existente) {
      return res
        .status(404)
        .json({ error: "Registro de service no encontrado" });
    }

    const tipoNorm =
      tipo !== undefined ? String(tipo).trim().toUpperCase() : existente.tipo;
    const detalleLimpio =
      detalle !== undefined ? String(detalle).trim() : existente.detalle;

    if (!detalleLimpio) {
      return res.status(400).json({ error: "El detalle es obligatorio" });
    }

    const kmFinal =
      kilometros !== undefined
        ? kilometros !== "" && kilometros != null
          ? Number(kilometros)
          : null
        : existente.kilometros;
    const proxKmFinal =
      proximo_service_km !== undefined
        ? proximo_service_km !== "" && proximo_service_km != null
          ? Number(proximo_service_km)
          : null
        : existente.proximo_service_km;

    if (kmFinal != null && proxKmFinal != null && proxKmFinal < kmFinal) {
      return res.status(400).json({
        error:
          "El próximo service (KM) no puede ser menor que los kilómetros del service.",
      });
    }

    await conn.beginTransaction();
    enTransaccion = true;

    let provIdFinal = existente.proveedor_id;
    let proveedorCreado = null;
    if (proveedor_id !== undefined || proveedor_nombre_libre !== undefined) {
      const resuelto = await resolverProveedorIdLibre(
        conn,
        proveedor_id,
        proveedor_nombre_libre,
        tipoNorm,
      );
      provIdFinal = resuelto.provIdNum;
      proveedorCreado = resuelto.proveedorCreado;
    }

    const camionIdFinal =
      camion_id !== undefined ? Number(camion_id) : existente.camion_id;
    const fechaFinal = fecha || existente.fecha;
    const totalFinal =
      totalNum !== null ? totalNum : Number(existente.importe_total || 0);
    const computaIvaFinal = normalizarComputaIva(
      computa_iva,
      Number(existente.computa_iva ?? 1),
    );
    const ivaFinal =
      computaIvaFinal === 0
        ? 0
        : iva_monto !== undefined && iva_monto !== "" && iva_monto != null
          ? Number(iva_monto) || 0
          : totalNum !== null
            ? Number((totalFinal - totalFinal / 1.21).toFixed(2))
            : Number(existente.iva_monto || 0);
    const netoFinal =
      importe_neto !== undefined && importe_neto !== "" && importe_neto != null
        ? Number(importe_neto) || 0
        : Number((totalFinal - ivaFinal).toFixed(2));
    const obsFinal =
      observaciones !== undefined
        ? observaciones?.trim() || null
        : existente.observaciones;

    await conn.query(
      `UPDATE services
       SET camion_id = ?, proveedor_id = ?, fecha = ?, tipo = ?, kilometros = ?, proximo_service_km = ?, detalle = ?, importe_neto = ?, iva_monto = ?, importe_total = ?, computa_iva = ?, observaciones = ?
       WHERE id = ?`,
      [
        camionIdFinal,
        provIdFinal,
        fechaFinal,
        tipoNorm,
        kmFinal,
        proxKmFinal,
        detalleLimpio,
        netoFinal,
        ivaFinal,
        totalFinal,
        computaIvaFinal,
        obsFinal,
        Number(id),
      ],
    );

    await registrarAuditoria(conn, {
      usuarioId: req.user?.id,
      tabla: "services",
      registroId: Number(id),
      accion: "EDITAR",
      detalle: [
        "Editar service",
        tipoNorm,
        detalleLimpio,
        `$${Number(totalFinal || 0)}`,
      ]
        .filter(Boolean)
        .join(" · "),
    });

    await conn.commit();
    enTransaccion = false;

    const [[actualizado]] = await conn.query(
      `${SELECT_SERVICE_BASE} WHERE s.id = ?`,
      [Number(id)],
    );

    res.json({
      ...(actualizado || { id: Number(id) }),
      proveedor_creado: proveedorCreado,
    });
  } catch (err) {
    if (enTransaccion) await conn.rollback();
    console.error("[actualizarService]", err);
    res
      .status(500)
      .json({ error: err.message || "Error al actualizar service" });
  } finally {
    conn.release();
  }
};

export const eliminarService = async (req, res) => {
  const { id } = req.params;
  const conn = await pool.getConnection();
  let enTransaccion = false;
  try {
    const [[existente]] = await conn.query(
      "SELECT * FROM services WHERE id = ?",
      [id],
    );
    if (!existente) {
      return res
        .status(404)
        .json({ error: "Registro de service no encontrado" });
    }

    await conn.beginTransaction();
    enTransaccion = true;

    await conn.query("DELETE FROM services WHERE id = ?", [Number(id)]);

    await registrarAuditoria(conn, {
      usuarioId: req.user?.id,
      tabla: "services",
      registroId: Number(id),
      accion: "ELIMINAR",
      detalle: ["Eliminar service", existente.tipo, existente.detalle]
        .filter(Boolean)
        .join(" · "),
    });

    await conn.commit();
    enTransaccion = false;

    res.json({ ok: true, id: Number(id) });
  } catch (err) {
    if (enTransaccion) await conn.rollback();
    console.error("[eliminarService]", err);
    res.status(500).json({ error: err.message || "Error al eliminar service" });
  } finally {
    conn.release();
  }
};

const SELECT_CONSUMO_BASE = `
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
`;

export const listarConsumos = async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `${SELECT_CONSUMO_BASE} ORDER BY cc.fecha DESC, cc.id DESC`,
    );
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

    const litrosNum = Number(litros);
    if (Number.isNaN(litrosNum) || litrosNum <= 0) {
      return res
        .status(400)
        .json({ error: "Los litros deben ser mayores a 0" });
    }

    const importeNum = importe !== "" && importe != null ? Number(importe) : 0;
    if (Number.isNaN(importeNum) || importeNum < 0) {
      return res.status(400).json({ error: "Importe inválido" });
    }

    const pagadoFinal = normalizarPagado(req.body, 0);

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
       (camion_id, chofer_id, estacion_cliente_id, ubicacion_id, cliente_id, proveedor_id, fecha, numero_remito, litros, importe, kilometros, pagado, observaciones)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        Number(camion_id),
        chofer_id ? Number(chofer_id) : null,
        estacionIdFinal,
        ubicacionIdFinal,
        clienteIdFinal,
        proveedorIdFinal,
        fecha,
        numero_remito?.trim() || null,
        litrosNum,
        importeNum,
        kilometros !== "" && kilometros != null ? Number(kilometros) : null,
        pagadoFinal,
        observaciones?.trim() || null,
      ],
    );

    const [[cm]] = await pool.query(
      "SELECT patente FROM camiones WHERE id = ?",
      [Number(camion_id)],
    );

    await registrarAuditoria(pool, {
      usuarioId: req.user?.id,
      tabla: "consumos_combustible",
      registroId: result.insertId,
      accion: "CREAR",
      detalle: [
        "Carga combustible",
        cm?.patente ? `Camión ${cm.patente}` : null,
        `${litrosNum} L`,
        `$${importeNum}`,
      ]
        .filter(Boolean)
        .join(" · "),
    });

    const [[creado]] = await pool.query(
      `${SELECT_CONSUMO_BASE} WHERE cc.id = ?`,
      [result.insertId],
    );
    res.status(201).json(creado);
  } catch (err) {
    console.error("[crearConsumo]", err);
    res.status(500).json({ error: err.message || "Error al crear consumo" });
  }
};

export const actualizarConsumo = async (req, res) => {
  try {
    const { id } = req.params;
    const [[existente]] = await pool.query(
      "SELECT * FROM consumos_combustible WHERE id = ?",
      [id],
    );
    if (!existente) {
      return res.status(404).json({ error: "Consumo no encontrado" });
    }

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

    const litrosNum =
      litros !== undefined && litros !== "" ? Number(litros) : existente.litros;
    if (Number.isNaN(litrosNum) || litrosNum <= 0) {
      return res
        .status(400)
        .json({ error: "Los litros deben ser mayores a 0" });
    }

    const importeNum =
      importe !== undefined && importe !== "" && importe != null
        ? Number(importe)
        : existente.importe;
    if (Number.isNaN(importeNum) || importeNum < 0) {
      return res.status(400).json({ error: "Importe inválido" });
    }

    const pagadoFinal =
      req.body?.pagado !== undefined &&
      req.body?.pagado !== null &&
      req.body?.pagado !== ""
        ? Number(req.body.pagado)
          ? 1
          : 0
        : Number(existente.pagado ?? 0);

    const camionIdFinal =
      camion_id !== undefined ? Number(camion_id) : existente.camion_id;
    const choferIdFinal =
      chofer_id !== undefined
        ? chofer_id
          ? Number(chofer_id)
          : null
        : existente.chofer_id;
    const estacionIdFinal =
      estacion_cliente_id !== undefined
        ? estacion_cliente_id
          ? Number(estacion_cliente_id)
          : null
        : existente.estacion_cliente_id;
    let ubicacionIdFinal =
      ubicacion_id !== undefined
        ? ubicacion_id
          ? Number(ubicacion_id)
          : null
        : existente.ubicacion_id;
    let clienteIdFinal =
      cliente_id !== undefined
        ? cliente_id
          ? Number(cliente_id)
          : null
        : existente.cliente_id;
    let proveedorIdFinal =
      proveedor_id !== undefined
        ? proveedor_id
          ? Number(proveedor_id)
          : null
        : existente.proveedor_id;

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

    const fechaFinal = fecha || existente.fecha;
    const remitoFinal =
      numero_remito !== undefined
        ? numero_remito?.trim() || null
        : existente.numero_remito;
    const kmFinal =
      kilometros !== undefined
        ? kilometros !== "" && kilometros != null
          ? Number(kilometros)
          : null
        : existente.kilometros;
    const obsFinal =
      observaciones !== undefined
        ? observaciones?.trim() || null
        : existente.observaciones;

    await pool.query(
      `UPDATE consumos_combustible
       SET camion_id = ?, chofer_id = ?, estacion_cliente_id = ?, ubicacion_id = ?, cliente_id = ?, proveedor_id = ?, fecha = ?, numero_remito = ?, litros = ?, importe = ?, kilometros = ?, pagado = ?, observaciones = ?
       WHERE id = ?`,
      [
        camionIdFinal,
        choferIdFinal,
        estacionIdFinal,
        ubicacionIdFinal,
        clienteIdFinal,
        proveedorIdFinal,
        fechaFinal,
        remitoFinal,
        litrosNum,
        importeNum,
        kmFinal,
        pagadoFinal,
        obsFinal,
        Number(id),
      ],
    );

    await registrarAuditoria(pool, {
      usuarioId: req.user?.id,
      tabla: "consumos_combustible",
      registroId: Number(id),
      accion: "EDITAR",
      detalle: ["Editar combustible", `${litrosNum} L`, `$${importeNum}`]
        .filter(Boolean)
        .join(" · "),
    });

    const [[actualizado]] = await pool.query(
      `${SELECT_CONSUMO_BASE} WHERE cc.id = ?`,
      [Number(id)],
    );
    res.json(actualizado);
  } catch (err) {
    console.error("[actualizarConsumo]", err);
    res
      .status(500)
      .json({ error: err.message || "Error al actualizar consumo" });
  }
};

export const eliminarConsumo = async (req, res) => {
  try {
    const { id } = req.params;
    const [[existente]] = await pool.query(
      "SELECT * FROM consumos_combustible WHERE id = ?",
      [id],
    );
    if (!existente) {
      return res.status(404).json({ error: "Consumo no encontrado" });
    }

    await pool.query("DELETE FROM consumos_combustible WHERE id = ?", [
      Number(id),
    ]);

    await registrarAuditoria(pool, {
      usuarioId: req.user?.id,
      tabla: "consumos_combustible",
      registroId: Number(id),
      accion: "ELIMINAR",
      detalle: ["Eliminar combustible", `${Number(existente.litros || 0)} L`]
        .filter(Boolean)
        .join(" · "),
    });

    res.json({ ok: true, id: Number(id) });
  } catch (err) {
    console.error("[eliminarConsumo]", err);
    res.status(500).json({ error: err.message || "Error al eliminar consumo" });
  }
};
