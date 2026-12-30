import pool from "../config/db.js";
import { registrarAuditoria } from "./auth.controller.js";

const OBJETIVOS_VALIDOS = new Set(["CAMION", "CISTERNA"]);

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

function normalizarObjetivo(valor, observaciones = "") {
  const up = String(valor || "")
    .trim()
    .toUpperCase();
  if (OBJETIVOS_VALIDOS.has(up)) return up;
  if (/cisterna/i.test(String(observaciones || ""))) return "CISTERNA";
  return "CAMION";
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

const SELECT_CAMION_BASE = `
  SELECT
    cm.*,
    ci.id AS cisterna_id,
    ci.patente AS cisterna_patente,
    ci.marca_modelo AS cisterna_marca_modelo,
    ci.anio AS cisterna_anio,
    ci.capacidad_litros AS cisterna_capacidad_litros,
    ci.vencimiento_vtv AS cisterna_vencimiento_vtv,
    ci.estado AS cisterna_estado
  FROM camiones cm
  LEFT JOIN cisternas ci ON ci.camion_id = cm.id
`;

export const listarCamiones = async (req, res) => {
  try {
    const incluirInactivos = req.query.incluirInactivos === "1";
    const whereSql = incluirInactivos ? "" : "WHERE cm.activo = 1";

    const [rows] = await pool.query(
      `${SELECT_CAMION_BASE}
       ${whereSql}
       ORDER BY COALESCE(cm.marca_modelo, cm.patente), cm.patente`,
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
    } = req.body;

    if (!String(patente || "").trim()) {
      return res.status(400).json({ error: "La patente es obligatoria" });
    }

    const patenteFinal = String(patente).trim().toUpperCase();

    const [result] = await pool.query(
      `INSERT INTO camiones
       (patente, marca_modelo, anio, kilometros_actuales, vencimiento_vtv, activo)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [
        patenteFinal,
        marca_modelo?.trim() || null,
        anio !== "" && anio != null ? Number(anio) : null,
        kilometros_actuales !== "" && kilometros_actuales != null
          ? Number(kilometros_actuales)
          : 0,
        vencimiento_vtv || null,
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

    const [[creado]] = await pool.query(
      `${SELECT_CAMION_BASE} WHERE cm.id = ?`,
      [result.insertId],
    );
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
      `${SELECT_CAMION_BASE} WHERE cm.id = ?`,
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
    tipo = "VTV_CAMION",
    nueva_fecha,
    fecha_pago,
    importe = 0,
    importe_neto,
    iva_monto,
    importe_total,
    computa_iva,
    metodo_pago = "TRANSFERENCIA",
    numero_referencia = null,
    observaciones = null,
  } = req.body;

  const tipoRaw = String(tipo || "VTV_CAMION").toUpperCase();
  const tipoNorm =
    tipoRaw === "VTV_CISTERNA" || tipoRaw === "CISTERNA"
      ? "VTV_CISTERNA"
      : "VTV_CAMION";

  if (!nueva_fecha) {
    return res.status(400).json({ error: "La nueva fecha es obligatoria" });
  }

  const conn = await pool.getConnection();
  let enTransaccion = false;
  try {
    const [[camion]] = await conn.query("SELECT * FROM camiones WHERE id = ?", [
      Number(id),
    ]);
    if (!camion) {
      return res.status(404).json({ error: "Camión no encontrado" });
    }

    if (tipoNorm === "VTV_CISTERNA") {
      const [[cisterna]] = await conn.query(
        "SELECT id FROM cisternas WHERE camion_id = ? LIMIT 1",
        [Number(id)],
      );
      if (!cisterna) {
        return res.status(400).json({
          error:
            "El camión no tiene una cisterna asignada para renovar su VTV.",
        });
      }
    }

    await conn.beginTransaction();
    enTransaccion = true;

    if (tipoNorm === "VTV_CAMION") {
      await conn.query("UPDATE camiones SET vencimiento_vtv = ? WHERE id = ?", [
        nueva_fecha,
        Number(id),
      ]);
    } else {
      await conn.query(
        "UPDATE cisternas SET vencimiento_vtv = ? WHERE camion_id = ?",
        [nueva_fecha, Number(id)],
      );
    }

    const totalNum =
      importe_total !== undefined && importe_total !== null
        ? Number(importe_total) || 0
        : Number(importe) || 0;

    if (totalNum > 0) {
      const fechaOp = fecha_pago || new Date().toISOString().slice(0, 10);
      const computaIvaFinal = normalizarComputaIva(computa_iva, 1);
      const ivaNum =
        computaIvaFinal === 0
          ? 0
          : iva_monto !== undefined && iva_monto !== null
            ? Number(iva_monto) || 0
            : Number((totalNum - totalNum / 1.21).toFixed(2));
      const netoNum =
        importe_neto !== undefined && importe_neto !== null
          ? Number(importe_neto) || 0
          : Number((totalNum - ivaNum).toFixed(2));

      const metodoFinal = ["TRANSFERENCIA", "ECHEQ", "EFECTIVO"].includes(
        String(metodo_pago || "").toUpperCase(),
      )
        ? String(metodo_pago).toUpperCase()
        : "TRANSFERENCIA";

      const refFinal =
        metodoFinal === "ECHEQ" ? numero_referencia?.trim() || null : null;
      const etiquetaDoc =
        tipoNorm === "VTV_CISTERNA" ? "VTV Cisterna" : "VTV Camión";
      const conceptoFinal = `Renovación ${etiquetaDoc} · ${camion.patente}`;
      const nroOrdenFinal = `OP-${tipoNorm}-${Date.now()}`;

      const [resCompra] = await conn.query(
        `INSERT INTO compras_gastos
         (proveedor_id, camion_id, fecha, tipo_comprobante, numero_comprobante, concepto, importe_neto, iva_monto, importe_total, estado_pago, computa_iva)
         VALUES (NULL, ?, ?, 'VTV', ?, ?, ?, ?, ?, 'PAGADA', ?)`,
        [
          Number(id),
          fechaOp,
          refFinal,
          conceptoFinal,
          netoNum,
          ivaNum,
          totalNum,
          computaIvaFinal,
        ],
      );

      const [resOp] = await conn.query(
        `INSERT INTO ordenes_pago
         (proveedor_id, numero_orden, fecha, metodo_pago, numero_referencia, importe_total, observaciones)
         VALUES (NULL, ?, ?, ?, ?, ?, ?)`,
        [
          nroOrdenFinal,
          fechaOp,
          metodoFinal,
          refFinal,
          totalNum,
          observaciones?.trim() || conceptoFinal,
        ],
      );

      await conn.query(
        `INSERT INTO orden_pago_items (orden_pago_id, compra_gasto_id, service_id, importe_abonado)
         VALUES (?, ?, NULL, ?)`,
        [resOp.insertId, resCompra.insertId, totalNum],
      );
    }

    await registrarAuditoria(conn, {
      usuarioId: req.user?.id,
      tabla: "camiones",
      registroId: Number(id),
      accion: "RENOVAR_VENCIMIENTO",
      detalle: `${tipoNorm} · ${camion.patente} · ${nueva_fecha}`,
    });

    await conn.commit();
    enTransaccion = false;

    const [[actualizado]] = await conn.query(
      `${SELECT_CAMION_BASE} WHERE cm.id = ?`,
      [Number(id)],
    );
    res.json({ ok: true, camion: actualizado });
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

export const listarCisternas = async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT ci.*, cm.patente AS camion_patente, cm.marca_modelo AS camion_marca_modelo
       FROM cisternas ci
       INNER JOIN camiones cm ON cm.id = ci.camion_id
       ORDER BY ci.patente`,
    );
    res.json(rows);
  } catch (err) {
    console.error("[listarCisternas]", err);
    res.status(500).json({ error: err.message || "Error al listar cisternas" });
  }
};

export const crearCisterna = async (req, res) => {
  try {
    const {
      camion_id,
      patente,
      marca_modelo,
      anio,
      capacidad_litros,
      vencimiento_vtv,
      estado,
    } = req.body;

    if (!camion_id) {
      return res
        .status(400)
        .json({ error: "Debés seleccionar el camión asignado" });
    }
    if (!String(patente || "").trim()) {
      return res
        .status(400)
        .json({ error: "La patente de la cisterna es obligatoria" });
    }
    const litrosNum = Number(capacidad_litros);
    if (Number.isNaN(litrosNum) || litrosNum <= 0) {
      return res
        .status(400)
        .json({ error: "La capacidad en litros debe ser mayor a 0" });
    }

    const camionIdNum = Number(camion_id);
    const [[camionExiste]] = await pool.query(
      "SELECT id FROM camiones WHERE id = ?",
      [camionIdNum],
    );
    if (!camionExiste) {
      return res.status(404).json({ error: "Camión no encontrado" });
    }

    const [[cisternaOcupada]] = await pool.query(
      "SELECT id, patente FROM cisternas WHERE camion_id = ? LIMIT 1",
      [camionIdNum],
    );
    if (cisternaOcupada) {
      return res.status(409).json({
        error: `El camión seleccionado ya tiene asignada la cisterna ${cisternaOcupada.patente}.`,
      });
    }

    const patenteFinal = String(patente).trim().toUpperCase();
    const estadoFinal = ["ACTIVA", "TALLER", "BAJA"].includes(
      String(estado || "ACTIVA").toUpperCase(),
    )
      ? String(estado || "ACTIVA").toUpperCase()
      : "ACTIVA";

    const [result] = await pool.query(
      `INSERT INTO cisternas
       (camion_id, patente, marca_modelo, anio, capacidad_litros, vencimiento_vtv, estado)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        camionIdNum,
        patenteFinal,
        marca_modelo?.trim() || null,
        anio !== "" && anio != null ? Number(anio) : null,
        litrosNum,
        vencimiento_vtv || null,
        estadoFinal,
      ],
    );

    await registrarAuditoria(pool, {
      usuarioId: req.user?.id,
      tabla: "cisternas",
      registroId: result.insertId,
      accion: "CREAR",
      detalle: ["Crear cisterna", patenteFinal, `Camión #${camionIdNum}`].join(
        " · ",
      ),
    });

    const [[creada]] = await pool.query(
      "SELECT * FROM cisternas WHERE id = ?",
      [result.insertId],
    );
    res.status(201).json(creada);
  } catch (err) {
    if (err?.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        error:
          "Ya existe una cisterna con esa patente o el camión ya tiene cisterna asignada",
      });
    }
    console.error("[crearCisterna]", err);
    res.status(500).json({ error: err.message || "Error al crear cisterna" });
  }
};

