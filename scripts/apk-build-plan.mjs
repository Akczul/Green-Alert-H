// Admisión del compilador: límites cgroup, afinidad CPU y reserva para los servicios.
export function apkBuildPlan({ workers = 2, memoryMiB = 3072, availableMiB, cpuCount, cpusAllowed = '0-7' }) {
  if (!Number.isInteger(workers) || workers < 1 || workers > 2) throw Error('APK: trabajadores entre 1 y 2');
  if (!Number.isInteger(memoryMiB) || memoryMiB < 2048 || memoryMiB > 4096) throw Error('APK: memoria entre 2048 y 4096 MiB');
  if (!Number.isFinite(availableMiB) || availableMiB < memoryMiB + 1024) throw Error('APK: falta memoria disponible conservando una reserva de 1024 MiB');
  if (!Number.isInteger(cpuCount) || cpuCount < workers + 1) throw Error('APK: debe quedar CPU disponible para los servicios');
  const cpus = cpusAllowed.split(',').flatMap(part => {
    if (!/^\d+(?:-\d+)?$/.test(part)) throw Error('Afinidad CPU inválida');
    const [start, end = start] = part.split('-').map(Number);
    if (end < start || end - start > 4096) throw Error('Afinidad CPU inválida');
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  });
  if (cpus.length < workers + 1) throw Error('APK: afinidad insuficiente para reservar CPU');
  return { workers, memoryMiB, nativeJobs: 1, cpuset: cpus.slice(0, workers).join(','),
    args: ['--cpus', String(workers), '--cpuset-cpus', cpus.slice(0, workers).join(','),
      '--memory', `${memoryMiB}m`, '--memory-swap', `${memoryMiB}m`, '--pids-limit', '512'] };
}
