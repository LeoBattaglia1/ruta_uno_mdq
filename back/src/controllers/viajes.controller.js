import pool from "../config/db.js";
import { registrarAuditoria } from "./auth.controller.js";

const ESTADOS_VALIDOS = new Set(["PROGRAMADO", "EN_PROCESO", "FINALIZADO"]);
const TIPOS_COBRO_VALIDOS = new Set(["KILOMETRO", "LITRO", "METRO_CUBICO"]);
const TIPOS_PARADA_VALIDOS = new Set([
  "SOLO_SALIDA",
  "SALIDA_CARGA",
  "CARGA",
  "DESCARGA",
  "LLEGADA",
]);
const TIPOS_MOVIMIENTO_VALIDOS = new Set(["CARGA", "DESCARGA"]);

function calcularDistanciaKm(lat1, lon1, lat2, lon2) {
  const n1 = Number(lat1);
  const o1 = Number(lon1);
  const n2 = Number(lat2);
  const o2 = Number(lon2);
  if ([n1, o1, n2, o2].some((v) => Number.isNaN(v))) return 0;

  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(n2 - n1);
  const dLon = toRad(o2 - o1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(n1)) * Math.cos(toRad(n2)) * Math.sin(dLon / 2) ** 2;
  return Number(
    (2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2),
  );
}

function normalizarTipoCobro(valor) {
  const upper = String(valor || "KILOMETRO").toUpperCase();
  return TIPOS_COBRO_VALIDOS.has(upper) ? upper : "KILOMETRO";
}

function calcularImporteViaje({
  tipoCobro,
  kmRutaGeneral,
  kmZonaFria,
  precioKmRuta,
  precioKmZonaFria,
  totalLitros,
  precioLitro,
  precioMetroCubico,
  importeEnviado,
}) {
  if (
    importeEnviado !== undefined &&
    importeEnviado !== null &&
    importeEnviado !== ""
  ) {
    const num = Number(importeEnviado);
    if (!Number.isNaN(num)) return Number(num.toFixed(2));
  }

  if (tipoCobro === "LITRO") {
    return Number(
      ((Number(totalLitros) || 0) * (Number(precioLitro) || 0)).toFixed(2),
    );
  }
  if (tipoCobro === "METRO_CUBICO") {
    const m3 = (Number(totalLitros) || 0) / 1000;
    return Number((m3 * (Number(precioMetroCubico) || 0)).toFixed(2));
  }

  const subRuta = (Number(kmRutaGeneral) || 0) * (Number(precioKmRuta) || 0);
  const subFria = (Number(kmZonaFria) || 0) * (Number(precioKmZonaFria) || 0);
  return Number((subRuta + subFria).toFixed(2));
}

function calcularKmFacturablesDesdeTramos(tramos = [], cargas = []) {
  if (!Array.isArray(tramos) || tramos.length < 2) return 0;

  const indicesConCarga = new Set(
    (Array.isArray(cargas) ? cargas : [])
      .filter((c) => !c.tipo || String(c.tipo).toUpperCase() === "CARGA")
      .map((c) => Number(c.tramo_index))
      .filter((idx) => !Number.isNaN(idx)),
  );

  const indicesConDescarga = new Set(
    (Array.isArray(cargas) ? cargas : [])
      .filter((c) => String(c.tipo || "").toUpperCase() === "DESCARGA")
      .map((c) => Number(c.tramo_index))
      .filter((idx) => !Number.isNaN(idx)),
  );

  let idxInicio = -1;
  let idxFin = -1;

  tramos.forEach((t, idx) => {
    const tipo = String(t.tipo_parada || "").toUpperCase();
    const tieneCarga =
      tipo === "SALIDA_CARGA" || tipo === "CARGA" || indicesConCarga.has(idx);
    const tieneDescarga = tipo === "DESCARGA" || indicesConDescarga.has(idx);

    if (tieneCarga && idxInicio === -1) idxInicio = idx;
    if (tieneDescarga) idxFin = idx;
  });

  if (idxInicio === -1 || idxFin === -1 || idxFin <= idxInicio) return 0;

  let suma = 0;
  for (let i = idxInicio + 1; i <= idxFin; i++) {
    suma += Number(tramos[i]?.km_tramo) || 0;
  }
  return Number(suma.toFixed(2));
}

async function obtenerResumenViaje(conn, viajeId) {
  const [[row]] = await conn.query(
    `SELECT
       c.nombre AS cliente_nombre,
       cm.patente AS camion_patente,
       TRIM(CONCAT(COALESCE(ch.apellido, ''), ' ', COALESCE(ch.nombre, ''))) AS chofer_nombre
     FROM viajes v
     LEFT JOIN clientes c ON c.id = v.cliente_id
     LEFT JOIN camiones cm ON cm.id = v.camion_id
     LEFT JOIN choferes ch ON ch.id = v.chofer_id
     WHERE v.id = ?`,
    [viajeId],
  );
  return row || null;
}

