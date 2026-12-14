# Menjalankan Apache Laragon (dengan PHP lewat php-cgi/FastCGI) terhadap api/public, supaya .htaccess diuji seperti di hosting.
# Dipakai oleh e2e.ps1 -Merged. Jalankan sendiri: . .\scripts\apache.ps1; $p = Start-TestApache -Port 8001
function Start-TestApache {
  param([int]$Port = 8001, [int]$FcgiPort = 9101)
  # Port yang sudah dipakai (misalnya server dev proyek lain) membuat uji menembak target yang salah tanpa pesan galat.
  foreach ($p in $Port, $FcgiPort) {
    if (Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue) { throw "Port $p sudah dipakai proses lain. Hentikan dulu, atau pakai port lain." }
  }
  $root = Split-Path -Parent $PSScriptRoot
  $apache =(Get-ChildItem 'C:\laragon\bin\apache' -Directory | Sort-Object Name -Descending | Select-Object -First 1).FullName
  $tmp = Join-Path $env:TEMP $(if ($Port -eq 8001) { 'hh-apache' } else { "hh-apache-$Port" })
  New-Item -ItemType Directory -Force $tmp | Out-Null
  $phpdir = Split-Path -Parent (Get-Command php).Source
  $docroot = Join-Path $root 'api\public'
  $conf = (Get-Content "$PSScriptRoot\apache-test.conf.tpl" -Raw).
    Replace('{{APACHE}}', $apache.Replace('\', '/')).Replace('{{PORT}}', "$Port").Replace('{{TMP}}', $tmp.Replace('\', '/')).
    Replace('{{FCGI}}', "$FcgiPort").Replace('{{DOCROOT}}', $docroot.Replace('\', '/'))
  Set-Content -Path (Join-Path $tmp 'httpd.conf') -Value $conf -Encoding ascii
  # php-cgi berhenti sendiri setelah 500 permintaan (PHP_FCGI_MAX_REQUESTS) dan tidak ada yang menghidupkannya lagi: matikan batas itu.
  $env:PHP_FCGI_MAX_REQUESTS = '0'
  $script:fcgi = Start-Process (Join-Path $phpdir 'php-cgi.exe') -ArgumentList '-d', 'zend_extension=opcache', '-b', "127.0.0.1:$FcgiPort" -PassThru -WindowStyle Hidden
  $p = Start-Process (Join-Path $apache 'bin\httpd.exe') -ArgumentList '-f', (Join-Path $tmp 'httpd.conf') -PassThru -WindowStyle Hidden
  Start-Sleep 3
  if ($p.HasExited) { throw "Apache gagal jalan. Lihat $tmp\error.log" }
  return $p
}
function Stop-TestApache {
  param($Process)
  if ($Process -and -not $Process.HasExited) { & taskkill.exe /PID $Process.Id /T /F | Out-Null }
  if ($script:fcgi -and -not $script:fcgi.HasExited) { & taskkill.exe /PID $script:fcgi.Id /T /F | Out-Null }
}
