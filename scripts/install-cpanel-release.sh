set -euo pipefail

app="$HOME/huhuhahamahjong"
web="$HOME/public_html/huhuhahamahjong/public"
test -f "$app/.env"
test -f "$web/index.php"
test -f "$HOME/bin/composer"

stage="$(mktemp -d "$HOME/huhuhaha-release.XXXXXXXX")"
trap "rm -rf -- \"$stage\"" EXIT
tar -xzf - -C "$stage"
test -f "$stage/artisan"
test -f "$stage/public/app.html"
test -s "$stage/public/build.txt"
test ! -e "$stage/.env"

cd "$app"
cp -R "$stage/." "$app/"
php "$HOME/bin/composer" install --no-dev --optimize-autoloader --no-interaction --no-scripts
php artisan package:discover --ansi
php artisan migrate --force
php artisan config:cache
php artisan route:cache

find "$stage/public" -mindepth 1 -maxdepth 1 ! -name index.php ! -name build.txt -exec cp -R {} "$web/" \;
find "$web" -type d -exec chmod 0755 {} +
find "$web" -type f -exec chmod 0644 {} +
install -m 0644 "$stage/public/build.txt" "$web/build.txt"
