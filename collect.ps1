# Collects the "most viewed economy news" lists in sources.json and writes web/data/news.json.
# Runs on Windows PowerShell 5.1 and PowerShell 7 (GitHub Actions). Keep this file ASCII-only:
# PowerShell 5.1 misreads Korean text in scripts saved without a BOM.
param([string]$OutFile = (Join-Path $PSScriptRoot 'web/data/news.json'))

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$utf8 = New-Object Text.UTF8Encoding $false
$inv = [Globalization.CultureInfo]::InvariantCulture
$kst = [TimeSpan]::FromHours(9)
$now = [DateTimeOffset]::UtcNow.ToOffset($kst)
$count = 10

# HttpClient, because Invoke-WebRequest in PowerShell 5.1 takes 3-15 seconds per page.
Add-Type -AssemblyName System.Net.Http
$handler = New-Object Net.Http.HttpClientHandler
$handler.AutomaticDecompression = [Net.DecompressionMethods]'GZip, Deflate'
$client = New-Object Net.Http.HttpClient $handler
$client.Timeout = [TimeSpan]::FromSeconds(20)
[void]$client.DefaultRequestHeaders.TryAddWithoutValidation('User-Agent', 'Mozilla/5.0 (compatible; EconTop10/0.1)')

function Get-Page([string]$Url) {
    $utf8.GetString($client.GetByteArrayAsync($Url).GetAwaiter().GetResult())
}
function ConvertTo-PlainText([string]$Html) {
    $t = $Html -replace '<strong class="side-badge[\s\S]*?</strong>', '' -replace '<[^>]+>', ''
    ([Net.WebUtility]::HtmlDecode($t) -replace '\s+', ' ').Trim()
}

function ConvertTo-Kst([string]$Text, [string]$Format) {
    New-Object DateTimeOffset ([DateTime]::ParseExact($Text, $Format, $inv)), $kst
}

# Publication time: from the list, else from the article URL, else from the article page.
function Get-Published([string]$ListDate, [string]$Url) {
    if ($ListDate) { return ConvertTo-Kst $ListDate.Trim() 'yyyy.MM.dd HH:mm' }
    if ($Url -match '/(20\d{10})\d*$') { return ConvertTo-Kst $Matches[1] 'yyyyMMddHHmm' }
    $html = Get-Page $Url
    if ($html -match 'article:published_time"\s+content="([^"]+)"' -or $html -match '"datePublished"\s*:\s*"([^"]+)"') {
        return [DateTimeOffset]::Parse($Matches[1], $inv, [Globalization.DateTimeStyles]::AssumeLocal).ToOffset($kst)
    }
    throw "no publication date: $Url"
}

function Get-Bigrams([string]$Title) {
    $set = New-Object 'Collections.Generic.HashSet[string]'
    $t = $Title -replace '\[[^\]]*\]', '' -replace '[^\p{L}\p{N}]', ''
    for ($i = 0; $i -lt $t.Length - 1; $i++) { [void]$set.Add($t.Substring($i, 2)) }
    , $set
}

# Dice similarity of two titles, 0..1
function Get-Similarity($A, $B) {
    if ($A.Count + $B.Count -eq 0) { return 0 }
    $common = 0
    foreach ($g in $A) { if ($B.Contains($g)) { $common++ } }
    2 * $common / ($A.Count + $B.Count)
}

# First three characters of each longer word, so that Korean particles do not matter.
function Get-Keywords([string]$Title) {
    $set = New-Object 'Collections.Generic.HashSet[string]'
    foreach ($w in ($Title -split '[^\p{L}\p{N}]+')) { if ($w.Length -ge 3) { [void]$set.Add($w.Substring(0, 3)) } }
    , $set
}

function Test-SameStory($A, $B) {
    if ($A.url -eq $B.url) { return $true }
    if ((Get-Similarity $A.grams $B.grams) -ge 0.5) { return $true }
    @($A.keywords | Where-Object { $B.keywords.Contains($_) }).Count -ge 3
}

