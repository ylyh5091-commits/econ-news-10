# Local preview server (this PC only). Collects again when the list is older than 10 minutes.
param([int]$Port = 8010, [switch]$Open)

$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot 'web'))
$news = Join-Path $root 'data\news.json'
$types = @{
    '.html' = 'text/html; charset=utf-8'; '.css' = 'text/css; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'; '.webmanifest' = 'application/manifest+json; charset=utf-8'; '.png' = 'image/png'; '.svg' = 'image/svg+xml'
}

$server = New-Object Net.HttpListener
$server.Prefixes.Add("http://localhost:$Port/")
$server.Start()
Write-Host "http://localhost:$Port/  (close this window to stop)"
if ($Open) { Start-Process "http://localhost:$Port/" }

$lastTry = [DateTime]::MinValue
try {
    while ($server.IsListening) {
        # Poll so that Ctrl+C works while waiting.
        $pending = $server.GetContextAsync()
        while (-not $pending.Wait(300)) { }
        $ctx = $pending.Result
        $res = $ctx.Response
        try {
            $path = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/')
            if ($path -eq '') { $path = 'index.html' }
            $file = [IO.Path]::GetFullPath((Join-Path $root $path))

            if ((Split-Path $file) -eq (Split-Path $news) -and $lastTry -lt (Get-Date).AddMinutes(-1)) {
                $old = -not (Test-Path $file) -or -not (Test-Path $news) -or (Get-Item $news).LastWriteTime -lt (Get-Date).AddMinutes(-10)
                if ($old) {
                    $lastTry = Get-Date
                    & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'collect.ps1') | Out-Host
                }
            }

            if ($file.StartsWith($root + '\') -and (Test-Path -LiteralPath $file -PathType Leaf)) {
                $bytes = [IO.File]::ReadAllBytes($file)
                $type = $types[[IO.Path]::GetExtension($file)]
                if ($type) { $res.ContentType = $type }
                $res.Headers['Cache-Control'] = 'no-cache'
                $res.ContentLength64 = $bytes.Length
                if ($ctx.Request.HttpMethod -ne 'HEAD') { $res.OutputStream.Write($bytes, 0, $bytes.Length) }
            }
            else { $res.StatusCode = 404 }
        }
        catch { Write-Warning $_.Exception.Message }
        finally { try { $res.Close() } catch { } }
    }
}
finally { $server.Stop() }
