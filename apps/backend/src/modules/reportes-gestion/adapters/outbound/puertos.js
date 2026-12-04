export function createGestionPorts({ ReporteModel, EvidenciaModel, EntidadModel, ReporteEntidadModel, LikeModel, files, effects }) {
  return {
    reports:{findById:(...a)=>ReporteModel.findById(...a),remove:(...a)=>ReporteModel.remove(...a)},
    evidence:Object.fromEntries(['findByReporte','create','findById','remove'].map(name=>[name,(...a)=>EvidenciaModel[name](...a)])),
    entities:{findActiveAllowedByIdOrCodigo:(...a)=>EntidadModel.findActiveAllowedByIdOrCodigo(...a)},
    assignments:Object.fromEntries(['createAssignment','findOneByReporteAndEntidad'].map(name=>[name,(...a)=>ReporteEntidadModel[name](...a)])),
    files,
    effects:{...effects,toggleLike:(...a)=>LikeModel.toggle(...a)},
  };
}
