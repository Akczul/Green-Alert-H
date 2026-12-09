param([ValidateSet('status','start')][string]$Action='status')
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$ni=[Windows.Networking.Connectivity.NetworkInformation, Windows.Networking.Connectivity, ContentType=WindowsRuntime]
$tm=[Windows.Networking.NetworkOperators.NetworkOperatorTetheringManager, Windows.Networking.NetworkOperators, ContentType=WindowsRuntime]
$configType=[Windows.Networking.NetworkOperators.NetworkOperatorTetheringAccessPointConfiguration, Windows.Networking.NetworkOperators, ContentType=WindowsRuntime]
$resultType=[Windows.Networking.NetworkOperators.NetworkOperatorTetheringOperationResult, Windows.Networking.NetworkOperators, ContentType=WindowsRuntime]
$asTaskMethods=[System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {$_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1}
function Wait-WinRt($operation, $type) {
  $method=$asTaskMethods | Where-Object {
    $_.IsGenericMethod -eq ($null -ne $type) -and ($null -eq $type -or $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1')
  } | Select-Object -First 1
  if ($type) { $method=$method.MakeGenericMethod($type) }
  $task=$method.Invoke($null,@($operation))
  if (!$task.Wait(30000)) { throw 'Windows no terminó de configurar la zona móvil.' }
  if ($type) { $task.Result }
}
$profile=$ni::GetInternetConnectionProfile()
if (!$profile) { throw 'No hay un perfil de red activo para compartir.' }
$capability=$tm::GetTetheringCapabilityFromConnectionProfile($profile).ToString()
if ($capability -ne 'Enabled') { throw "Zona móvil no disponible: $capability" }
$manager=$tm::CreateFromConnectionProfile($profile)
$settings=$manager.GetCurrentAccessPointConfiguration()
if ($Action -eq 'start' -and $manager.TetheringOperationalState.ToString() -ne 'On') {
  $settings.Ssid='GreenAlert-PF'
  Wait-WinRt ($manager.ConfigureAccessPointAsync($settings)) $null
  $operation=Wait-WinRt ($manager.StartTetheringAsync()) $resultType
  if ($operation.Status.ToString() -ne 'Success') { throw "Windows no activó la zona móvil: $($operation.Status)" }
}
if ($Action -eq 'start' -and $manager.GetCurrentAccessPointConfiguration().Ssid -ne 'GreenAlert-PF') {
  throw 'Ya hay otra zona móvil activa. Detenla desde Windows para iniciar GreenAlert-PF.'
}
if ($Action -eq 'start' -and $tm::IsNoConnectionsTimeoutEnabled()) {
  $tm::DisableNoConnectionsTimeout()
}
$lan = Get-NetIPAddress -AddressFamily IPv4 -IPAddress 192.168.137.1 -ErrorAction SilentlyContinue
if ($Action -eq 'start' -and !$lan) { throw 'La zona móvil no usa 192.168.137.1. Revisa Windows antes de usar el APK.' }
[pscustomobject]@{ Ssid=$manager.GetCurrentAccessPointConfiguration().Ssid; State=$manager.TetheringOperationalState.ToString(); Ip=$lan.IPAddress; IdleTimeout=$tm::IsNoConnectionsTimeoutEnabled() } | ConvertTo-Json -Compress
