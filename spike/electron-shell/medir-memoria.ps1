param([Parameter(Mandatory = $true)][int]$RootPid)

$all = Get-CimInstance Win32_Process
$ids = New-Object System.Collections.Generic.List[int]
$ids.Add($RootPid)
for ($i = 0; $i -lt $ids.Count; $i++) {
  foreach ($c in $all | Where-Object { $_.ParentProcessId -eq $ids[$i] }) { $ids.Add([int]$c.ProcessId) }
}

$rows = foreach ($id in $ids) {
  $p = Get-Process -Id $id -ErrorAction SilentlyContinue
  if (-not $p) { continue }
  [pscustomobject]@{
    Nome      = $p.ProcessName
    PID       = $p.Id
    WS_MB     = [math]::Round($p.WorkingSet64 / 1MB, 1)
    Private_MB = [math]::Round($p.PrivateMemorySize64 / 1MB, 1)
  }
}
$rows | Format-Table -AutoSize
"Processos: {0}  WorkingSet total: {1} MB  Private total: {2} MB" -f @($rows).Count,
  [math]::Round(($rows | Measure-Object WS_MB -Sum).Sum, 1),
  [math]::Round(($rows | Measure-Object Private_MB -Sum).Sum, 1)