export const actualizarCisterna = async (req, res) => {
  try {
    const { id } = req.params;
    const [[existente]] = await pool.query(
      "SELECT * FROM cisternas WHERE id = ?",
      [id],
    );
    if (!existente) {
      return res.status(404).json({ error: "Cisterna no encontrada" });
    }

    const {
      camion_id,
      patente,
      marca_modelo,
      anio,
      capacidad_litros,
      vencimiento_vtv,
      estado,
    } = req.body;

    const camionIdFinal = camion_id ? Number(camion_id) : existente.camion_id;

    const [[cisternaOcupada]] = await pool.query(
      "SELECT id, patente FROM cisternas WHERE camion_id = ? AND id <> ? LIMIT 1",
      [camionIdFinal, Number(id)],
    );
    if (cisternaOcupada) {
      return res.status(409).json({
        error: `El camión seleccionado ya tiene asignada la cisterna ${cisternaOcupada.patente}.`,
      });
    }

    const patenteFinal =
      patente !== undefined
        ? String(patente).trim().toUpperCase()
        : existente.patente;
    const litrosNum =
      capacidad_litros !== undefined && capacidad_litros !== ""
        ? Number(capacidad_litros)
        : existente.capacidad_litros;

    const estadoFinal = ["ACTIVA", "TALLER", "BAJA"].includes(
      String(estado || existente.estado).toUpperCase(),
    )
      ? String(estado || existente.estado).toUpperCase()
      : existente.estado;

    await pool.query(
      `UPDATE cisternas
       SET camion_id = ?, patente = ?, marca_modelo = ?, anio = ?, capacidad_litros = ?, vencimiento_vtv = ?, estado = ?
       WHERE id = ?`,
      [
        camionIdFinal,
        patenteFinal,
        marca_modelo !== undefined
          ? marca_modelo?.trim() || null
          : existente.marca_modelo,
        anio !== undefined
          ? anio !== "" && anio != null
            ? Number(anio)
            : null
          : existente.anio,
        litrosNum,
        vencimiento_vtv !== undefined
          ? vencimiento_vtv || null
          : existente.vencimiento_vtv,
        estadoFinal,
        Number(id),
      ],
    );

    await registrarAuditoria(pool, {
      usuarioId: req.user?.id,
      tabla: "cisternas",
      registroId: Number(id),
      accion: "EDITAR",
      detalle: ["Editar cisterna", patenteFinal].join(" · "),
    });

    const [[actualizada]] = await pool.query(
      "SELECT * FROM cisternas WHERE id = ?",
      [Number(id)],
    );
    res.json(actualizada);
  } catch (err) {
    if (err?.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        error: "Patente duplicada o camión ya asignado a otra cisterna",
      });
    }
    console.error("[actualizarCisterna]", err);
    res
      .status(500)
      .json({ error: err.message || "Error al actualizar cisterna" });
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
    s.cisterna_id,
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
    cm.marca_modelo AS camion_marca_modelo,
    COALESCE(ci_dir.patente, ci_cam.patente) AS cisterna_patente,
    COALESCE(ci_dir.marca_modelo, ci_cam.marca_modelo) AS cisterna_marca_modelo
  FROM services s
  LEFT JOIN proveedores p ON p.id = s.proveedor_id
  LEFT JOIN clientes c_prov ON c_prov.id = p.cliente_id
  LEFT JOIN camiones cm ON cm.id = s.camion_id
  LEFT JOIN cisternas ci_dir ON ci_dir.id = s.cisterna_id
  LEFT JOIN cisternas ci_cam ON ci_cam.camion_id = s.camion_id