$articles = @()
$status = @()
$sources = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'sources.json'), $utf8) | ConvertFrom-Json

foreach ($src in $sources) {
    try {
        $html = Get-Page $src.url
        $from = $html.IndexOf($src.start, [StringComparison]::Ordinal)
        if ($from -lt 0) { throw 'ranking block not found' }
        $to = $html.IndexOf($src.end, $from, [StringComparison]::Ordinal)
        if ($to -lt 0) { $to = $html.Length }
        $found = [regex]::Matches($html.Substring($from, $to - $from), $src.item)
        if ($found.Count -eq 0) { throw 'no articles in ranking block' }

        $rank = 0
        foreach ($m in $found) {
            $rank++
            if ($rank -gt $count) { break }
            $url = ([Uri]::new([Uri]$src.url, [Net.WebUtility]::HtmlDecode($m.Groups['url'].Value))).GetLeftPart([UriPartial]::Path)
            if ($url -notlike 'https://*') { continue }
            try { $published = Get-Published $m.Groups['date'].Value $url }
            catch { Write-Warning "$($src.id) #${rank}: $($_.Exception.Message)"; continue }
            $title = ConvertTo-PlainText $m.Groups['title'].Value
            $articles += [pscustomobject]@{
                source = $src.name; rank = $rank; title = $title; url = $url
                published = $published; grams = (Get-Bigrams $title); keywords = (Get-Keywords $title)
            }
        }
        $status += [pscustomobject]@{ name = $src.name; ok = $true }
        Write-Host "$($src.id): $([Math]::Min($found.Count, $count)) articles"
    }
    catch {
        $status += [pscustomobject]@{ name = $src.name; ok = $false }
        Write-Warning "$($src.id): $($_.Exception.Message)"
    }
}

# Today and yesterday only. Widen by a day at a time when there are too few (e.g. early on a holiday).
foreach ($days in 1..4) {
    $since = New-Object DateTimeOffset $now.Date.AddDays(-$days), $kst
    $recent = @($articles | Where-Object { $_.published -ge $since })

    # Same story in several papers becomes one entry, with the points added up.
    $groups = @()
    foreach ($a in ($recent | Sort-Object rank)) {
        $hit = $null
        foreach ($g in $groups) {
            if (Test-SameStory $g $a) { $hit = $g; break }
        }
        $place = [pscustomobject]@{ source = $a.source; rank = $a.rank; url = $a.url }
        if ($hit) {
            # One paper counts once per story, at its best rank.
            if (@($hit.places | Where-Object { $_.source -eq $a.source }).Count -eq 0) {
                $hit.places += $place
                $hit.score += $count + 1 - $a.rank
            }
        }
        else {
            $groups += [pscustomobject]@{
                title = $a.title; url = $a.url; published = $a.published
                grams = $a.grams; keywords = $a.keywords
                score = $count + 1 - $a.rank; places = @($place)
            }
        }
    }
    if ($groups.Count -ge $count) { break }
}

if ($groups.Count -lt $count) {
    Write-Error "Only $($groups.Count) articles collected; keeping the previous list."
    exit 1
}

$n = 0
$items = @($groups |
    Sort-Object @{ Expression = 'score'; Descending = $true }, @{ Expression = 'published'; Descending = $true } |
    Select-Object -First $count |
    ForEach-Object {
        $n++
        [pscustomobject]@{
            rank = $n; title = $_.title; url = $_.url
            published = $_.published.ToString('yyyy-MM-ddTHH:mm:sszzz', $inv); places = @($_.places)
        }
    })

$result = [pscustomobject]@{ updated = $now.ToString('yyyy-MM-ddTHH:mm:sszzz', $inv); sources = @($status); items = $items }
New-Item -ItemType Directory -Force (Split-Path $OutFile) | Out-Null
[IO.File]::WriteAllText($OutFile, ($result | ConvertTo-Json -Depth 6), $utf8)
Write-Host "saved $count articles to $OutFile"