async function adjuntarDetallesViajes(viajesRows) {
  if (!Array.isArray(viajesRows) || viajesRows.length === 0) return [];

  const ids = viajesRows.map((v) => v.id);
  const placeholders = ids.map(() => "?").join(",");

  const [recorridos] = await pool.query(
    `
    SELECT
      vr.*,
      u.nombre AS ubicacion_nombre,
      u.direccion AS ubicacion_direccion,
      u.localidad AS ubicacion_localidad,
      u.latitud,
      u.longitud,
      c.nombre AS cliente_nombre
    FROM viaje_recorrido vr
    LEFT JOIN ubicaciones u ON u.id = vr.ubicacion_id
    LEFT JOIN clientes c ON c.id = vr.cliente_id
    WHERE vr.viaje_id IN (${placeholders})
    ORDER BY vr.viaje_id ASC, vr.orden ASC, vr.id ASC
    `,
    ids,
  );

  const [cargas] = await pool.query(
    `
    SELECT *
    FROM viaje_cargas
    WHERE viaje_id IN (${placeholders})
    ORDER BY id ASC
    `,
    ids,
  );

  const [prefacturasLink] = await pool.query(
    `
    SELECT pv.*, p.numero_factura_arca, p.estado AS prefactura_estado
    FROM prefactura_viajes pv
    LEFT JOIN prefacturas p ON p.id = pv.prefactura_id
    WHERE pv.viaje_id IN (${placeholders})
    `,
    ids,
  );

  const recorridoPorViaje = new Map();
  for (const r of recorridos) {
    if (!recorridoPorViaje.has(r.viaje_id))
      recorridoPorViaje.set(r.viaje_id, []);
    recorridoPorViaje.get(r.viaje_id).push(r);
  }

  const cargasPorViaje = new Map();
  for (const cg of cargas) {
    if (!cargasPorViaje.has(cg.viaje_id)) cargasPorViaje.set(cg.viaje_id, []);
    cargasPorViaje.get(cg.viaje_id).push(cg);
  }

  const prefacturasPorViaje = new Map();
  for (const pf of prefacturasLink) {
    if (!prefacturasPorViaje.has(pf.viaje_id)) {
      prefacturasPorViaje.set(pf.viaje_id, []);
    }
    prefacturasPorViaje.get(pf.viaje_id).push(pf);
  }

  return viajesRows.map((v) => ({
    ...v,
    recorrido: recorridoPorViaje.get(v.id) || [],
    cargas: cargasPorViaje.get(v.id) || [],
    prefacturas: prefacturasPorViaje.get(v.id) || [],
  }));
}

async function calcularKmTotalesDesdeTramos(conn, tramos = []) {
  if (!Array.isArray(tramos) || tramos.length < 2) return 0;

  let sumaTramosExplicitos = 0;
  let tieneTramosExplicitos = false;
  for (let i = 1; i < tramos.length; i++) {
    if (tramos[i].km_tramo != null && tramos[i].km_tramo !== "") {
      sumaTramosExplicitos += Number(tramos[i].km_tramo) || 0;
      tieneTramosExplicitos = true;
    }
  }
  if (tieneTramosExplicitos) {
    return Number(sumaTramosExplicitos.toFixed(2));
  }

  const ubIds = [
    ...new Set(tramos.map((t) => Number(t.ubicacion_id)).filter(Boolean)),
  ];
  if (ubIds.length < 2) return 0;

  const ph = ubIds.map(() => "?").join(",");
  const [ubs] = await conn.query(
    `SELECT id, latitud, longitud FROM ubicaciones WHERE id IN (${ph})`,
    ubIds,
  );
  const mapaUb = new Map(ubs.map((u) => [Number(u.id), u]));

  let total = 0;
  for (let i = 1; i < tramos.length; i++) {
    const uPrev = mapaUb.get(Number(tramos[i - 1].ubicacion_id));
    const uCurr = mapaUb.get(Number(tramos[i].ubicacion_id));
    if (uPrev && uCurr) {
      total += calcularDistanciaKm(
        uPrev.latitud,
        uPrev.longitud,
        uCurr.latitud,
        uCurr.longitud,
      );
    }
  }
  return Number(total.toFixed(2));
}

function resolverTipoParada(t, idx, totalTramos) {
  const raw = String(t.tipo_parada || "").toUpperCase();
  if (TIPOS_PARADA_VALIDOS.has(raw)) {
    return raw;
  }
  if (idx === 0) return "SOLO_SALIDA";
  if (idx === totalTramos - 1) return "LLEGADA";
  return "DESCARGA";
}

