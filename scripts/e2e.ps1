# Uji e2e dengan browser sungguhan. Memakai database terpisah (huhuhaha_e2e), tidak menyentuh data pengembangan.
#   1. MySQL Laragon  2. API e2e di :8001  3. Nuxt dev di :3100 + Playwright di Docker
# Pakai: .\scripts\e2e.ps1            (semua)   .\scripts\e2e.ps1 -Grep "alur"   (satu uji)
#        .\scripts\e2e.ps1 -Merged     (uji build gabungan lewat Apache + .htaccess, tanpa Nuxt dev; jalankan build.ps1 dulu)
param([string]$Grep = '', [switch]$Merged, [int]$Port = 8001)
$root = Split-Path -Parent $PSScriptRoot
. "$PSScriptRoot\env.ps1"

if (-not (Get-Process mysqld -ErrorAction SilentlyContinue)) {
  Start-Process -WindowStyle Hidden mysqld.exe -ArgumentList "--datadir=$($env:HH_MYSQL_DATADIR.Replace('\','/'))", '--port=3306', '--bind-address=127.0.0.1'
  Start-Sleep 8
}
$null = docker info 2>$null
if ($LASTEXITCODE -ne 0) { throw 'Docker Desktop belum jalan. Buka dulu, lalu ulangi.' }

mysql -uroot -e 'CREATE DATABASE IF NOT EXISTS huhuhaha_e2e CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci'
$env:DB_DATABASE = 'huhuhaha_e2e'
# Meniru produksi: tanpa debug, dan tanpa skrip browser-logger milik Laravel Boost (paket dev yang menyuntik skrip inline ke HTML).
$env:APP_DEBUG = 'false'
# Kasir tetap di /pos selama tes, walau .env lokal mengisi ADMIN_URL (subdomain admin).
$env:ADMIN_URL = ' '
$env:BOOST_BROWSER_LOGS_WATCHER = 'false'
$env:SANCTUM_STATEFUL_DOMAINS = 'localhost:3100,127.0.0.1:3100,host.docker.internal:' + $Port
$env:APP_URL = if ($Merged) { "http://host.docker.internal:$Port" } else { 'http://localhost:3100' }
if ($Merged -and -not (Test-Path "$root\api\public\app.html")) { throw 'api/public/app.html belum ada. Jalankan .\scripts\build.ps1 dulu.' }
Push-Location "$root\api"
try {
  php artisan config:clear | Out-Null
  if ((php artisan config:show database.connections.mysql.database | Out-String) -notmatch 'huhuhaha_e2e') { throw 'Database e2e tidak terbaca, dihentikan supaya data pengembangan aman.' }
  php artisan migrate:fresh --seed --force
  if ($Merged) { . "$PSScriptRoot\apache.ps1"; $api = Start-TestApache -Port $Port -FcgiPort ($Port + 1100) }
  else { $api = Start-Process php -ArgumentList 'artisan', 'serve', '--host=0.0.0.0', "--port=$Port" -PassThru -WindowStyle Hidden }
  Start-Sleep 4
  $grepArg = if ($Grep) { "--grep `"$Grep`"" } else { '' }
  $inner = if ($Merged) { "npm install --no-audit --no-fund && npx playwright test $grepArg" } else { "npm install --no-audit --no-fund && npx nuxt prepare && (npx nuxt dev --port 3100 > /tmp/nuxt.log 2>&1 &) && for i in `$(seq 1 90); do curl -sf http://127.0.0.1:3100/ >/dev/null && break; sleep 2; done && npx playwright test $grepArg" }
  $base = if ($Merged) { "http://host.docker.internal:$Port" } else { 'http://127.0.0.1:3100' }
  docker run --rm --add-host=host.docker.internal:host-gateway -e BASE=$base -e API_PROXY=http://host.docker.internal:$Port -e NUXT_TELEMETRY_DISABLED=1 -e CI=true `
    -v "${root}\web:/app" -v web_node_modules:/app/node_modules -w /app mcr.microsoft.com/playwright:v1.65.2-noble sh -c $inner
  $code = $LASTEXITCODE
}
finally {
  if ($Merged) { Stop-TestApache $api }
  elseif ($api -and -not $api.HasExited) { & taskkill.exe /PID $api.Id /T /F | Out-Null }
  Pop-Location
}
exit $code
