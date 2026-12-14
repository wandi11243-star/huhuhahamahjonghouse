# OWASP ZAP terhadap build gabungan (Apache + .htaccess + Laravel + SPA), database terpisah huhuhaha_zap.
#   1. baseline pasif terhadap situs (header, cookie, CSP)
#   2. API scan aktif dari OpenAPI (Scramble), sebagai pemilik dan sebagai member
# Prasyarat: .\scripts\build.ps1 sudah dijalankan, Docker dan MySQL Laragon jalan.
# Pakai: .\scripts\zap.ps1 [-Passive]    (-Passive: hanya baseline). Laporan ke security-reports/. Exit 1 bila ada alert High atau Medium.
param([switch]$Passive, [string]$PathFilter = '')
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
. "$PSScriptRoot\env.ps1"
. "$PSScriptRoot\apache.ps1"
$out = Join-Path $root 'security-reports'
New-Item -ItemType Directory -Force $out | Out-Null
if (-not (Test-Path "$root\api\public\app.html")) { throw 'Jalankan .\scripts\build.ps1 dulu.' }
$null = docker info 2>$null
if ($LASTEXITCODE -ne 0) { throw 'Docker Desktop belum jalan.' }
if (-not (Get-Process mysqld -ErrorAction SilentlyContinue)) {
  Start-Process -WindowStyle Hidden mysqld.exe -ArgumentList "--datadir=$($env:HH_MYSQL_DATADIR.Replace('\','/'))", '--port=3306', '--bind-address=127.0.0.1'
  Start-Sleep 8
}
mysql -uroot -e 'CREATE DATABASE IF NOT EXISTS huhuhaha_zap CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci'

$port = 8102   # bukan 8002: sering dipakai server dev proyek lain di mesin ini
$base = "http://host.docker.internal:$port"
$env:DB_DATABASE = 'huhuhaha_zap'
$env:APP_DEBUG = 'false'
$env:BOOST_BROWSER_LOGS_WATCHER = 'false'
$env:SANCTUM_STATEFUL_DOMAINS = "host.docker.internal:$port,127.0.0.1:$port"
$env:APP_URL = $base

function New-ApiSession([string]$Kind) {
  # Masuk lewat API seperti browser: ambil cookie XSRF dulu, lalu login. Mengembalikan cookie dan token untuk ZAP.
  $local = "http://127.0.0.1:$port"
  $s = New-Object Microsoft.PowerShell.Commands.WebRequestSession
  $h = @{ Origin = $local; Referer = "$local/"; Accept = 'application/json' }
  Invoke-WebRequest "$local/api/v1/staff/status" -WebSession $s -Headers $h -UseBasicParsing | Out-Null
  $xsrf = [Uri]::UnescapeDataString(($s.Cookies.GetCookies($local) | Where-Object Name -eq 'XSRF-TOKEN').Value)
  $h['X-XSRF-TOKEN'] = $xsrf
  if ($Kind -eq 'owner') {
    $body = @{ name = 'Pemilik ZAP'; username = 'zap'; password = 'pemilik-zap'; pin = '482916'; phone = '081200000099' } | ConvertTo-Json
    Invoke-WebRequest "$local/api/v1/staff/setup" -Method Post -WebSession $s -Headers $h -Body $body -ContentType 'application/json' -UseBasicParsing | Out-Null
  }
  else {
    $body = @{ name = 'Member ZAP'; nickname = 'ZapMember'; phone = '081200000098'; pin = '482917'; agreed = $true } | ConvertTo-Json
    Invoke-WebRequest "$local/api/v1/member/register" -Method Post -WebSession $s -Headers $h -Body $body -ContentType 'application/json' -UseBasicParsing | Out-Null
  }
  $xsrf = [Uri]::UnescapeDataString(($s.Cookies.GetCookies($local) | Where-Object Name -eq 'XSRF-TOKEN').Value)
  $cookie = ($s.Cookies.GetCookies($local) | ForEach-Object { "$($_.Name)=$($_.Value)" }) -join ';'   # tanpa spasi: nilai ini dilewatkan sebagai satu argumen -config ke ZAP
  return @{ Cookie = $cookie; Xsrf = $xsrf }
}

function Get-Alerts([string]$Json) {
  $r = Get-Content $Json -Raw | ConvertFrom-Json
  $alerts = @()
  # Positif palsu yang sudah diperiksa, dibatasi per plugin dan alamat (tools/security/zap-false-positives.tsv).
  $fp = @(Get-Content (Join-Path $root 'tools\security\zap-false-positives.tsv') | Where-Object { $_ -match '^\d+\t' } | ForEach-Object { $p = $_ -split "`t"; [pscustomobject]@{ Plugin = $p[0]; Url = $p[1] } })
  foreach ($site in $r.site) {
    foreach ($a in $site.alerts) {
      $rules = @($fp | Where-Object Plugin -eq $a.pluginid)
      $left = @($a.instances | Where-Object { $u = $_.uri; -not ($rules | Where-Object { $u -match $_.Url }) })
      $alerts += [pscustomobject]@{ Risk = [int]$a.riskcode; Name = $a.name; Count = $a.count; Plugin = $a.pluginid; Real = $left.Count }
    }
  }
  return $alerts
}

