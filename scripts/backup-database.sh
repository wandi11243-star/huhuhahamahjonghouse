# Cadangan database sebelum rilis. Dijalankan di server oleh deploy-ssh.sh, mendahului install-cpanel-release.sh.
# Isi berkas ini dikirim di dalam kutip tunggal, jadi jangan memakai kutip tunggal di sini.
set -euo pipefail

(
    umask 077
    cd "$HOME/huhuhahamahjong"
    backups="$HOME/huhuhaha-backups"
    mkdir -p "$backups"
    options="$(mktemp)"
    trap "rm -f -- \"$options\"" EXIT

    # Sandi dibaca dari konfigurasi aplikasi ke berkas sementara, supaya tidak muncul di log atau daftar proses.
    php > "$options" <<"PHP"
<?php
require "vendor/autoload.php";
$app = require "bootstrap/app.php";
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$db = config("database.connections.".config("database.default"));
$quote = fn ($value) => "\"".addcslashes((string) $value, "\\\"")."\"";
echo "[client]\nhost=", $quote($db["host"]), "\nport=", (int) $db["port"], "\nuser=", $quote($db["username"]), "\npassword=", $quote($db["password"]), "\n";
echo "[backup]\n# ", $db["database"], "\n";
PHP
    name="$(sed -n "/^\[backup\]/{n;s/^# //p;}" "$options")"
    test -n "$name"

    dump="$(command -v mariadb-dump || command -v mysqldump)"
    file="$backups/$(date +%Y%m%d-%H%M%S).sql.gz"
    "$dump" --defaults-extra-file="$options" --single-transaction --quick --no-tablespaces "$name" | gzip > "$file.part"
    gzip -t "$file.part"
    # Baris penutup hanya ada kalau dump selesai utuh.
    zcat "$file.part" | tail -n 3 | grep -q "Dump completed"
    tables="$(zcat "$file.part" | grep -c "^CREATE TABLE")"
    test "$tables" -ge 20
    mv "$file.part" "$file"
    echo "Cadangan database: $file ($tables tabel, $(wc -c < "$file") byte)"

    # Simpan 10 cadangan terakhir.
    ls -1t "$backups"/*.sql.gz | tail -n +11 | while read -r old; do rm -f -- "$old"; done
)