async function guardarTramosYCargas(conn, viajeId, tramos = [], cargas = []) {
  await conn.query("DELETE FROM viaje_cargas WHERE viaje_id = ?", [viajeId]);
  await conn.query("DELETE FROM viaje_recorrido WHERE viaje_id = ?", [viajeId]);

  const recorridoIdsPorIndice = [];
  const validos = tramos.filter((t) => Boolean(t.ubicacion_id));

  for (let i = 0; i < validos.length; i++) {
    const t = validos[i];
    const orden = t.orden != null ? Number(t.orden) : i + 1;
    const tipoParada = resolverTipoParada(t, i, validos.length);

    const [resRec] = await conn.query(
      `
      INSERT INTO viaje_recorrido (
        viaje_id,
        ubicacion_id,
        cliente_id,
        orden,
        tipo_parada,
        numero_remito,
        observaciones
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
      [
        viajeId,
        Number(t.ubicacion_id),
        t.cliente_id ? Number(t.cliente_id) : null,
        orden,
        tipoParada,
        t.numero_remito?.trim() || null,
        t.observaciones?.trim() || null,
      ],
    );
    recorridoIdsPorIndice[i] = resRec.insertId;
  }

  for (const cg of cargas) {
    if (!cg.producto?.trim()) continue;
    const litrosNum = Number(cg.litros);
    if (Number.isNaN(litrosNum) || litrosNum <= 0) continue;

    const tipoMov = TIPOS_MOVIMIENTO_VALIDOS.has(
      String(cg.tipo || "").toUpperCase(),
    )
      ? String(cg.tipo).toUpperCase()
      : "CARGA";

    let recorridoId = cg.viaje_recorrido_id
      ? Number(cg.viaje_recorrido_id)
      : null;

    if (
      !recorridoId &&
      cg.tramo_index != null &&
      recorridoIdsPorIndice[Number(cg.tramo_index)]
    ) {
      recorridoId = recorridoIdsPorIndice[Number(cg.tramo_index)];
    }

    await conn.query(
      `
      INSERT INTO viaje_cargas (
        viaje_id,
        viaje_recorrido_id,
        tipo,
        producto,
        litros
      ) VALUES (?, ?, ?, ?, ?)
      `,
      [viajeId, recorridoId, tipoMov, cg.producto.trim(), litrosNum],
    );
  }
}

export const listarViajes = async (req, res) => {
  try {
    const { estado, cliente_id, camion_id, chofer_id } = req.query;
    const condiciones = [];
    const params = [];

    if (estado && ESTADOS_VALIDOS.has(String(estado).toUpperCase())) {
      condiciones.push("v.estado = ?");
      params.push(String(estado).toUpperCase());
    }
    if (cliente_id) {
      condiciones.push("v.cliente_id = ?");
      params.push(Number(cliente_id));
    }
    if (camion_id) {
      condiciones.push("v.camion_id = ?");
      params.push(Number(camion_id));
    }
    if (chofer_id) {
      condiciones.push("v.chofer_id = ?");
      params.push(Number(chofer_id));
    }

    const whereSql =
      condiciones.length > 0 ? `WHERE ${condiciones.join(" AND ")}` : "";

    const [rows] = await pool.query(
      `
      SELECT
        v.*,
        c.nombre AS cliente_nombre,
        c.razon_social AS cliente_razon_social,
        cm.patente AS camion_patente,
        cm.marca_modelo AS camion_modelo,
        ch.nombre AS chofer_nombre,
        ch.apellido AS chofer_apellido
      FROM viajes v
      LEFT JOIN clientes c ON c.id = v.cliente_id
      LEFT JOIN camiones cm ON cm.id = v.camion_id
      LEFT JOIN choferes ch ON ch.id = v.chofer_id
      ${whereSql}
      ORDER BY v.fecha_inicio_viaje DESC, v.id DESC
      `,
      params,
    );

    const completos = await adjuntarDetallesViajes(rows);
    res.json(completos);
  } catch (err) {
    res.status(500).json({ error: err.message || "Error al listar viajes" });
  }
};

export const obtenerViaje = async (req, res) => {
  try {
    const { id } = req.params;
    const [[viaje]] = await pool.query(
      `
      SELECT
        v.*,
        c.nombre AS cliente_nombre,
        c.razon_social AS cliente_razon_social,
        cm.patente AS camion_patente,
        cm.marca_modelo AS camion_modelo,
        ch.nombre AS chofer_nombre,
        ch.apellido AS chofer_apellido
      FROM viajes v
      LEFT JOIN clientes c ON c.id = v.cliente_id
      LEFT JOIN camiones cm ON cm.id = v.camion_id
      LEFT JOIN choferes ch ON ch.id = v.chofer_id
      WHERE v.id = ?
      `,
      [id],
    );

    if (!viaje) {
      return res.status(404).json({ error: "Viaje no encontrado" });
    }

    const [completo] = await adjuntarDetallesViajes([viaje]);
    res.json(completo);
  } catch (err) {
    res.status(500).json({ error: err.message || "Error al obtener viaje" });
  }
};

export const crearViaje = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const {
      fecha_inicio_viaje,
      fecha_fin_viaje,
      cliente_id,
      camion_id,
      chofer_id,
      numero_orden,
      kilometros_totales,
      km_facturables,
      km_zona_fria,
      km_ruta_general,
      tipo_cobro,
      precio_km_ruta,
      precio_km_zona_fria,
      precio_litro,
      precio_metro_cubico,
      importe_estimado,
      iva_porcentaje,
      iva_monto,
      crear_prefactura,
      estado,
      observaciones,
      recorrido = [],
      cargas = [],
    } = req.body;

    if (!fecha_inicio_viaje || !camion_id || !chofer_id) {
      conn.release();
      return res.status(400).json({
        error: "Fecha de inicio, camión y chofer son obligatorios",
      });
    }

    const estadoFinal = ESTADOS_VALIDOS.has(String(estado || "").toUpperCase())
      ? String(estado).toUpperCase()
      : "PROGRAMADO";

    await conn.beginTransaction();

    const kmCalculados =
      kilometros_totales !== "" && kilometros_totales != null
        ? Number(kilometros_totales) || 0
        : await calcularKmTotalesDesdeTramos(conn, recorrido);

    const kmFacturablesFinal =
      km_facturables !== "" &&
      km_facturables !== undefined &&
      km_facturables !== null
        ? Math.max(0, Number(km_facturables) || 0)
        : calcularKmFacturablesDesdeTramos(recorrido, cargas);

    const kmFriaFinal =
      km_zona_fria !== "" && km_zona_fria != null
        ? Math.min(kmCalculados, Math.max(0, Number(km_zona_fria) || 0))
        : 0;

    const kmRutaFinal =
      km_ruta_general !== "" && km_ruta_general != null
        ? Math.max(0, Number(km_ruta_general) || 0)
        : Math.max(0, Number((kmFacturablesFinal - kmFriaFinal).toFixed(2)));

    const totalLitrosCargados = Array.isArray(cargas)
      ? cargas
          .filter((c) => !c.tipo || String(c.tipo).toUpperCase() === "CARGA")
          .reduce((acc, c) => acc + (Number(c.litros) || 0), 0)
      : 0;

    const tipoCobroFinal = normalizarTipoCobro(tipo_cobro);
    const pKmRuta =
      precio_km_ruta !== "" && precio_km_ruta != null
        ? Number(precio_km_ruta)
        : null;
    const pKmFria =
      precio_km_zona_fria !== "" && precio_km_zona_fria != null
        ? Number(precio_km_zona_fria)
        : null;
    const pLitro =
      precio_litro !== "" && precio_litro != null ? Number(precio_litro) : null;
    const pM3 =
      precio_metro_cubico !== "" && precio_metro_cubico != null
        ? Number(precio_metro_cubico)
        : null;

    const importeFinal = calcularImporteViaje({
      tipoCobro: tipoCobroFinal,
      kmRutaGeneral: kmRutaFinal,
      kmZonaFria: kmFriaFinal,
      precioKmRuta: pKmRuta,
      precioKmZonaFria: pKmFria,
      totalLitros: totalLitrosCargados,
      precioLitro: pLitro,
      precioMetroCubico: pM3,
      importeEnviado: importe_estimado,
    });

    const [result] = await conn.query(
      `
      INSERT INTO viajes (
        fecha_inicio_viaje,
        fecha_fin_viaje,
        cliente_id,
        camion_id,
        chofer_id,
        numero_orden,
        kilometros_totales,
        km_facturables,
        km_zona_fria,
        km_ruta_general,
        tipo_cobro,
        precio_km_ruta,
        precio_km_zona_fria,
        precio_litro,
        precio_metro_cubico,
        estado,
        observaciones
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        fecha_inicio_viaje,
        fecha_fin_viaje || null,
        cliente_id ? Number(cliente_id) : null,
        Number(camion_id),
        Number(chofer_id),
        numero_orden?.trim() || null,
        kmCalculados,
        kmFacturablesFinal,
        kmFriaFinal,
        kmRutaFinal,
        tipoCobroFinal,
        pKmRuta,
        pKmFria,
        pLitro,
        pM3,
        estadoFinal,
        observaciones?.trim() || null,
      ],
    );

    const viajeId = result.insertId;
    await guardarTramosYCargas(conn, viajeId, recorrido, cargas);

    let prefacturaId = null;
    if (cliente_id && crear_prefactura !== false) {
      const importeNeto = Number(importeFinal.toFixed(2));
      const ivaPct =
        iva_porcentaje !== undefined && iva_porcentaje !== null
          ? Number(iva_porcentaje)
          : 21;
      const ivaMontoFinal =
        iva_monto !== undefined && iva_monto !== null
          ? Number(Number(iva_monto).toFixed(2))
          : Number(((importeNeto * ivaPct) / 100).toFixed(2));
      const importeTotal = Number((importeNeto + ivaMontoFinal).toFixed(2));

      const [resPf] = await conn.query(
        `
        INSERT INTO prefacturas
         (cliente_id, fecha_emision, periodo_desde, periodo_hasta, importe_neto, iva_monto, estado_cobro, importe_total, estado, observaciones)
        VALUES (?, ?, ?, ?, ?, ?, 'PENDIENTE', ?, 'BORRADOR', ?)
        `,
        [
          Number(cliente_id),
          fecha_inicio_viaje,
          fecha_inicio_viaje,
          fecha_fin_viaje || fecha_inicio_viaje,
          importeNeto,
          ivaMontoFinal,
          importeTotal,
          numero_orden?.trim()
            ? `Orden ${numero_orden.trim()}`
            : `Viaje #${viajeId}`,
        ],
      );
      prefacturaId = resPf.insertId;

      await conn.query(
        `INSERT INTO prefactura_viajes (prefactura_id, viaje_id, importe) VALUES (?, ?, ?)`,
        [prefacturaId, viajeId, importeTotal],
      );
    }

    const meta = await obtenerResumenViaje(conn, viajeId);
    const detalle = [
      "Cargar viaje",
      meta?.cliente_nombre || null,
      meta?.camion_patente ? `Camión ${meta.camion_patente}` : null,
      meta?.chofer_nombre ? `Chofer ${meta.chofer_nombre}` : null,
      `${kmFacturablesFinal} km fact. / ${kmCalculados} km tot.`,
      `$${importeFinal}`,
      prefacturaId ? `Prefactura #${prefacturaId}` : null,
    ]
      .filter(Boolean)
      .join(" · ");

    await registrarAuditoria(conn, {
      usuarioId: req.user?.id,
      tabla: "viajes",
      registroId: viajeId,
      accion: "CREAR",
      detalle,
    });

    await conn.commit();

    const [[creado]] = await conn.query("SELECT * FROM viajes WHERE id = ?", [
      viajeId,
    ]);
    const [completo] = await adjuntarDetallesViajes([creado]);
    res.status(201).json({ ...completo, prefactura_id: prefacturaId });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message || "Error al crear viaje" });
  } finally {
    conn.release();
  }
};

