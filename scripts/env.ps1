# Menaruh PHP 8.4, Composer, dan MySQL Laragon di PATH untuk sesi PowerShell ini.
# Pakai: . .\scripts\env.ps1
$laragon = 'C:\laragon'
$php = Get-ChildItem "$laragon\bin\php" -Directory | Where-Object Name -like 'php-8.4*' | Sort-Object Name -Descending | Select-Object -First 1
if (-not $php) { throw 'PHP 8.4 tidak ditemukan di Laragon.' }
$mysql = Get-ChildItem "$laragon\bin\mysql" -Directory | Sort-Object Name -Descending | Select-Object -First 1
$env:Path = "$($php.FullName);$laragon\bin\composer;$($mysql.FullName)\bin;$env:Path"
$env:HH_MYSQL_DATADIR = Get-ChildItem "$laragon\data" -Directory -Filter 'mysql*' | Select-Object -First 1 -ExpandProperty FullName
Write-Host "PHP  : $($php.Name)"
Write-Host "MySQL: $($mysql.Name)"