$api = $null
$failed = $false
Push-Location "$root\api"
try {
  php artisan config:clear | Out-Null
  if ((php artisan config:show database.connections.mysql.database | Out-String) -notmatch 'huhuhaha_zap') { throw 'Database ZAP tidak terbaca, dihentikan.' }
  php artisan migrate:fresh --seed --force | Out-Null
  $api = Start-TestApache -Port $port
  Copy-Item "$root\tools\security\zap-rules.tsv" "$out\zap-rules.tsv" -Force
  $docker = @('run', '--rm', '--add-host=host.docker.internal:host-gateway', '-v', "${out}:/zap/wrk:rw")
  $ErrorActionPreference = 'Continue'

  Write-Host '== ZAP baseline (pasif) =='
  docker @docker ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t $base -c zap-rules.tsv -J zap-baseline.json -r zap-baseline.html -I -m 3 2>&1 | Select-Object -Last 8
  $reports = @('zap-baseline.json')

  if (-not $Passive) {
    # OpenAPI dari Scramble. Rute yang mengubah sesi (logout, ganti PIN, blokir) dikeluarkan supaya sesi uji tidak putus di tengah scan.
    php artisan scramble:export --path="$out\openapi.json" | Out-Null
    $spec = Get-Content "$out\openapi.json" -Raw | ConvertFrom-Json
    foreach ($p in @($spec.paths.PSObject.Properties.Name)) { if ($p -match 'logout|/pin|/block|/staff/setup|/login|/register') { $spec.paths.PSObject.Properties.Remove($p) } }
    if ($PathFilter) { foreach ($p in @($spec.paths.PSObject.Properties.Name)) { if ($p -notmatch $PathFilter) { $spec.paths.PSObject.Properties.Remove($p) } } }  # untuk uji cepat
    $spec.servers = @(@{ url = "$base/api" })
    $spec | ConvertTo-Json -Depth 50 | Set-Content "$out\openapi-zap.json" -Encoding utf8

    foreach ($kind in 'owner', 'member') {
      Write-Host "== ZAP API scan ($kind) =="
      $ErrorActionPreference = 'Stop'
      $sess = New-ApiSession $kind
      $ErrorActionPreference = 'Continue'
      $rep = @(
        "-config replacer.full_list(0).description=cookie -config replacer.full_list(0).enabled=true -config replacer.full_list(0).matchtype=REQ_HEADER -config replacer.full_list(0).matchstr=Cookie -config replacer.full_list(0).regex=false -config replacer.full_list(0).replacement=$($sess.Cookie)",
        "-config replacer.full_list(1).description=xsrf -config replacer.full_list(1).enabled=true -config replacer.full_list(1).matchtype=REQ_HEADER -config replacer.full_list(1).matchstr=X-XSRF-TOKEN -config replacer.full_list(1).regex=false -config replacer.full_list(1).replacement=$($sess.Xsrf)",
        "-config replacer.full_list(2).description=origin -config replacer.full_list(2).enabled=true -config replacer.full_list(2).matchtype=REQ_HEADER -config replacer.full_list(2).matchstr=Origin -config replacer.full_list(2).regex=false -config replacer.full_list(2).replacement=http://host.docker.internal:$port",
        "-config replacer.full_list(3).description=referer -config replacer.full_list(3).enabled=true -config replacer.full_list(3).matchtype=REQ_HEADER -config replacer.full_list(3).matchstr=Referer -config replacer.full_list(3).regex=false -config replacer.full_list(3).replacement=http://host.docker.internal:$port/"
      ) -join ' '
      docker @docker ghcr.io/zaproxy/zaproxy:stable zap-api-scan.py -t openapi-zap.json -f openapi -c zap-rules.tsv -J "zap-api-$kind.json" -r "zap-api-$kind.html" -I -T 60 -z "-config scanner.maxScanDurationInMins=20 $rep" 2>&1 | Select-Object -Last 8
      $reports += "zap-api-$kind.json"
    }
  }
  $ErrorActionPreference = 'Stop'

  $lines = @('# OWASP ZAP', '')
  foreach ($rp in $reports) {
    $path = Join-Path $out $rp
    if (-not (Test-Path $path)) { $lines += "- $rp : laporan tidak dihasilkan"; $failed = $true; continue }
    $alerts = Get-Alerts $path
    # Alert yang dikecualikan di zap-rules.tsv (dengan alasan) tidak dihitung ke gerbang.
    $ignored = @(Get-Content (Join-Path $root 'tools\security\zap-rules.tsv') | Where-Object { $_ -match '^\d+\tIGNORE' } | ForEach-Object { ($_ -split "`t")[0] })
    $bad = @($alerts | Where-Object { $_.Risk -ge 2 -and $ignored -notcontains $_.Plugin -and $_.Real -gt 0 })
    $lines += "## $rp", "", "High/Medium: $($bad.Count), total jenis alert: $($alerts.Count)", ''
    foreach ($a in $alerts | Sort-Object Risk -Descending) { $lines += "- [risk $($a.Risk)] $($a.Name) x$($a.Count) (plugin $($a.Plugin))$(if ($a.Real -lt $a.Count -and $a.Real -eq 0) { ', positif palsu terperiksa' })" }
    $lines += ''
    if ($bad.Count -gt 0) { $failed = $true }
  }
  Set-Content (Join-Path $out 'zap.md') $lines -Encoding utf8
  $lines | ForEach-Object { Write-Host $_ }
}
finally {
  Pop-Location
  Stop-TestApache $api
}
if ($failed) { exit 1 }
