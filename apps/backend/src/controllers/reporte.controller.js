export { createReporte } from '../bootstrap/reportes-creacion.js';

export { getReportes, getMisReportes, getReporteById, getTrendingReportes } from '../bootstrap/reportes-lectura.js';
import { ReporteModel } from "../models/reporte.model.js";
import ExcelJS from 'exceljs';
import fs from 'node:fs/promises';


import { EntidadModel } from '../models/entidad.model.js';


import { clasificarImagen, sugerirContenidoDesdeImagen } from '../services/clasificacion.service.js';

import { errorResponse, successResponse } from '../utils/response.js';

import { validateUploadedFilesContent } from '../../middlewares/upload.middleware.js';

const getEntidadIdFromUser = (user) => Number(user?.id_entidad ?? user?.entidad_id);

const getEntidadActivaIdFromUser = async (user) => {
  const idEntidad = getEntidadIdFromUser(user);
  if (!idEntidad) return null;

  const entidad = await EntidadModel.findActiveAllowedByIdOrCodigo({ id_entidad: idEntidad });
  return entidad?.id_entidad ?? null;
};

const toCsvValue = (value) => {
  if (value === null || value === undefined) return '';
  const raw = String(value);
  const escaped = raw.replace(/"/g, '""');
  return /[",\n\r]/.test(raw) ? `"${escaped}"` : escaped;
};

const normalizeHasta = (value) => {
  if (!value) return value;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value} 23:59:59` : value;
};

const parseAnalyticsLimit = (value, defaultValue = 12, maxValue = 60) => {
  const parsed = parseInt(value, 10);
  if (Number.isNaN(parsed)) return defaultValue;
  return Math.max(1, Math.min(maxValue, parsed));
};

const getUploadedFiles = (req) => ([
  ...(req.file ? [req.file] : []),
  ...(Array.isArray(req.files) ? req.files : []),
  ...(Array.isArray(req.files?.file) ? req.files.file : []),
  ...(Array.isArray(req.files?.files) ? req.files.files : []),
]);

const validateReporteEvidenceFiles = (files) => {
  if (files.length > 10) {
    return 'Solo puedes adjuntar hasta 10 evidencias por reporte.';
  }

  const videoCount = files.filter((file) => file.mimetype?.startsWith('video/')).length;
  if (videoCount > 1) {
    return 'Solo puedes adjuntar un video por reporte.';
  }

  return validateUploadedFilesContent(files);
};

export const sugerirContenidoReporte = async (req, res, next) => {
  try {
    const files = getUploadedFiles(req);

    if (files.length === 0) {
      return errorResponse(res, 'Debes adjuntar al menos una imagen para generar la sugerencia.', 400);
    }

    const firstImage = files.find((file) => file.mimetype?.startsWith('image/'));
    if (!firstImage) {
      return errorResponse(res, 'La sugerencia solo acepta imagenes.', 400);
    }

    const contenido = await sugerirContenidoDesdeImagen(firstImage, req.body?.categoria || null);

    return successResponse(
      res,
      contenido,
      'Contenido sugerido correctamente.'
    );
  } catch (error) {
    return next(error);
  }
};

export const exportReportes = async (req, res, next) => {
  try {
    const {
      format,
      tipo_contaminacion,
      estado,
      nivel_severidad,
      municipio,
      desde,
      hasta,
    } = req.query ?? {};

    const reportes = await ReporteModel.findForExport({
      tipo_contaminacion,
      estado,
      nivel_severidad,
      municipio,
      desde,
      hasta: normalizeHasta(hasta),
    });

    if (String(format).toLowerCase() === 'json') {
      return successResponse(
        res,
        { reportes },
        'Exportacion de reportes generada correctamente.'
      );
    }

    // ── XLSX branded export ──────────────────────────────────────────────────
    const SEVERITY_FILL = {
      critico: 'FFFDE8E8',
      alto:    'FFFFF3E0',
      medio:   'FFFFFDE7',
      bajo:    'FFF1F8E9',
    };
    const ESTADO_COLOR = {
      resuelto:    'FF388E3C',
      en_proceso:  'FFF57C00',
      en_revision: 'FFF57C00',
      rechazado:   'FFD32F2F',
      pendiente:   'FF757575',
    };

    const formatDate = (raw) => {
      if (!raw) return '';
      const d = new Date(raw);
      if (isNaN(d)) return String(raw);
      const pad = (n) => String(n).padStart(2, '0');
      return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };

    const wb = new ExcelJS.Workbook();
    wb.creator = 'GreenAlert';
    wb.created = new Date();

    const ws = wb.addWorksheet('Reportes', {
      views: [{ state: 'frozen', ySplit: 2 }],
    });

    const COLUMNS = [
      { header: 'Título',                width: 38 },
      { header: 'Tipo de contaminación', width: 24 },
      { header: 'Severidad',             width: 14 },
      { header: 'Estado',                width: 16 },
      { header: 'Municipio',             width: 20 },
      { header: 'Nombre autor',          width: 18 },
      { header: 'Apellido autor',        width: 18 },
      { header: 'Fecha creación',        width: 18 },
    ];

    const totalCols = COLUMNS.length;

    // Row 1 — branding header (merged across all columns)
    ws.mergeCells(1, 1, 1, totalCols);
    const brandCell = ws.getCell('A1');
    brandCell.value = `GreenAlert — Exportación de Reportes  ·  ${formatDate(new Date())}`;
    brandCell.font      = { bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
    brandCell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2E7D32' } };
    brandCell.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(1).height = 26;

    // Row 2 — column headers
    const headerRow = ws.getRow(2);
    COLUMNS.forEach((col, i) => {
      const cell = headerRow.getCell(i + 1);
      cell.value     = col.header;
      cell.font      = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
      cell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF388E3C' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border    = { bottom: { style: 'thin', color: { argb: 'FF1B5E20' } } };
      ws.getColumn(i + 1).width = col.width;
    });
    headerRow.height = 22;

    ws.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: totalCols } };

    // Data rows
    reportes.forEach((r) => {
      const row = ws.addRow([
        r.titulo,
        r.tipo_contaminacion,
        r.nivel_severidad,
        r.estado,
        r.municipio,
        r.autor_nombre,
        r.autor_apellido,
        formatDate(r.created_at),
      ]);
      row.height = 18;

      const bgArgb = SEVERITY_FILL[String(r.nivel_severidad ?? '').toLowerCase()] ?? 'FFFFFFFF';
      row.eachCell({ includeEmpty: true }, (cell) => {
        cell.fill      = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
        cell.alignment = { vertical: 'middle' };
      });

      const estadoColor = ESTADO_COLOR[String(r.estado ?? '').toLowerCase()];
      if (estadoColor) {
        row.getCell(4).font = { bold: true, color: { argb: estadoColor } };
      }
    });

    // Use writeBuffer to avoid stream corruption from compression middleware
    const buffer = await wb.xlsx.writeBuffer();
    const dateStr = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="greenalert_reportes_${dateStr}.xlsx"`);
    res.setHeader('Content-Length', buffer.length);
    return res.status(200).send(buffer);
  } catch (error) {
    return next(error);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await ReporteModel.getStats();
    return successResponse(res, { stats });
  } catch (error) {
    return next(error);
  }
};

