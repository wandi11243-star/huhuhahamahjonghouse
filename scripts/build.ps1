# Build gabungan: Nuxt (nuxt generate) disalin ke api/public, jadi satu aplikasi Laravel yang menyajikan semuanya.
# Pakai: .\scripts\build.ps1            (generate lewat Docker lalu salin)
#        .\scripts\build.ps1 -SkipWeb   (hanya salin hasil generate yang sudah ada di web/.output/public)
param([switch]$SkipWeb)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$src = Join-Path $root 'web\.output\public'
$pub = Join-Path $root 'api\public'
$manifest = Join-Path $pub '.build-manifest'
# File milik Laravel, tidak boleh tertimpa atau terhapus oleh build.
$protected = @('index.php', '.htaccess', '.build-manifest')

if (-not $SkipWeb) {
  # Docker menulis log ke stderr; itu bukan kegagalan, jadi hanya kode keluar yang dicek.
  $ErrorActionPreference = 'Continue'
  & "$PSScriptRoot\web.ps1" generate
  $code = $LASTEXITCODE
  $ErrorActionPreference = 'Stop'
  if ($code -ne 0) { throw 'nuxt generate gagal.' }
}
if (-not (Test-Path (Join-Path $src 'index.html'))) { throw "Hasil generate tidak ada di $src. Jalankan tanpa -SkipWeb." }

# Hapus hasil build sebelumnya (daftar disimpan di .build-manifest), supaya halaman atau aset lama tidak menumpuk.
if (Test-Path $manifest) {
  foreach ($name in Get-Content $manifest) {
    if ($name -and ($protected -notcontains $name)) { Remove-Item -LiteralPath (Join-Path $pub $name) -Recurse -Force -ErrorAction SilentlyContinue }
  }
}

# Cangkang SPA disalin sebagai app.html (bukan index.html) supaya Apache tidak menyajikannya langsung:
# SpaController yang menyajikannya, lengkap dengan CSP. index.html, 200.html, dan 404.html dari Nuxt tidak dipakai.
$skip = @('index.html', '200.html', '404.html')
$names = @()
foreach ($item in Get-ChildItem -LiteralPath $src -Force) {
  if ($skip -contains $item.Name) { continue }
  if ($protected -contains $item.Name) { throw "Hasil generate memuat $($item.Name), bentrok dengan file Laravel." }
  Copy-Item -LiteralPath $item.FullName -Destination $pub -Recurse -Force
  $names += $item.Name
}
Copy-Item -LiteralPath (Join-Path $src '200.html') -Destination (Join-Path $pub 'app.html') -Force
$names += 'app.html'
Set-Content -Path $manifest -Value $names -Encoding utf8
Write-Host "Build gabungan selesai: $($names.Count) entri disalin ke api/public."
