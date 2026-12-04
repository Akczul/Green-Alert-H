param([switch]$Execute)
# Ejecutar la copia externa después de cerrar Codex y terminales situadas en la carpeta.
# No borra contenedores, volúmenes, datos, credenciales externas ni historial Git.
$ErrorActionPreference = 'Stop'
$old = 'D:\Green Alerts'
$new = 'D:\Green Alert H'
$external = 'D:\SUSTENTACION-GREENALERT'
$project = 'ga-android-20261125223033'
$launcher = Join-Path $external 'build\sustentacion.ps1'
if (!$Execute) {
  Write-Host 'Cierra Codex y las terminales del proyecto. Desde D:\SUSTENTACION-GREENALERT ejecuta:'
  Write-Host '.\RENOMBRAR-A-GREEN-ALERT-H.ps1 -Execute'
  Write-Host 'Se detendrá solo el proyecto conocido, se renombrará y se verificará usando los mismos volúmenes.'
  return
}
if ((Get-Location).Path.StartsWith($old, [StringComparison]::OrdinalIgnoreCase)) {
  throw 'Ejecuta el script desde fuera de la carpeta que se renombrará.'
}
if (!(Test-Path -LiteralPath $old -PathType Container) -or (Test-Path -LiteralPath $new)) {
  throw 'El origen debe existir y el destino debe estar libre. No se fusionan carpetas.'
}
if ((Split-Path $old -Parent) -ne (Split-Path $new -Parent)) { throw 'Se requiere el mismo directorio padre.' }
if ([IO.Path]::GetFullPath($old) -ne 'D:\Green Alerts' -or
    [IO.Path]::GetFullPath($new) -ne 'D:\Green Alert H' -or
    !(Test-Path -LiteralPath (Join-Path $old '.git') -PathType Container)) {
  throw 'Las rutas absolutas deben corresponder al checkout principal autorizado.'
}
function Invoke-GitAt([string]$Path, [string[]]$Arguments) {
  $result = & git -C $Path @Arguments
  if ($LASTEXITCODE) { throw 'Falló una operación Git exclusivamente local.' }
  return $result
}
function Get-ProjectContainers {
  $ids = @(& docker ps -aq --filter "label=com.docker.compose.project=$project")
  if ($LASTEXITCODE -or !$ids.Count) { throw 'No se identifica el proyecto Docker existente.' }
  $raw = & docker inspect @ids
  if ($LASTEXITCODE) { throw 'No se pudo leer Docker.' }
  # No conservar Env: contiene secretos. Solo identidad, salud y montajes.
  return @($raw | ConvertFrom-Json | ForEach-Object {
    [pscustomobject]@{
      service=$_.Config.Labels.'com.docker.compose.service'
      status=$_.State.Status; health=$_.State.Health.Status
      volumes=@($_.Mounts | Where-Object Type -eq volume | ForEach-Object { "$($_.Destination)=$($_.Name)" } | Sort-Object)
    }
  })
}
$marker = Get-Content -LiteralPath (Join-Path $old '.local\integracion\sandbox.json') -Raw | ConvertFrom-Json
if ($marker.project -ne $project -or !$marker.synthetic) { throw 'Marcador de entorno no autorizado.' }
$dirty = @(Invoke-GitAt $old @('status','--porcelain'))
if ($dirty.Count) { throw 'Guarda y confirma los cambios locales antes de renombrar.' }
$head = Invoke-GitAt $old @('rev-parse','HEAD')
$branch = Invoke-GitAt $old @('branch','--show-current')
$before = @(Get-ProjectContainers)
if (@($before | Where-Object { $_.service -ne 'schema' }).Count -ne 14 -or
    @($before | Where-Object { $_.service -ne 'schema' -and ($_.status -ne 'running' -or $_.health -ne 'healthy') }).Count) {
  throw 'Primero recupera los servicios actuales; no renombrar un entorno incompleto.'
}
$before | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $external 'auditoria-final-local\renombrado-montajes-antes.json') -Encoding utf8
if (!(Test-Path -LiteralPath $launcher)) { throw 'Falta el lanzador externo existente.' }
# ADB instalado dentro del checkout puede mantener el directorio abierto.
# Detener únicamente ese servidor propio; no tocar instalaciones externas.
$ownAdb = Join-Path $old '.local\android-tools\platform-tools\adb.exe'
$ownServer = @(Get-Process adb -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $ownAdb })
if ($ownServer.Count) {
  $env:ANDROID_USER_HOME = Join-Path $old '.local\android-tools\user'
  & $ownAdb kill-server
  if ($LASTEXITCODE) { throw 'No se pudo detener el servidor ADB propio antes de renombrar.' }
}
# El lanzador detiene solo este proyecto con compose stop; no elimina recursos.
& $launcher -Action stop
if ($LASTEXITCODE) { throw 'No se completó la detención. El origen no se renombró.' }
$moved = $false
try {
  Rename-Item -LiteralPath $old -NewName (Split-Path $new -Leaf) -ErrorAction Stop
  $moved = $true
  if ((Invoke-GitAt $new @('rev-parse','HEAD')) -ne $head -or
      (Invoke-GitAt $new @('branch','--show-current')) -ne $branch) { throw 'La identidad Git no coincide.' }
  foreach ($file in @((Join-Path $new '.env.integracion'), $launcher, (Join-Path $external 'build\mobile.override.yml'))) {
    if (!(Test-Path -LiteralPath $file -PathType Leaf)) { continue }
    $text = [IO.File]::ReadAllText($file)
    $updated = $text.Replace($old,$new).Replace($old.Replace('\','/'),$new.Replace('\','/'))
    if ($updated -ne $text) { [IO.File]::WriteAllText($file,$updated,[Text.UTF8Encoding]::new($false)) }
  }
  & $launcher -Action start
  if ($LASTEXITCODE) { throw 'No se completó el arranque desde el destino.' }
  $after = @(Get-ProjectContainers)
  foreach ($item in $before) {
    $match = @($after | Where-Object service -eq $item.service)
    if ($match.Count -ne 1 -or (($match[0].volumes -join '|') -ne ($item.volumes -join '|'))) {
      throw "Cambió un montaje persistente en $($item.service). Revisar sin borrar volúmenes."
    }
    if ($item.service -ne 'schema' -and $match[0].health -ne 'healthy') { throw "Servicio no saludable: $($item.service)" }
  }
  $health = Invoke-RestMethod 'http://localhost:8080/api/health' -TimeoutSec 15
  if ($health.database -ne 'conectada') { throw 'La API no confirma MySQL.' }
  if (@(Invoke-GitAt $new @('status','--porcelain')).Count) { throw 'Hay cambios Git inesperados.' }
  [pscustomobject]@{checkedAt=[DateTime]::UtcNow.ToString('o');old=$old;active=$new;head=$head;branch=$branch;project=$project;volumesPreserved=$true;healthy=$true} |
    ConvertTo-Json | Set-Content -LiteralPath (Join-Path $external 'auditoria-final-local\renombrado-verificado.json') -Encoding utf8
  Write-Host 'Cambio completado y verificado. Abre la carpeta nueva en Codex y comprueba el navegador y Android.'
} catch {
  if (!$moved) {
    Write-Warning 'No se pudo renombrar, posiblemente por un bloqueo. Se conserva el origen; intenta recuperar su arranque.'
    & $launcher -Action start
  } else {
    Write-Warning 'La carpeta ya fue renombrada. Se conservan los volúmenes; no se fuerza una reversión ni se borran recursos.'
    Write-Warning 'Revisa el error y las rutas del lanzador antes de reintentar. No ejecutar una segunda copia del proyecto.'
  }
  throw
}