export const actualizarViaje = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    const [[existente]] = await conn.query(
      "SELECT * FROM viajes WHERE id = ?",
      [id],
    );
    if (!existente) {
      conn.release();
      return res.status(404).json({ error: "Viaje no encontrado" });
    }

    const {
      fecha_inicio_viaje,
      fecha_fin_viaje,
      cliente_id,
      camion_id,
      chofer_id,
      numero_orden,
      kilometros_totales,
      km_facturables,
      km_zona_fria,
      km_ruta_general,
      tipo_cobro,
      precio_km_ruta,
      precio_km_zona_fria,
      precio_litro,
      precio_metro_cubico,
      importe_estimado,
      iva_porcentaje,
      estado,
      observaciones,
      recorrido,
      cargas,
    } = req.body;

    const estadoFinal = ESTADOS_VALIDOS.has(String(estado || "").toUpperCase())
      ? String(estado).toUpperCase()
      : existente.estado;

    await conn.beginTransaction();

    const kmFinal =
      kilometros_totales !== "" && kilometros_totales != null
        ? Number(kilometros_totales) || 0
        : Array.isArray(recorrido)
          ? await calcularKmTotalesDesdeTramos(conn, recorrido)
          : Number(existente.kilometros_totales || 0);

    const kmFacturablesFinal =
      km_facturables !== "" &&
      km_facturables !== undefined &&
      km_facturables !== null
        ? Math.max(0, Number(km_facturables) || 0)
        : Array.isArray(recorrido)
          ? calcularKmFacturablesDesdeTramos(recorrido, cargas || [])
          : Number(existente.km_facturables ?? kmFinal);

    const kmFriaFinal =
      km_zona_fria !== "" && km_zona_fria !== undefined && km_zona_fria !== null
        ? Math.min(kmFacturablesFinal, Math.max(0, Number(km_zona_fria) || 0))
        : Number(existente.km_zona_fria || 0);

    const kmRutaFinal =
      km_ruta_general !== "" &&
      km_ruta_general !== undefined &&
      km_ruta_general !== null
        ? Math.max(0, Number(km_ruta_general) || 0)
        : Math.max(0, Number((kmFacturablesFinal - kmFriaFinal).toFixed(2)));

    let totalLitrosCargados = 0;
    if (Array.isArray(cargas)) {
      totalLitrosCargados = cargas
        .filter((c) => !c.tipo || String(c.tipo).toUpperCase() === "CARGA")
        .reduce((acc, c) => acc + (Number(c.litros) || 0), 0);
    } else {
      const [[prevCargas]] = await conn.query(
        `SELECT COALESCE(SUM(litros), 0) AS total
         FROM viaje_cargas
         WHERE viaje_id = ? AND tipo = 'CARGA'`,
        [id],
      );
      totalLitrosCargados = Number(prevCargas?.total || 0);
    }

    const tipoCobroFinal =
      tipo_cobro !== undefined
        ? normalizarTipoCobro(tipo_cobro)
        : normalizarTipoCobro(existente.tipo_cobro);

    const pKmRuta =
      precio_km_ruta !== undefined
        ? precio_km_ruta !== "" && precio_km_ruta !== null
          ? Number(precio_km_ruta)
          : null
        : existente.precio_km_ruta;

    const pKmFria =
      precio_km_zona_fria !== undefined
        ? precio_km_zona_fria !== "" && precio_km_zona_fria !== null
          ? Number(precio_km_zona_fria)
          : null
        : existente.precio_km_zona_fria;

    const pLitro =
      precio_litro !== undefined
        ? precio_litro !== "" && precio_litro !== null
          ? Number(precio_litro)
          : null
        : existente.precio_litro;

    const pM3 =
      precio_metro_cubico !== undefined
        ? precio_metro_cubico !== "" && precio_metro_cubico !== null
          ? Number(precio_metro_cubico)
          : null
        : existente.precio_metro_cubico;

    const importeFinal = calcularImporteViaje({
      tipoCobro: tipoCobroFinal,
      kmRutaGeneral: kmRutaFinal,
      kmZonaFria: kmFriaFinal,
      precioKmRuta: pKmRuta,
      precioKmZonaFria: pKmFria,
      totalLitros: totalLitrosCargados,
      precioLitro: pLitro,
      precioMetroCubico: pM3,
      importeEnviado: importe_estimado,
    });

    await conn.query(
      `
      UPDATE viajes
      SET
        fecha_inicio_viaje = ?,
        fecha_fin_viaje = ?,
        cliente_id = ?,
        camion_id = ?,
        chofer_id = ?,
        numero_orden = ?,
        kilometros_totales = ?,
        km_facturables = ?,
        km_zona_fria = ?,
        km_ruta_general = ?,
        tipo_cobro = ?,
        precio_km_ruta = ?,
        precio_km_zona_fria = ?,
        precio_litro = ?,
        precio_metro_cubico = ?,
        estado = ?,
        observaciones = ?
      WHERE id = ?
      `,
      [
        fecha_inicio_viaje || existente.fecha_inicio_viaje,
        fecha_fin_viaje !== undefined
          ? fecha_fin_viaje || null
          : existente.fecha_fin_viaje,
        cliente_id !== undefined
          ? cliente_id
            ? Number(cliente_id)
            : null
          : existente.cliente_id,
        camion_id ? Number(camion_id) : existente.camion_id,
        chofer_id ? Number(chofer_id) : existente.chofer_id,
        numero_orden !== undefined
          ? numero_orden?.trim() || null
          : existente.numero_orden,
        kmFinal,
        kmFacturablesFinal,
        kmFriaFinal,
        kmRutaFinal,
        tipoCobroFinal,
        pKmRuta,
        pKmFria,
        pLitro,
        pM3,
        estadoFinal,
        observaciones !== undefined
          ? observaciones?.trim() || null
          : existente.observaciones,
        id,
      ],
    );

    if (Array.isArray(recorrido)) {
      await guardarTramosYCargas(
        conn,
        id,
        recorrido,
        Array.isArray(cargas) ? cargas : [],
      );
    }

    const clienteFinal =
      cliente_id !== undefined
        ? cliente_id
          ? Number(cliente_id)
          : null
        : existente.cliente_id;

    const importeNeto = Number(importeFinal.toFixed(2));
    const ivaPct =
      iva_porcentaje !== undefined && iva_porcentaje !== null
        ? Number(iva_porcentaje)
        : 21;
    const ivaMontoFinal = Number(((importeNeto * ivaPct) / 100).toFixed(2));
    const importeTotal = Number((importeNeto + ivaMontoFinal).toFixed(2));
    const fechaIni = fecha_inicio_viaje || existente.fecha_inicio_viaje;
    const fechaFin =
      fecha_fin_viaje !== undefined
        ? fecha_fin_viaje || fechaIni
        : existente.fecha_fin_viaje || fechaIni;

    const [links] = await conn.query(
      `SELECT pv.id, pv.prefactura_id, p.estado, p.numero_factura_arca
       FROM prefactura_viajes pv
       INNER JOIN prefacturas p ON p.id = pv.prefactura_id
       WHERE pv.viaje_id = ?`,
      [id],
    );

    if (clienteFinal) {
      if (links.length > 0) {
        const link = links[0];
        if (link.estado === "BORRADOR" && !link.numero_factura_arca) {
          await conn.query(
            `UPDATE prefacturas
             SET cliente_id = ?, fecha_emision = ?, periodo_desde = ?, periodo_hasta = ?,
                 importe_neto = ?, iva_monto = ?, importe_total = ?
             WHERE id = ?`,
            [
              clienteFinal,
              fechaIni,
              fechaIni,
              fechaFin,
              importeNeto,
              ivaMontoFinal,
              importeTotal,
              link.prefactura_id,
            ],
          );
          await conn.query(
            `UPDATE prefactura_viajes SET importe = ? WHERE id = ?`,
            [importeNeto, link.id],
          );
        }
      } else {
        const [resPf] = await conn.query(
          `INSERT INTO prefacturas
           (cliente_id, fecha_emision, periodo_desde, periodo_hasta, importe_neto, iva_monto, estado_cobro, importe_total, estado, observaciones)
           VALUES (?, ?, ?, ?, ?, ?, 'PENDIENTE', ?, 'BORRADOR', ?)`,
          [
            clienteFinal,
            fechaIni,
            fechaIni,
            fechaFin,
            importeNeto,
            ivaMontoFinal,
            importeTotal,
            `Viaje #${id}`,
          ],
        );
        await conn.query(
          `INSERT INTO prefactura_viajes (prefactura_id, viaje_id, importe) VALUES (?, ?, ?)`,
          [resPf.insertId, id, importeNeto],
        );
      }
    } else if (links.length > 0) {
      for (const link of links) {
        if (link.estado === "BORRADOR" && !link.numero_factura_arca) {
          await conn.query("DELETE FROM prefactura_viajes WHERE id = ?", [
            link.id,
          ]);
          const [[cnt]] = await conn.query(
            "SELECT COUNT(*) AS total FROM prefactura_viajes WHERE prefactura_id = ?",
            [link.prefactura_id],
          );
          if (Number(cnt?.total || 0) === 0) {
            await conn.query("DELETE FROM prefacturas WHERE id = ?", [
              link.prefactura_id,
            ]);
          }
        }
      }
    }

    const meta = await obtenerResumenViaje(conn, id);
    const detalle = [
      "Editar viaje",
      meta?.cliente_nombre || null,
      meta?.camion_patente ? `Camión ${meta.camion_patente}` : null,
      meta?.chofer_nombre ? `Chofer ${meta.chofer_nombre}` : null,
      estadoFinal,
      `$${importeFinal}`,
    ]
      .filter(Boolean)
      .join(" · ");

    await registrarAuditoria(conn, {
      usuarioId: req.user?.id,
      tabla: "viajes",
      registroId: Number(id),
      accion: "EDITAR",
      detalle,
    });

    await conn.commit();

    const [[actualizado]] = await conn.query(
      "SELECT * FROM viajes WHERE id = ?",
      [id],
    );
    const [completo] = await adjuntarDetallesViajes([actualizado]);
    res.json(completo);
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message || "Error al actualizar viaje" });
  } finally {
    conn.release();
  }
};

