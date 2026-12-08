# Menjalankan semuanya untuk pengembangan lokal:
#   1. MySQL Laragon (bila belum jalan)  2. Laravel di :8000  3. Nuxt (Docker) di :3000
# Buka http://localhost:3000. Hentikan dengan Ctrl+C.
$root = Split-Path -Parent $PSScriptRoot
. "$PSScriptRoot\env.ps1"

if (-not (Get-Process mysqld -ErrorAction SilentlyContinue)) {
  Write-Host 'Menyalakan MySQL...'
  Start-Process -WindowStyle Hidden mysqld.exe -ArgumentList "--datadir=$($env:HH_MYSQL_DATADIR -replace '\\','/')", '--port=3306', '--bind-address=127.0.0.1'
  Start-Sleep 6
}
$null = docker info 2>$null
if ($LASTEXITCODE -ne 0) { throw 'Docker Desktop belum jalan. Buka dulu, lalu ulangi.' }

Push-Location "$root\api"
try {
  php artisan migrate --force
  # Server bawaan PHP langsung (bukan `artisan serve`, yang tidak meneruskan opsi -d ke proses anak) dengan OPcache:
  # tanpa OPcache setiap permintaan mengompilasi ulang seluruh framework (~1 detik), dengan OPcache ~60 ms.
  # Server ini satu utas, jadi kecepatan per permintaan menentukan apakah layar yang memanggil beberapa API terasa macet.
  # Router Laravel membaca folder kerja sebagai public/, jadi proses dijalankan dari api\public.
  $router = "$root\api\vendor\laravel\framework\src\Illuminate\Foundation\resources\server.php"
  $api = Start-Process php -WorkingDirectory "$root\api\public" -ArgumentList '-d', 'zend_extension=opcache', '-d', 'opcache.enable_cli=1', '-d', 'opcache.revalidate_freq=0',
    '-S', '127.0.0.1:8000', "`"$router`"" -PassThru -NoNewWindow
  Pop-Location; Push-Location $root
  docker compose up web
} finally {
  if ($api -and -not $api.HasExited) { & taskkill.exe /PID $api.Id /T /F | Out-Null }
  Pop-Location
}
