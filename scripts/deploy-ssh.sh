#!/usr/bin/env bash
set -euo pipefail

umask 077
dir="$(mktemp -d)"
trap 'rm -rf "$dir"' EXIT
printf '%s\n' "$SSH_PRIVATE_KEY" | tr -d '\r' > "$dir/key"
printf '%s\n' "$SSH_KNOWN_HOSTS" | tr -d '\r' > "$dir/known_hosts"
printf '%s\n' '#!/bin/sh' 'printf "%s\n" "$SSH_PASSPHRASE"' > "$dir/askpass"
chmod 700 "$dir/askpass"
export SSH_ASKPASS="$dir/askpass" SSH_ASKPASS_REQUIRE=force
connection=(ssh -T -p 2223 -i "$dir/key" -o IdentitiesOnly=yes -o ConnectTimeout=15
    -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$dir/known_hosts"
    -o PasswordAuthentication=no -o KbdInteractiveAuthentication=no
    howy8856@masiwang.iixcp.rumahweb.net)

case "$1" in
    check)
        "${connection[@]}" 'test -w "$HOME/huhuhahamahjong" && test -w "$HOME/public_html/huhuhahamahjong/public" && php -v'
        ;;
    deploy)
        tar -C release -czf - . | "${connection[@]}" "bash -c '$(cat scripts/backup-database.sh scripts/install-cpanel-release.sh)'"
        ;;
    *) exit 2 ;;
esac