export const cambiarEstadoViaje = async (req, res) => {
  try {
    const { id } = req.params;
    const estadoNuevo = String(req.body?.estado || "").toUpperCase();

    if (!ESTADOS_VALIDOS.has(estadoNuevo)) {
      return res.status(400).json({
        error: "Estado inválido. Use PROGRAMADO, EN_PROCESO o FINALIZADO",
      });
    }

    const fechaFinSql =
      estadoNuevo === "FINALIZADO"
        ? ", fecha_fin_viaje = COALESCE(fecha_fin_viaje, CURDATE())"
        : "";

    const [result] = await pool.query(
      `UPDATE viajes SET estado = ?${fechaFinSql} WHERE id = ?`,
      [estadoNuevo, id],
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Viaje no encontrado" });
    }

    const meta = await obtenerResumenViaje(pool, id);
    const detalle = [
      "Estado de viaje",
      meta?.cliente_nombre || null,
      meta?.camion_patente ? `Camión ${meta.camion_patente}` : null,
      estadoNuevo,
    ]
      .filter(Boolean)
      .join(" · ");

    await registrarAuditoria(pool, {
      usuarioId: req.user?.id,
      tabla: "viajes",
      registroId: Number(id),
      accion: "EDITAR",
      detalle,
    });

    const [[viaje]] = await pool.query("SELECT * FROM viajes WHERE id = ?", [
      id,
    ]);
    res.json(viaje);
  } catch (err) {
    res.status(500).json({ error: err.message || "Error al cambiar estado" });
  }
};

