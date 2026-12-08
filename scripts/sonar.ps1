# SonarQube Community lokal: nyalakan, scan, lalu baca Quality Gate.
# Prasyarat: .\scripts\security.ps1 sudah membuat coverage (api/build/coverage/clover.xml dan web/coverage/lcov.info).
# Pakai: .\scripts\sonar.ps1        Hasil ringkas ke security-reports/sonar.md. Exit 1 bila Quality Gate gagal.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root 'security-reports'
New-Item -ItemType Directory -Force $out | Out-Null
$url = 'http://localhost:9000'
$passFile = Join-Path $out 'sonar-admin.txt'

function Invoke-Sonar([string]$Method, [string]$Path, $Body = $null, [string]$User = 'admin', [string]$Pass = '') {
  $h = @{ Authorization = 'Basic ' + [Convert]::ToBase64String([Text.Encoding]::ASCII.GetBytes("${User}:${Pass}")) }
  if ($Body) { return Invoke-RestMethod -Method $Method -Uri "$url$Path" -Headers $h -Body $Body }
  return Invoke-RestMethod -Method $Method -Uri "$url$Path" -Headers $h
}

# Coverage PHP dihasilkan di container (/app/...). Ubah ke jalur relatif terhadap root repo agar Sonar bisa memetakannya.
$clover = Join-Path $root 'api\build\coverage\clover.xml'
if (-not (Test-Path $clover)) { throw 'Coverage PHP belum ada. Jalankan .\scripts\security.ps1 dulu.' }
$xml = Get-Content $clover -Raw
$xml = $xml.Replace('name="/app/', 'name="api/')
Set-Content -Path (Join-Path $root 'api\build\coverage\clover.sonar.xml') -Value $xml -Encoding utf8

$ErrorActionPreference = 'Continue'
docker compose -f "$root\compose.security.yaml" --profile sonar up -d --remove-orphans 2>&1 | Out-Null
$ErrorActionPreference = 'Stop'
Write-Host 'Menunggu SonarQube siap...'
for ($i = 0; $i -lt 90; $i++) {
  try { if ((Invoke-RestMethod "$url/api/system/status").status -eq 'UP') { break } } catch { }
  Start-Sleep 5
}
if ((Invoke-RestMethod "$url/api/system/status").status -ne 'UP') { throw 'SonarQube tidak siap.' }

# Kata sandi admin bawaan (admin/admin) diganti pada pemakaian pertama. Kata sandi baru disimpan di file lokal (di-gitignore).
if (-not (Test-Path $passFile)) {
  $new = 'Hh-' + [Guid]::NewGuid().ToString('N').Substring(0, 16) + '!9a'
  Invoke-Sonar POST '/api/users/change_password' @{ login = 'admin'; previousPassword = 'admin'; password = $new } 'admin' 'admin' | Out-Null
  Set-Content -Path $passFile -Value $new
}
$pass = (Get-Content $passFile -Raw).Trim()
$tok = (Invoke-Sonar POST '/api/user_tokens/generate' @{ name = "scan-$(Get-Date -Format yyyyMMddHHmmss)" } 'admin' $pass).token

$cfg = Get-Content (Join-Path $root 'sonar-project.properties') -Raw
$cfg = $cfg.Replace('api/build/coverage/clover.xml', 'api/build/coverage/clover.sonar.xml')
Set-Content -Path (Join-Path $root 'sonar-project.sonar.properties') -Value $cfg -Encoding ascii

$ErrorActionPreference = 'Continue'
docker run --rm --add-host=host.docker.internal:host-gateway -e SONAR_HOST_URL=http://host.docker.internal:9000 -e SONAR_TOKEN=$tok `
  -v "${root}:/usr/src" sonarsource/sonar-scanner-cli '-Dproject.settings=/usr/src/sonar-project.sonar.properties' '-Dsonar.qualitygate.wait=true' '-Dsonar.qualitygate.timeout=300' 2>&1 | Select-Object -Last 15
$scan = $LASTEXITCODE
$ErrorActionPreference = 'Stop'
Remove-Item (Join-Path $root 'sonar-project.sonar.properties') -ErrorAction SilentlyContinue

$gate = Invoke-Sonar GET '/api/qualitygates/project_status?projectKey=huhu-haha' $null 'admin' $pass
$hot = Invoke-Sonar GET '/api/hotspots/search?project=huhu-haha&status=TO_REVIEW&ps=1' $null 'admin' $pass
$measures = Invoke-Sonar GET '/api/measures/component?component=huhu-haha&metricKeys=bugs,vulnerabilities,security_hotspots,code_smells,coverage,duplicated_lines_density,ncloc' $null 'admin' $pass

$lines = @("# SonarQube", "", "Quality Gate: **$($gate.projectStatus.status)**", "")
foreach ($m in $measures.component.measures) { $lines += "- $($m.metric): $($m.value)" }
$lines += "- hotspot belum direview: $($hot.paging.total)"
$lines += ""
foreach ($c in $gate.projectStatus.conditions) { $lines += "- gerbang $($c.metricKey): $($c.status) (nilai $($c.actualValue), batas $($c.errorThreshold))" }
Set-Content -Path (Join-Path $out 'sonar.md') -Value $lines -Encoding utf8
$lines | ForEach-Object { Write-Host $_ }
if ($gate.projectStatus.status -ne 'OK' -or $scan -ne 0) { exit 1 }
