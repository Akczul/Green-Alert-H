import {clampScore,scoreFile} from '../domain/puntaje-evidencias.js';
export function createEvaluarEvidencias({archivos,clock,maxExifAgeHours}) {
const SCORE_WITHOUT_FILES=null;
const calcularScoreEvidencias = async (files = [], _nivelSeveridad, now = clock.date()) => {
  const evidencias = files.filter(Boolean);
  if (evidencias.length === 0) {
    return {
      score: SCORE_WITHOUT_FILES,
      accion: 'sin_evidencias',
      evidencias: [],
      metadata: { total: 0, reasons: ['sin_evidencias'] },
    };
  }

  const knownHashes = new Set();
  const scoredFiles = [];

  for (const file of evidencias) {
    const description=await archivos.describir(file);
    scoredFiles.push(scoreFile({ file, now, knownHashes, ...description }, maxExifAgeHours));
  }

  const average = scoredFiles.reduce((sum, item) => sum + item.score, 0) / scoredFiles.length;
  const score = clampScore(average);
  const accion = score >= 60 ? 'aceptar' : 'moderar';

  return {
    score,
    accion,
    evidencias: scoredFiles,
    metadata: {
      total: scoredFiles.length,
      min_score: Math.min(...scoredFiles.map((item) => item.score)),
      max_score: Math.max(...scoredFiles.map((item) => item.score)),
      reasons: [...new Set(scoredFiles.flatMap((item) => item.metadata.reasons))],
    },
  };
};

return calcularScoreEvidencias;
}