export const eliminarViaje = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const { id } = req.params;
    await conn.beginTransaction();

    const meta = await obtenerResumenViaje(conn, id);
    const [[viaje]] = await conn.query(
      "SELECT id, numero_orden, fecha_inicio_viaje FROM viajes WHERE id = ?",
      [id],
    );
    if (!viaje) {
      await conn.rollback();
      return res.status(404).json({ error: "Viaje no encontrado" });
    }

    const [links] = await conn.query(
      `SELECT pv.prefactura_id, p.estado, p.numero_factura_arca
       FROM prefactura_viajes pv
       INNER JOIN prefacturas p ON p.id = pv.prefactura_id
       WHERE pv.viaje_id = ?`,
      [id],
    );

    await conn.query("DELETE FROM prefactura_viajes WHERE viaje_id = ?", [id]);
    await conn.query("DELETE FROM viaje_cargas WHERE viaje_id = ?", [id]);
    await conn.query("DELETE FROM viaje_recorrido WHERE viaje_id = ?", [id]);

    for (const link of links) {
      if (link.estado === "BORRADOR" && !link.numero_factura_arca) {
        const [[cnt]] = await conn.query(
          "SELECT COUNT(*) AS total FROM prefactura_viajes WHERE prefactura_id = ?",
          [link.prefactura_id],
        );
        if (Number(cnt?.total || 0) === 0) {
          await conn.query("DELETE FROM prefacturas WHERE id = ?", [
            link.prefactura_id,
          ]);
        }
      }
    }

    const [result] = await conn.query("DELETE FROM viajes WHERE id = ?", [id]);
    if (result.affectedRows === 0) {
      await conn.rollback();
      return res.status(404).json({ error: "Viaje no encontrado" });
    }

    const detalle = [
      "Eliminar viaje",
      meta?.cliente_nombre || null,
      meta?.camion_patente ? `Camión ${meta.camion_patente}` : null,
      meta?.chofer_nombre ? `Chofer ${meta.chofer_nombre}` : null,
      viaje.numero_orden ? `Orden ${viaje.numero_orden}` : null,
    ]
      .filter(Boolean)
      .join(" · ");

    await registrarAuditoria(conn, {
      usuarioId: req.user?.id,
      tabla: "viajes",
      registroId: Number(id),
      accion: "ELIMINAR",
      detalle,
    });

    await conn.commit();
    res.json({ ok: true, id: Number(id) });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message || "Error al eliminar viaje" });
  } finally {
    conn.release();
  }
};

