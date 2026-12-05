import {analiticaReportes} from '../bootstrap/analitica-reportes.js';
export { createReporte } from '../bootstrap/reportes-creacion.js';

export { getReportes, getMisReportes, getReporteById, getTrendingReportes } from '../bootstrap/reportes-lectura.js';

import ExcelJS from 'exceljs';

import { errorResponse, successResponse } from '../utils/response.js';

export const exportReportes = async (req, res, next) => {
  try {
    const {format}=req.query ?? {};
    const reportes=await analiticaReportes.paraExportacion(req.query);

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

export { updateReporte } from '../bootstrap/moderacion.js';

export { toggleLikeReporte, asignarEntidadReporte, deleteReporte, listEvidenciasReporte, addEvidenciaReporte, deleteEvidenciaReporte } from '../bootstrap/reportes-gestion.js';

export {getStats,getStatsByCategoria,getStatsTimeline,getHeatmapPoints,getStatsIA,getZonasRiesgo,getAlertasPredictivas,sugerirContenidoReporte,analizarImagen} from '../bootstrap/analitica-reportes.js';
