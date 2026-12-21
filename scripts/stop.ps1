$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$port = if ($env:TRAIL_PORT) { [int]$env:TRAIL_PORT } else { 18691 }
$record = Join-Path $root ".runtime\server-$port.pid"
if (-not (Test-Path -LiteralPath $record)) { Write-Host 'No launcher process found.'; exit 0 }
$processId = [int](Get-Content -LiteralPath $record -Raw)
$process = Get-CimInstance Win32_Process -Filter "ProcessId=$processId"
if (-not $process) { exit 0 }
$listener = Get-NetTCPConnection -State Listen -LocalPort $port -LocalAddress '127.0.0.1' -ErrorAction SilentlyContinue
if ($process.Name -ne 'node.exe' -or $process.CommandLine.Trim() -notmatch ' server/index\.mjs$' -or $listener.OwningProcess -ne $processId) { throw 'Process identity changed. Not stopping it.' }
$check = Invoke-RestMethod -Uri "http://127.0.0.1:$port/api/health" -TimeoutSec 3
if ($check.app -ne 'ApplyTrail') { throw 'Not an ApplyTrail process.' }
Stop-Process -Id $processId
Write-Host 'ApplyTrail stopped.'
