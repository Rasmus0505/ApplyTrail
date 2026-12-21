$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $root
$port = if ($env:TRAIL_PORT) { [int]$env:TRAIL_PORT } else { 18691 }
$address = "http://127.0.0.1:$port"
function Test-Trail {
    try {
        $request = [Net.HttpWebRequest]::Create("$address/api/health")
        $request.Proxy = $null
        $request.Timeout = 1000
        $response = $request.GetResponse()
        try {
            $stream = [IO.StreamReader]::new($response.GetResponseStream())
            return (($stream.ReadToEnd() | ConvertFrom-Json).app -eq 'ApplyTrail')
        } finally { $response.Dispose() }
    } catch { return $false }
}
if (-not (Test-Trail)) {
    $node = Get-Command node.exe -ErrorAction SilentlyContinue
    if (-not $node) { throw 'Install Node.js 24 LTS or newer: https://nodejs.org/' }
    if ([version]((& $node.Source -v).TrimStart('v').Split('-')[0]) -lt [version]'24.14.0') { throw 'Node.js 24.14+ required: https://nodejs.org/' }
    if (-not (Test-Path 'node_modules/.bin/vite.cmd')) {
        & npm.cmd ci --no-fund
        if ($LASTEXITCODE) { throw 'npm ci failed. Check your network and retry.' }
    }
    $index = Join-Path $root 'dist/index.html'
    $rebuild = -not (Test-Path -LiteralPath $index)
    if (-not $rebuild) {
        $lastBuild = (Get-Item -LiteralPath $index).LastWriteTimeUtc
        $inputs = Get-ChildItem -LiteralPath 'src','shared','public','extension','index.html','vite.config.mjs','package-lock.json' -File -Recurse
        $rebuild = $null -ne ($inputs | Where-Object LastWriteTimeUtc -gt $lastBuild | Select-Object -First 1)
    }
    if ($rebuild) {
        & npm.cmd run build
        if ($LASTEXITCODE) { throw 'Build failed. Run npm ci and retry.' }
    }
    $logs = Join-Path $root '.runtime'
    [IO.Directory]::CreateDirectory($logs) | Out-Null
    $process = Start-Process -FilePath $node.Source -ArgumentList 'server/index.mjs' -WorkingDirectory $root -PassThru -WindowStyle Hidden -RedirectStandardError (Join-Path $logs "server-$port-error.log") -RedirectStandardOutput (Join-Path $logs "server-$port.log")
    $ready = $false
    for ($attempt=0; $attempt -lt 45; $attempt++) {
        if (Test-Trail) { $ready = $true; break }
        if ($process.HasExited) { break }
        Start-Sleep -Milliseconds 300
    }
    if (-not $ready) { throw "ApplyTrail failed to start. See $logs\server-$port-error.log" }
    [IO.File]::WriteAllText((Join-Path $logs "server-$port.pid"),[string]$process.Id)
}
Write-Host "ApplyTrail ready: $address"
if ($env:TRAIL_NO_OPEN -ne '1') { Start-Process -FilePath $address }