export const actualizarPuntoRecorrido = async (req, res) => {
  try {
    const { viajeId, paradaId } = req.params;
    const { observaciones, numero_remito } = req.body;

    const [[parada]] = await pool.query(
      "SELECT * FROM viaje_recorrido WHERE id = ? AND viaje_id = ?",
      [paradaId, viajeId],
    );

    if (!parada) {
      return res
        .status(404)
        .json({ error: "Punto de recorrido no encontrado" });
    }

    const obsFinal =
      observaciones !== undefined
        ? String(observaciones).trim() || null
        : parada.observaciones;

    const esDescarga =
      String(parada.tipo_parada || "").toUpperCase() === "DESCARGA";

    const remitoFinal =
      esDescarga && numero_remito !== undefined
        ? String(numero_remito).trim() || null
        : parada.numero_remito;

    await pool.query(
      `
      UPDATE viaje_recorrido
      SET observaciones = ?, numero_remito = ?
      WHERE id = ? AND viaje_id = ?
      `,
      [obsFinal, remitoFinal, paradaId, viajeId],
    );

    const [[ub]] = await pool.query(
      "SELECT nombre FROM ubicaciones WHERE id = ?",
      [parada.ubicacion_id],
    );
    const meta = await obtenerResumenViaje(pool, viajeId);
    const detalle = [
      "Actualizar parada",
      ub?.nombre || null,
      meta?.cliente_nombre || null,
      remitoFinal ? `Remito ${remitoFinal}` : null,
    ]
      .filter(Boolean)
      .join(" · ");

    await registrarAuditoria(pool, {
      usuarioId: req.user?.id,
      tabla: "viajes",
      registroId: Number(viajeId),
      accion: "EDITAR",
      detalle,
    });

    const [[actualizada]] = await pool.query(
      "SELECT * FROM viaje_recorrido WHERE id = ?",
      [paradaId],
    );

    res.json(actualizada);
  } catch (err) {
    res
      .status(500)
      .json({ error: err.message || "Error al actualizar el punto del viaje" });
  }
};

export const listarDistancias = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `
      SELECT
        d.id,
        d.ubicacion_origen_id,
        d.ubicacion_destino_id,
        d.km_totales,
        d.km_zona_fria,
        d.observaciones,
        d.updated_at,
        uo.nombre AS origen_nombre,
        uo.localidad AS origen_localidad,
        ud.nombre AS destino_nombre,
        ud.localidad AS destino_localidad
      FROM distancias d
      INNER JOIN ubicaciones uo ON uo.id = d.ubicacion_origen_id
      INNER JOIN ubicaciones ud ON ud.id = d.ubicacion_destino_id
      ORDER BY uo.nombre ASC, ud.nombre ASC
      `,
    );
    res.json(rows);
  } catch (err) {
    res
      .status(500)
      .json({ error: err.message || "Error al listar distancias" });
  }
};