export const getStatsByCategoria = async (req, res, next) => {
  try {
    const data = await ReporteModel.getStatsByCategoria();
    return successResponse(
      res,
      { data, total: data.length },
      'Estadisticas por categoria obtenidas correctamente.'
    );
  } catch (error) {
    return next(error);
  }
};

export const getStatsTimeline = async (req, res, next) => {
  try {
    const bucket = String(req.query.bucket ?? 'week').toLowerCase();

    if (!['week', 'month'].includes(bucket)) {
      return errorResponse(res, 'El parametro bucket debe ser week o month.', 400);
    }

    const limit = parseAnalyticsLimit(req.query.limit);
    const data = await ReporteModel.getStatsTimeline({ bucket, limit });

    return successResponse(
      res,
      { data, bucket, limit, total: data.length },
      'Timeline de reportes obtenido correctamente.'
    );
  } catch (error) {
    return next(error);
  }
};

export const getHeatmapPoints = async (req, res, next) => {
  try {
    const data = await ReporteModel.getHeatmapPoints();
    return successResponse(
      res,
      { data, total: data.length },
      'Puntos de heatmap obtenidos correctamente.'
    );
  } catch (error) {
    return next(error);
  }
};

export const getStatsIA = async (req, res, next) => {
  try {
    const data = await ReporteModel.getStatsIA({ dias: req.query?.dias });
    return successResponse(
      res,
      { data },
      'Estadisticas IA obtenidas correctamente.'
    );
  } catch (error) {
    return next(error);
  }
};

export const getZonasRiesgo = async (req, res, next) => {
  try {
    const zonas = await ReporteModel.getZonasRiesgo({
      dias: req.query?.dias,
      min_score: req.query?.min_score,
    });

    return successResponse(
      res,
      { zonas, total: zonas.length },
      'Zonas de riesgo obtenidas correctamente.'
    );
  } catch (error) {
    return next(error);
  }
};

export const getAlertasPredictivas = async (req, res, next) => {
  try {
    const alertas = await ReporteModel.getAlertasPredictivas({
      nivel_min: req.query?.nivel_min,
      tipo: req.query?.tipo,
      limite: req.query?.limite,
      dias: req.query?.dias,
      lat: req.query?.lat,
      lng: req.query?.lng,
      radio_km: req.query?.radio_km,
    });

    return successResponse(
      res,
      { alertas, total: alertas.length },
      'Alertas predictivas obtenidas correctamente.'
    );
  } catch (error) {
    return next(error);
  }
};

export const analizarImagen = async (req, res, next) => {
  try {
    if (!req.file) {
      return errorResponse(res, 'Imagen requerida.', 400);
    }

    const analysis = await clasificarImagen(req.file);
    return successResponse(
      res,
      analysis,
      'Imagen analizada correctamente.'
    );
  } catch (error) {
    return next(error);
  } finally {
    if (req.file?.path) {
      await fs.unlink(req.file.path).catch(() => {});
    }
  }
};

export { updateReporte } from '../bootstrap/moderacion.js';

export { toggleLikeReporte, asignarEntidadReporte, deleteReporte, listEvidenciasReporte, addEvidenciaReporte, deleteEvidenciaReporte } from '../bootstrap/reportes-gestion.js';