`;

export const listarServices = async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `${SELECT_SERVICE_BASE} ORDER BY s.fecha DESC, s.id DESC`,
    );
    const enriquecidas = rows.map((r) => ({
      ...r,
      objetivo: normalizarObjetivo(r.objetivo, r.observaciones),
    }));
    res.json(enriquecidas);
  } catch (err) {
    console.error("[listarServices]", err);
    res.status(500).json({ error: err.message || "Error al listar services" });
  }
};

export const crearService = async (req, res) => {
  const {
    camion_id,
    cisterna_id,
    proveedor_id,
    proveedor_nombre_libre,
    fecha,
    tipo,
    objetivo,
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

  const tipoNorm = String(tipo || "")
    .trim()
    .toUpperCase();
  const objetivoNorm = normalizarObjetivo(objetivo, observaciones);
  const camionIdNum = camion_id ? Number(camion_id) : null;
  const cisternaIdNum = cisterna_id ? Number(cisterna_id) : null;

  if (!fecha || !tipoNorm || !String(detalle || "").trim()) {
    return res.status(400).json({ error: "Completá fecha, tipo y detalle" });
  }
  if (objetivoNorm === "CAMION" && !camionIdNum) {
    return res.status(400).json({ error: "Seleccioná un camión" });
  }
  if (objetivoNorm === "CISTERNA" && !cisternaIdNum) {
    return res.status(400).json({ error: "Seleccioná una cisterna" });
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

  const conn = await pool.getConnection();
  let enTransaccion = false;
  try {
    await conn.beginTransaction();
    enTransaccion = true;

    let unidadAudit = null;
    if (objetivoNorm === "CISTERNA") {
      const [[cisterna]] = await conn.query(
        "SELECT id, patente FROM cisternas WHERE id = ? LIMIT 1",
        [cisternaIdNum],
      );
      if (!cisterna) {
        await conn.rollback();
        return res.status(404).json({ error: "Cisterna no encontrada" });
      }
      unidadAudit = `Cisterna ${cisterna.patente}`;
    } else {
      const [[cm]] = await conn.query(
        "SELECT id, patente FROM camiones WHERE id = ? LIMIT 1",
        [camionIdNum],
      );
      if (!cm) {
        await conn.rollback();
        return res.status(404).json({ error: "Camión no encontrado" });
      }
      unidadAudit = `Camión ${cm.patente}`;
    }

    const { provIdNum, proveedorCreado, provLibreInput } =
      await resolverProveedorIdLibre(
        conn,
        proveedor_id,
        proveedor_nombre_libre,
        tipoNorm,
      );

    const detalleLimpio = String(detalle).trim();
    const obsBase = observaciones?.trim() || "";
    const obsFinal = obsBase.startsWith("[Objetivo:")
      ? obsBase
      : [`[Objetivo: ${objetivoNorm}]`, obsBase].filter(Boolean).join(" · ");

    const [result] = await conn.query(
      `INSERT INTO services
       (camion_id, cisterna_id, proveedor_id, fecha, tipo, kilometros, proximo_service_km, detalle, importe_neto, iva_monto, importe_total, computa_iva, observaciones)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        objetivoNorm === "CAMION" ? camionIdNum : null,
        objetivoNorm === "CISTERNA" ? cisternaIdNum : null,
        provIdNum,
        fecha,
        tipoNorm,
        objetivoNorm === "CISTERNA" ? null : kmNum,
        objetivoNorm === "CISTERNA" ? null : proxKmNum,
        detalleLimpio,
        netoNum,
        ivaNum,
        totalNum,
        computaIvaFinal,
        obsFinal || null,
      ],
    );
    const insertId = result.insertId;

    await registrarAuditoria(conn, {
      usuarioId: req.user?.id,
      tabla: "services",
      registroId: insertId,
      accion: "CREAR",
      detalle: [
        "Service",
        unidadAudit,
        objetivoNorm,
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
      objetivo: objetivoNorm,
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
    cisterna_id,
    proveedor_id,
    proveedor_nombre_libre,
    fecha,
    tipo,
    objetivo,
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
    const objetivoNorm = normalizarObjetivo(
      objetivo,
      observaciones ?? existente.observaciones,
    );

    const camionIdFinal =
      objetivoNorm === "CAMION"
        ? camion_id !== undefined
          ? camion_id
            ? Number(camion_id)
            : null
          : existente.camion_id
        : null;

    const cisternaIdFinal =
      objetivoNorm === "CISTERNA"
        ? cisterna_id !== undefined
          ? cisterna_id
            ? Number(cisterna_id)
            : null
          : existente.cisterna_id
        : null;

    if (objetivoNorm === "CAMION" && !camionIdFinal) {
      return res.status(400).json({ error: "Seleccioná un camión" });
    }
    if (objetivoNorm === "CISTERNA" && !cisternaIdFinal) {
      return res.status(400).json({ error: "Seleccioná una cisterna" });
    }

    const detalleLimpio =
      detalle !== undefined ? String(detalle).trim() : existente.detalle;

    if (!detalleLimpio) {
      return res.status(400).json({ error: "El detalle es obligatorio" });
    }

    const kmFinal =
      objetivoNorm === "CISTERNA"
        ? null
        : kilometros !== undefined
          ? kilometros !== "" && kilometros != null
            ? Number(kilometros)
            : null
          : existente.kilometros;
    const proxKmFinal =
      objetivoNorm === "CISTERNA"
        ? null
        : proximo_service_km !== undefined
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

    const obsBase =
      observaciones !== undefined
        ? observaciones?.trim() || ""
        : String(existente.observaciones || "").replace(
            /^\[Objetivo:[^\]]+\]\s*·?\s*/i,
            "",
          );
    const obsFinal = [`[Objetivo: ${objetivoNorm}]`, obsBase]
      .filter(Boolean)
      .join(" · ");

    await conn.query(
      `UPDATE services
       SET camion_id = ?, cisterna_id = ?, proveedor_id = ?, fecha = ?, tipo = ?, kilometros = ?, proximo_service_km = ?, detalle = ?, importe_neto = ?, iva_monto = ?, importe_total = ?, computa_iva = ?, observaciones = ?
       WHERE id = ?`,
      [
        camionIdFinal,
        cisternaIdFinal,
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
        obsFinal || null,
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
        objetivoNorm,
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
      objetivo: objetivoNorm,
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
