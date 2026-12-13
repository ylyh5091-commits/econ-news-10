# Collects the "most viewed" lists in sources.json and writes one file per feed to web/data.
# Runs on Windows PowerShell 5.1 and PowerShell 7 (GitHub Actions). Keep this file ASCII-only:
# PowerShell 5.1 misreads Korean text in scripts saved without a BOM.
param([string]$OutDir = (Join-Path $PSScriptRoot 'web/data'))

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$utf8 = New-Object Text.UTF8Encoding $false
$inv = [Globalization.CultureInfo]::InvariantCulture
$kst = [TimeSpan]::FromHours(9)
$now = [DateTimeOffset]::UtcNow.ToOffset($kst)
$count = 10
$keepHours = 24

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
    $t = $Html -replace '<(strong|span) class="(side-badge|label_)[\s\S]*?</\1>', '' -replace '<[^>]+>', ''
    ([Net.WebUtility]::HtmlDecode($t) -replace '\u00B7{3}', [string][char]0x2026 -replace '\s+', ' ').Trim()
}

function ConvertTo-Kst([string]$Text, [string]$Format) {
    New-Object DateTimeOffset ([DateTime]::ParseExact($Text, $Format, $inv)), $kst
}

# Publication time: from the list, else from the article URL (yyyyMMddHHmm...), else from the article page.
# "date": "page" in sources.json skips the URL, for papers whose URL holds only the day.
function Get-Published([string]$ListDate, [string]$Url, [bool]$FromPage) {
    if ($ListDate) { return ConvertTo-Kst ($ListDate.Trim() -replace '-', '.') 'yyyy.MM.dd HH:mm' }
    if (-not $FromPage -and $Url -match '[/=](20\d{10})\d*$') { return ConvertTo-Kst $Matches[1] 'yyyyMMddHHmm' }
    $html = Get-Page $Url
    # A time ending in Z is skipped: korea.kr writes Korean time that way and has it right in datePublished.
    if ($html -match 'article:published_time"\s+content="([^"]+[^"Z])"' -or $html -match '"datePublished"\s*:\s*"([^"]+)"') {
        return [DateTimeOffset]::Parse($Matches[1], $inv, [Globalization.DateTimeStyles]::AssumeLocal).ToOffset($kst)
    }
    # "Entered 2026.12.09 16:17" in Korean, for papers without date metadata.
    if ($html -match '\uC785\uB825\s*:?\s*(20\d\d)[.-](\d\d)[.-](\d\d)\s+(\d\d:\d\d)') {
        return ConvertTo-Kst "$($Matches[1])-$($Matches[2])-$($Matches[3]) $($Matches[4])" 'yyyy-MM-dd HH:mm'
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
    # The same quoted name of five characters or more, such as a product both papers report on
    $quoted = '[''\u2018]([^''\u2018\u2019]{5,})[''\u2019]'
    $names = @([regex]::Matches($A.title, $quoted) | ForEach-Object { $_.Groups[1].Value })
    if (@([regex]::Matches($B.title, $quoted) | Where-Object { $names -contains $_.Groups[1].Value }).Count -gt 0) { return $true }
    @($A.keywords | Where-Object { $B.keywords.Contains($_) }).Count -ge 3
}

function New-Article($Feed, $List, [int]$Rank, [string]$Title, [string]$Url, [DateTimeOffset]$Published) {
    # Words every article in a topic feed shares say nothing about two being the same story.
    $words = if ($Feed.commonWords) { $Title -replace $Feed.commonWords, ' ' } else { $Title }
    [pscustomobject]@{
        paper = $(if ($List.paper) { $List.paper } else { $List.pattern }); unranked = ($List.order -eq 'latest'); source = $List.name; rank = $Rank; title = $Title; url = $Url
        published = $Published; grams = (Get-Bigrams $Title); keywords = (Get-Keywords $words)
    }
}

# lists.json holds the last list received from each paper. Some papers refuse GitHub's servers now
# and then; their last list then stands in for up to $keepHours. Times are Unix seconds, because
# ConvertFrom-Json turns date strings into different types in PowerShell 5.1 and 7.
function Read-SavedLists {
    $saved = @{}
    $file = Join-Path $OutDir 'lists.json'
    if (Test-Path $file) {
        try {
            $json = [IO.File]::ReadAllText($file, $utf8) | ConvertFrom-Json
            foreach ($p in $json.PSObject.Properties) { $saved[$p.Name] = $p.Value }
        }
        catch { Write-Warning "lists.json is unreadable and will be rebuilt: $($_.Exception.Message)" }
    }
    $saved
}

function Update-Feed($Feed, $Patterns) {
    $articles = @()
    $status = @()
    # "order": "latest" is for sections that publish no view ranking: every paper counts as one
    # point, so stories several papers carry come first, then the newest.
    $latest = $Feed.order -eq 'latest'
    $take = if ($Feed.take) { $Feed.take } else { $count }

    # "order": "latest" on one list makes it a filler: no points, so it only follows ranked stories.
    foreach ($list in $Feed.lists) {
        $limit = if ($list.take) { $list.take } else { $take }
        $p = $Patterns.($list.pattern)
        $key = "$($Feed.file) $($list.url)"
        $fresh = @()
        try {
            $html = Get-Page $list.url
            $from = $html.IndexOf($p.start, [StringComparison]::Ordinal)
            if ($from -lt 0) { throw 'ranking block not found' }
            $to = $html.IndexOf($p.end, $from, [StringComparison]::Ordinal)
            if ($to -lt 0) { throw 'end of ranking block not found' }
            $found = [regex]::Matches($html.Substring($from, $to - $from), $p.item)
            if ($found.Count -eq 0) { throw 'no articles in ranking block' }

            $rank = 0
            foreach ($m in $found) {
                $rank++
                if ($rank -gt $limit) { break }
                $title = ConvertTo-PlainText $m.Groups['title'].Value
                if ($Feed.match -and $title -notmatch $Feed.match) { continue }
                if ($Feed.exclude -and $title -match $Feed.exclude) { continue }
                if ($Feed.strip) { $title = $title -replace $Feed.strip, '' }
                $link = [Uri]::new([Uri]$list.url, [Net.WebUtility]::HtmlDecode($m.Groups['url'].Value))
                $part = if ($p.keepQuery) { [UriPartial]::Query } else { [UriPartial]::Path }
                $url = $link.GetLeftPart($part)
                if ($url -notlike 'https://*') { continue }
                try {
                    $published = if ($dates.ContainsKey($url)) { $dates[$url] } else { Get-Published $m.Groups['date'].Value $url ($p.date -eq 'page') }
                }
                catch { Write-Warning "$($list.url) #${rank}: $($_.Exception.Message)"; continue }
                $fresh += New-Article $Feed $list $rank $title $url $published
            }
            $articles += $fresh
            $script:lists[$key] = [pscustomobject]@{
                fetched = $now.ToUnixTimeSeconds()
                articles = @($fresh | ForEach-Object {
                    [pscustomobject]@{ rank = $_.rank; title = $_.title; url = $_.url; published = $_.published.ToUnixTimeSeconds() }
                })
            }
            $status += [pscustomobject]@{ name = $list.name; ok = $true }
            Write-Host "$($Feed.file) $($list.url): $($fresh.Count) of $([Math]::Min($found.Count, $limit))"
        }
        catch {
            Write-Warning "$($list.url): $($_.Exception.Message)"
            $old = $script:lists[$key]
            if ($old -and $old.fetched -ge $now.AddHours(-$keepHours).ToUnixTimeSeconds()) {
                $fetched = [DateTimeOffset]::FromUnixTimeSeconds($old.fetched).ToOffset($kst).ToString('yyyy-MM-ddTHH:mm:sszzz', $inv)
                foreach ($a in $old.articles) {
                    $articles += New-Article $Feed $list $a.rank $a.title $a.url ([DateTimeOffset]::FromUnixTimeSeconds($a.published).ToOffset($kst))
                }
                $status += [pscustomobject]@{ name = $list.name; ok = $false; since = $fetched }
                Write-Host "$($Feed.file) $($list.url): using the list of $fetched"
            }
            else { $status += [pscustomobject]@{ name = $list.name; ok = $false } }
        }
    }

    if (@($status | Where-Object { $_.ok }).Count -eq 0) {
        Write-Warning "$($Feed.file): no paper answered; keeping the previous list."
        return $false
    }

    # "prefer" puts matching stories (the big food companies) ahead of the rest, whatever their points,
    # and the period widens until there are enough of them.
    # Today and yesterday only. Widen by a day at a time when there are too few.
    foreach ($days in 1..$Feed.maxDays) {
        $since = New-Object DateTimeOffset $now.Date.AddDays(-$days), $kst
        $recent = @($articles | Where-Object { $_.published -ge $since })

        # Same story in several papers becomes one entry, with the points added up.
        $groups = @()
        foreach ($a in ($recent | Sort-Object unranked, rank)) {
            $hit = $null
            foreach ($g in $groups) {
                if (Test-SameStory $g $a) { $hit = $g; break }
            }
            $place = [pscustomobject]@{ source = $a.source; rank = $(if ($latest -or $a.unranked) { $null } else { $a.rank }); url = $a.url }
            $points = if ($latest) { 1 } elseif ($a.unranked) { 0 } else { $count + 1 - $a.rank }
            $preferred = [bool]($Feed.prefer -and $a.title -match $Feed.prefer)
            if ($hit) {
                if ($preferred) { $hit.preferred = $true }
                # One paper counts once per story, at its best rank.
                if ($hit.papers -notcontains $a.paper) {
                    $hit.papers += $a.paper
                    $hit.places += $place
                    $hit.score += $points
                }
            }
            else {
                $groups += [pscustomobject]@{
                    title = $a.title; url = $a.url; published = $a.published
                    grams = $a.grams; keywords = $a.keywords
                    score = $points; papers = @($a.paper); places = @($place); preferred = $preferred
                }
            }
        }
        if (@($groups | Where-Object { $_.score -gt 0 -and ($_.preferred -or -not $Feed.prefer) }).Count -ge $count) { break }
    }

    if ($groups.Count -lt $Feed.min) {
        Write-Warning "$($Feed.file): only $($groups.Count) articles; keeping the previous list."
        return $false
    }

    $n = 0
    $items = @($groups |
        Sort-Object @{ Expression = 'preferred'; Descending = $true }, @{ Expression = 'score'; Descending = $true }, @{ Expression = 'published'; Descending = $true } |
        Select-Object -First $count |
        ForEach-Object {
            $n++
            [pscustomobject]@{
                rank = $n; title = $_.title; url = $_.url
                published = $_.published.ToString('yyyy-MM-ddTHH:mm:sszzz', $inv); places = @($_.places)
            }
        })

    $result = [pscustomobject]@{
        updated = $now.ToString('yyyy-MM-ddTHH:mm:sszzz', $inv); days = $days; sources = @($status); items = $items
    }
    [IO.File]::WriteAllText((Join-Path $OutDir $Feed.file), ($result | ConvertTo-Json -Depth 6), $utf8)
    Write-Host "saved $n articles to $($Feed.file) (last $days days)"
    return $true
}

# Key market figures for the stocks tab: Bank of Korea statistics (daily closes), the US policy
# rate from the New York Fed (the bank's own table lags a month or more) and the world gold
# price in won per 3.75 g (one don). Each keeps up to ten days; what cannot be read keeps its last
# values. The bank's shared "sample" key returns at most 10 rows per call, so each date range must
# hold no more than that; ECOS_KEY replaces it. The bank is asked at most once an hour.
function Get-BankRows($Figures, $Figure, [int]$YearsBack) {
    $end = $now.AddYears(-$YearsBack)
    $cycle = $Figure.series.Split('/')[1]
    $span = if ($Figure.span) { $Figure.span } elseif ($cycle -eq 'D') { 14 } else { 10 }
    $from, $to = switch ($cycle) {
        'D' { $end.AddDays(1 - $span), $end | ForEach-Object { $_.ToString('yyyyMMdd', $inv) } }
        'M' { $end.AddMonths(1 - $span), $end | ForEach-Object { $_.ToString('yyyyMM', $inv) } }
        'Q' { $end.AddMonths(3 * (1 - $span)), $end | ForEach-Object { "$($_.Year)Q$([Math]::Ceiling($_.Month / 3))" } }
    }
    $key = if ($env:ECOS_KEY) { $env:ECOS_KEY } else { 'sample' }
    $url = $Figures.bank.Replace('{key}', $key).Replace('{series}', $Figure.series).Replace('{from}', $from).Replace('{to}', $to)
    $rows = @((Get-Page $url | ConvertFrom-Json).StatisticSearch.row | Where-Object { $_.DATA_VALUE } | Sort-Object TIME)
    if ($rows.Count -eq 0) { throw 'no values' }
    $rows | ForEach-Object { [pscustomobject]@{ day = $_.TIME; value = [double]::Parse($_.DATA_VALUE, $inv) } }
}

function Update-Figures($Figures) {
    $file = Join-Path $OutDir 'figures.json'
    $old = $null
    if (Test-Path $file) {
        try { $old = [IO.File]::ReadAllText($file, $utf8) | ConvertFrom-Json } catch { Write-Warning 'figures.json is unreadable and will be rebuilt' }
    }
    $checked = if ($old -and $old.checked) { $old.checked } else { 0 }
    $askBank = $now.ToUnixTimeSeconds() - $checked -ge 3300
    $failed = $false

    $items = foreach ($f in $Figures.items) {
        $points = @()
        if ($old) { $points = @(($old.items | Where-Object { $_.id -eq $f.id }).points | Where-Object { $_ }) }
        try {
            if ($f.series -and ($askBank -or $points.Count -eq 0)) {
                $new = @(Get-BankRows $Figures $f 0)
                if ($f.yoy) {
                    # Index to percent change from the same month a year earlier
                    $before = @{}
                    foreach ($p in (Get-BankRows $Figures $f 1)) { $before[$p.day.Substring(4)] = $p.value }
                    $new = @($new | Where-Object { $before[$_.day.Substring(4)] } | ForEach-Object {
                        [pscustomobject]@{ day = $_.day; value = [Math]::Round(($_.value / $before[$_.day.Substring(4)] - 1) * 100, 1) }
                    })
                    if ($new.Count -eq 0) { throw 'no values to compare' }
                }
                $points = $new
            }
            elseif ($f.fed) {
                # New York Fed, daily: the upper end of the target range
                $new = @((Get-Page $f.fed | ConvertFrom-Json).refRates | Where-Object { $_.targetRateTo } | ForEach-Object {
                    $date = if ($_.effectiveDate -is [DateTime]) { $_.effectiveDate.ToString('yyyyMMdd', $inv) } else { $_.effectiveDate -replace '-', '' }
                    [pscustomobject]@{ day = $date; value = [double]$_.targetRateTo }
                })
                if ($new.Count -eq 0) { throw 'no values' }
                $points = @($new | Sort-Object day)
            }
            elseif ($f.grams) {
                # Published once a day per date; only the days still missing are read.
                foreach ($back in 9..0) {
                    $date = $now.AddDays(-$back)
                    $day = $date.ToString('yyyyMMdd', $inv)
                    if (@($points | Where-Object { $_.day -eq $day }).Count) { continue }
                    try { $won = [double](Get-Page $Figures.metal.Replace('{date}', $date.ToString('yyyy-MM-dd', $inv)) | ConvertFrom-Json).xau.krw }
                    catch { continue } # not published yet
                    if ($won -gt 0) { $points += [pscustomobject]@{ day = $day; value = [Math]::Round($won / 31.1034768 * $f.grams) } }
                }
                $points = @($points | Sort-Object day | Select-Object -Last 10)
                if ($points.Count -eq 0) { throw 'no values' }
            }
        }
        catch {
            # The address holds the key, so only the name and the reason are logged.
            $failed = $true
            Write-Warning "figures $($f.id): $($_.Exception.Message)"
        }
        if ($points.Count) { [pscustomobject]@{ id = $f.id; name = $f.name; points = $points } }
    }
    if (-not $items) { return }
    if ($askBank -and -not $failed) { $checked = $now.ToUnixTimeSeconds() }
    $result = [pscustomobject]@{ checked = $checked; items = @($items) }
    [IO.File]::WriteAllText($file, ($result | ConvertTo-Json -Depth 6), $utf8)
    Write-Host "figures: $(@($items).Count) of $($Figures.items.Count)"
}

$config = [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'sources.json'), $utf8) | ConvertFrom-Json
New-Item -ItemType Directory -Force $OutDir | Out-Null
$OutDir = (Resolve-Path $OutDir).Path

$script:lists = Read-SavedLists
# Publication dates already known need no second visit to the article page.
$dates = @{}
foreach ($l in $script:lists.Values) {
    foreach ($a in $l.articles) { $dates[$a.url] = [DateTimeOffset]::FromUnixTimeSeconds($a.published).ToOffset($kst) }
}

# One feed failing must not hold back the others. Fail only when nothing was updated.
$saved = 0
# "paused": true keeps a feed's rules in sources.json without collecting it.
foreach ($feed in $config.feeds | Where-Object { -not $_.paused }) { if (Update-Feed $feed $config.patterns) { $saved++ } }
[IO.File]::WriteAllText((Join-Path $OutDir 'lists.json'), ($script:lists | ConvertTo-Json -Depth 6), $utf8)
try { Update-Figures $config.figures } catch { Write-Warning "figures: $($_.Exception.Message)" }
if ($saved -eq 0) { exit 1 }
