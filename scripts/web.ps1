# Menjalankan perintah npm untuk web/ di dalam Docker.
# Contoh: .\scripts\web.ps1 lint | typecheck | test | generate
param([Parameter(Mandatory = $true, Position = 0)][string]$Task)
$root = Split-Path -Parent $PSScriptRoot
$prep = 'npm install --no-audit --no-fund && npx nuxt prepare'
$cmd = switch ($Task) {
  'lint'      { "$prep && npm run lint" }
  'typecheck' { "$prep && npm run typecheck" }
  'test'      { "$prep && npm test" }
  'generate'  { "$prep && npm run generate" }
  default     { $Task }
}
docker compose -f "$root\compose.yaml" run --rm --no-deps web sh -c $cmd
exit $LASTEXITCODE