export const guardarDistancia = async (req, res) => {
  try {
    const origenId = Number(req.body?.ubicacion_origen_id);
    const destinoId = Number(req.body?.ubicacion_destino_id);
    const kmTotales = Number(req.body?.km_totales);
    const kmZonaFriaRaw =
      req.body?.km_zona_fria === "" || req.body?.km_zona_fria == null
        ? 0
        : Number(req.body?.km_zona_fria);
    const observaciones =
      req.body?.observaciones != null
        ? String(req.body.observaciones).trim() || null
        : null;
    const esSugerido = req.body?.es_sugerido === true;

    if (!origenId || !destinoId) {
      return res
        .status(400)
        .json({ error: "Origen y destino son obligatorios" });
    }
    if (origenId === destinoId) {
      return res
        .status(400)
        .json({ error: "El origen y el destino deben ser distintos" });
    }
    if (Number.isNaN(kmTotales) || kmTotales < 0) {
      return res.status(400).json({
        error: "Los km totales deben ser un número mayor o igual a 0",
      });
    }

    const kmZonaFria = Number.isNaN(kmZonaFriaRaw)
      ? 0
      : Math.min(kmTotales, Math.max(0, kmZonaFriaRaw));

    const [ubRows] = await pool.query(
      "SELECT id, nombre FROM ubicaciones WHERE id IN (?, ?)",
      [origenId, destinoId],
    );
    if (ubRows.length < 2) {
      return res
        .status(404)
        .json({ error: "Alguna de las ubicaciones no existe" });
    }

    const [[existente]] = await pool.query(
      `SELECT id, km_totales, km_zona_fria
       FROM distancias
       WHERE ubicacion_origen_id = ? AND ubicacion_destino_id = ?
       LIMIT 1`,
      [origenId, destinoId],
    );

    if (existente) {
      return res.status(409).json({
        error:
          "Ya existe una distancia guardada entre estos dos puntos. Usá editar para actualizarla.",
        distancia_existente: existente,
      });
    }

    if (esSugerido) {
      return res.status(400).json({
        error:
          "Confirmá o editá la distancia sugerida antes de guardarla en el catálogo.",
      });
    }

    const [ins] = await pool.query(
      `
      INSERT INTO distancias (
        ubicacion_origen_id,
        ubicacion_destino_id,
        km_totales,
        km_zona_fria,
        observaciones
      ) VALUES (?, ?, ?, ?, ?)
      `,
      [
        origenId,
        destinoId,
        Number(kmTotales.toFixed(2)),
        Number(kmZonaFria.toFixed(2)),
        observaciones,
      ],
    );

    const [[registro]] = await pool.query(
      `
      SELECT
        d.*,
        uo.nombre AS origen_nombre,
        ud.nombre AS destino_nombre
      FROM distancias d
      INNER JOIN ubicaciones uo ON uo.id = d.ubicacion_origen_id
      INNER JOIN ubicaciones ud ON ud.id = d.ubicacion_destino_id
      WHERE d.id = ?
      `,
      [ins.insertId],
    );

    await registrarAuditoria(pool, {
      usuarioId: req.user?.id,
      tabla: "distancias",
      registroId: registro.id,
      accion: "CREAR",
      detalle: `Distancia ${registro.origen_nombre} -> ${registro.destino_nombre}: ${registro.km_totales} km (fría: ${registro.km_zona_fria} km)`,
    });

    res.status(201).json(registro);
  } catch (err) {
    if (err?.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        error: "Ya existe una distancia guardada entre estos dos puntos.",
      });
    }
    res
      .status(500)
      .json({ error: err.message || "Error al guardar distancia" });
  }
};

export const actualizarDistancia = async (req, res) => {
  try {
    const { id } = req.params;
    const [[actual]] = await pool.query(
      "SELECT * FROM distancias WHERE id = ?",
      [id],
    );
    if (!actual) {
      return res.status(404).json({ error: "Distancia no encontrada" });
    }

    const kmTotales =
      req.body?.km_totales !== undefined && req.body?.km_totales !== ""
        ? Number(req.body.km_totales)
        : Number(actual.km_totales);
    if (Number.isNaN(kmTotales) || kmTotales < 0) {
      return res.status(400).json({
        error: "Los km totales deben ser un número mayor o igual a 0",
      });
    }

    const kmZonaFriaRaw =
      req.body?.km_zona_fria !== undefined && req.body?.km_zona_fria !== ""
        ? Number(req.body.km_zona_fria)
        : Number(actual.km_zona_fria || 0);
    const kmZonaFria = Number.isNaN(kmZonaFriaRaw)
      ? 0
      : Math.min(kmTotales, Math.max(0, kmZonaFriaRaw));

    const observaciones =
      req.body?.observaciones !== undefined
        ? String(req.body.observaciones).trim() || null
        : actual.observaciones;

    await pool.query(
      `
      UPDATE distancias
      SET km_totales = ?, km_zona_fria = ?, observaciones = ?
      WHERE id = ?
      `,
      [
        Number(kmTotales.toFixed(2)),
        Number(kmZonaFria.toFixed(2)),
        observaciones,
        id,
      ],
    );

    const [[registro]] = await pool.query(
      `
      SELECT
        d.*,
        uo.nombre AS origen_nombre,
        ud.nombre AS destino_nombre
      FROM distancias d
      INNER JOIN ubicaciones uo ON uo.id = d.ubicacion_origen_id
      INNER JOIN ubicaciones ud ON ud.id = d.ubicacion_destino_id
      WHERE d.id = ?
      `,
      [id],
    );

    await registrarAuditoria(pool, {
      usuarioId: req.user?.id,
      tabla: "distancias",
      registroId: registro.id,
      accion: "EDITAR",
      detalle: `Distancia ${registro.origen_nombre} -> ${registro.destino_nombre}: ${registro.km_totales} km (fría: ${registro.km_zona_fria} km)`,
    });

    res.json(registro);
  } catch (err) {
    res
      .status(500)
      .json({ error: err.message || "Error al actualizar distancia" });
  }
};

export const eliminarDistancia = async (req, res) => {
  try {
    const { id } = req.params;
    const [[existente]] = await pool.query(
      `
      SELECT
        d.id,
        uo.nombre AS origen_nombre,
        ud.nombre AS destino_nombre
      FROM distancias d
      LEFT JOIN ubicaciones uo ON uo.id = d.ubicacion_origen_id
      LEFT JOIN ubicaciones ud ON ud.id = d.ubicacion_destino_id
      WHERE d.id = ?
      `,
      [id],
    );

    if (!existente) {
      return res.status(404).json({ error: "Distancia no encontrada" });
    }

    await pool.query("DELETE FROM distancias WHERE id = ?", [id]);

    await registrarAuditoria(pool, {
      usuarioId: req.user?.id,
      tabla: "distancias",
      registroId: Number(id),
      accion: "ELIMINAR",
      detalle: `Eliminar distancia ${existente.origen_nombre || id} -> ${existente.destino_nombre || ""}`,
    });

    res.json({ ok: true, id: Number(id) });
  } catch (err) {
    res
      .status(500)
      .json({ error: err.message || "Error al eliminar distancia" });
  }
};
