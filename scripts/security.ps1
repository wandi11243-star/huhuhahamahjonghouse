# Satu perintah untuk semua gerbang pengamanan. Ringkasan ke security-reports/summary.md. Exit 1 bila ada gerbang gagal.
#   .\scripts\security.ps1                  semua gerbang (butuh Docker, MySQL Laragon; build gabungan dibuat otomatis)
#   .\scripts\security.ps1 -Quick           tanpa SonarQube dan ZAP (cepat, untuk dipakai sebelum commit)
#   .\scripts\security.ps1 -SkipSonar -SkipZap
param([switch]$Quick, [switch]$SkipSonar, [switch]$SkipZap, [switch]$SkipE2e)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
. "$PSScriptRoot\env.ps1"
$out = Join-Path $root 'security-reports'
New-Item -ItemType Directory -Force $out | Out-Null
if ($Quick) { $SkipSonar = $true; $SkipZap = $true; $SkipE2e = $true }

$null = docker info 2>$null
if ($LASTEXITCODE -ne 0) { throw 'Docker Desktop belum jalan. Buka dulu, lalu ulangi.' }
if (-not (Get-Process mysqld -ErrorAction SilentlyContinue)) {
  Start-Process -WindowStyle Hidden mysqld.exe -ArgumentList "--datadir=$($env:HH_MYSQL_DATADIR.Replace('\','/'))", '--port=3306', '--bind-address=127.0.0.1'
  Start-Sleep 8
}
mysql -uroot -e 'CREATE DATABASE IF NOT EXISTS huhuhaha_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci'

$results = New-Object System.Collections.Generic.List[object]
function Step([string]$Name, [scriptblock]$Body) {
  Write-Host "`n=== $Name ===" -ForegroundColor Cyan
  $t = Get-Date
  $ok = $false; $note = ''
  try {
    $ErrorActionPreference = 'Continue'
    $r = & $Body
    $ok = ($LASTEXITCODE -eq 0) -and ($r -ne $false)
    if ($r -is [string]) { $note = $r }
  }
  catch { $note = $_.Exception.Message }
  finally { $ErrorActionPreference = 'Stop' }
  $sec = [int]((Get-Date) - $t).TotalSeconds
  $results.Add([pscustomobject]@{ Gate = $Name; Result = $(if ($ok) { 'LULUS' } else { 'GAGAL' }); Seconds = $sec; Note = $note })
  Write-Host "-> $(if ($ok) { 'LULUS' } else { 'GAGAL' }) ($sec s) $note" -ForegroundColor $(if ($ok) { 'Green' } else { 'Red' })
}

# --- Kualitas kode PHP ---
Step 'Pint (gaya kode)' { Push-Location "$root\api"; try { php vendor/bin/pint --test } finally { Pop-Location } }
Step 'Larastan (analisis statis)' { Push-Location "$root\api"; try { php vendor/bin/phpstan analyse --memory-limit=1G --no-progress } finally { Pop-Location } }

# --- Pest + coverage pada MariaDB 10.11 (sama dengan CI) ---
Step 'Pest + coverage (MariaDB 10.11)' {
  New-Item -ItemType Directory -Force "$root\api\build\coverage" | Out-Null
  docker compose -f "$root\compose.security.yaml" --profile coverage run --rm --remove-orphans php-cov sh -c 'php vendor/bin/pest --coverage --coverage-clover=build/coverage/clover.xml --colors=never > build/pest.txt 2>&1; code=$?; tail -4 build/pest.txt; exit $code' 2>&1 | Select-Object -Last 6
  if ($LASTEXITCODE -ne 0) { return $false }
  [xml]$x = Get-Content "$root\api\build\coverage\clover.xml"
  $tot = 0; $cov = 0
  foreach ($f in $x.SelectNodes('//file')) { if ($f.name.Replace('\', '/') -match '/app/Modules/') { $tot += [int]$f.metrics.statements; $cov += [int]$f.metrics.coveredstatements } }
  $pct = [math]::Round(100 * $cov / $tot, 1)
  Write-Host "Coverage api/app/Modules: $pct% (batas 80%)"
  $script:covNote = "Modules $pct%"
  if ($pct -lt 80) { return $false }
  $global:LASTEXITCODE = 0
}
if ($script:covNote) { $results[$results.Count - 1].Note = $script:covNote }

# --- Web ---
Step 'ESLint' { & "$PSScriptRoot\web.ps1" lint }
Step 'Typecheck (nuxt typecheck)' { & "$PSScriptRoot\web.ps1" typecheck }
Step 'Vitest + coverage' { & "$PSScriptRoot\web.ps1" 'npm install --no-audit --no-fund >/dev/null 2>&1; npx nuxt prepare >/dev/null 2>&1; npx vitest run --coverage' }

# --- Dependensi ---
Step 'composer audit' { Push-Location "$root\api"; try { composer audit --locked } finally { Pop-Location } }
Step 'npm audit (High ke atas, termasuk dev)' { & "$PSScriptRoot\web.ps1" 'npm audit --audit-level=high' }

# --- Trivy ---
Step 'Trivy (vuln, secret, misconfig; HIGH dan CRITICAL)' {
  docker run --rm -v "${root}:/src" -v trivy_cache:/root/.cache aquasec/trivy:latest fs --scanners vuln,secret,misconfig --severity HIGH,CRITICAL --exit-code 1 `
    --skip-dirs api/vendor --skip-dirs web/node_modules --skip-dirs web/.nuxt --skip-dirs web/.output --skip-dirs web/coverage --skip-dirs api/public `
    --skip-dirs api/build --skip-dirs api/storage --skip-dirs security-reports --format table -o /src/security-reports/trivy.txt /src 2>&1 | Select-Object -Last 3
}

# --- Build gabungan, e2e, SonarQube, ZAP ---
$needBuild = (-not $SkipE2e) -or (-not $SkipZap)
if ($needBuild) { Step 'Build gabungan (nuxt generate ke api/public)' { & "$PSScriptRoot\build.ps1" } }
if (-not $SkipE2e) { Step 'Playwright e2e (build gabungan lewat Apache, CSP aktif)' { & "$PSScriptRoot\e2e.ps1" -Merged } }
if (-not $SkipSonar) { Step 'SonarQube (Quality Gate)' { & "$PSScriptRoot\sonar.ps1" } }
if (-not $SkipZap) { Step 'OWASP ZAP (baseline + API scan, pemilik dan member)' { & "$PSScriptRoot\zap.ps1" } }

$lines = @('# Ringkasan pengamanan', '', "Dijalankan: $(Get-Date -Format 'yyyy-MM-dd HH:mm')", '', '| Gerbang | Hasil | Detik | Catatan |', '| --- | --- | --- | --- |')
foreach ($r in $results) { $lines += "| $($r.Gate) | $($r.Result) | $($r.Seconds) | $($r.Note) |" }
Set-Content (Join-Path $out 'summary.md') $lines -Encoding utf8
Write-Host "`n$($lines -join "`n")"
if (@($results | Where-Object Result -eq 'GAGAL').Count -gt 0) { exit 1 }
