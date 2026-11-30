param([string]$Nome = "study-spike")

$root = Get-Process -Name $Nome -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $root) { Write-Error "processo $Nome nao encontrado"; exit 1 }

$all = Get-CimInstance Win32_Process
function Get-Descendentes([uint32]$ProcId) {
    foreach ($c in ($all | Where-Object { $_.ParentProcessId -eq $ProcId })) {
        $c
        Get-Descendentes $c.ProcessId
    }
}

$procs = @($all | Where-Object { $_.ProcessId -eq $root.Id }) + @(Get-Descendentes $root.Id)
$rows = $procs | ForEach-Object {
    [pscustomobject]@{
        Name         = $_.Name
        Id           = $_.ProcessId
        WorkingSetMB = [math]::Round($_.WorkingSetSize / 1MB, 1)
        PrivateMB    = [math]::Round($_.PrivatePageCount / 1MB, 1)
    }
}
$rows | Format-Table -AutoSize
$ws = ($rows | Measure-Object WorkingSetMB -Sum).Sum
$pv = ($rows | Measure-Object PrivateMB -Sum).Sum
"TOTAL  WorkingSetMB={0:N1}  PrivateMB={1:N1}" -f $ws, $pv
