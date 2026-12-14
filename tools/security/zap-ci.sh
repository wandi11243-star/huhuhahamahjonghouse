#!/usr/bin/env bash
# OWASP ZAP di CI (Linux): baseline pasif + API scan sebagai pemilik dan member, terhadap Apache sungguhan.
# Prasyarat: api/ sudah composer install + .env + migrate:fresh --seed, public/ berisi build gabungan,
# Apache jalan di 127.0.0.1:8002 (lihat .github/workflows/security.yml). Laporan ke security-reports/.
# Gagal (exit 1) bila ada alert High/Medium, kecuali IGNORE di zap-rules.tsv atau positif palsu terperiksa di zap-false-positives.tsv.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/security-reports"
BASE="http://127.0.0.1:8002"
ZAP="ghcr.io/zaproxy/zaproxy:stable"
mkdir -p "$OUT" && chmod 777 "$OUT"
cp "$ROOT/tools/security/zap-rules.tsv" "$OUT/zap-rules.tsv"

session() { # $1 = owner|member; mengisi COOKIE dan XSRF
  local jar; jar="$(mktemp)"
  local H=(-H "Origin: $BASE" -H "Referer: $BASE/" -H "Accept: application/json" -H "Content-Type: application/json")
  curl -sf -c "$jar" -b "$jar" "${H[@]}" "$BASE/api/v1/staff/status" >/dev/null
  xsrf() { python3 -c 'import sys,urllib.parse;print(urllib.parse.unquote(sys.argv[1]))' "$(awk '$6=="XSRF-TOKEN"{print $7}' "$jar")"; }
  if [ "$1" = owner ]; then
    curl -sf -c "$jar" -b "$jar" "${H[@]}" -H "X-XSRF-TOKEN: $(xsrf)" -d '{"name":"Pemilik ZAP","username":"zap","password":"pemilik-zap","pin":"482916","phone":"081200000099"}' "$BASE/api/v1/staff/setup" >/dev/null
  else
    curl -sf -c "$jar" -b "$jar" "${H[@]}" -H "X-XSRF-TOKEN: $(xsrf)" -d '{"name":"Member ZAP","nickname":"ZapMember","phone":"081200000098","pin":"482917","agreed":true}' "$BASE/api/v1/member/register" >/dev/null
  fi || return 1
  XSRF="$(xsrf)"
  COOKIE="$(awk '$6!=""&&$0!~/^#HttpOnly_/{print $6"="$7} $0~/^#HttpOnly_/{print $6"="$7}' "$jar" | paste -sd';' -)"
  rm -f "$jar"
}

echo "== ZAP baseline (pasif) =="
docker run --rm --network host -v "$OUT:/zap/wrk:rw" "$ZAP" zap-baseline.py -t "$BASE" -c zap-rules.tsv -J zap-baseline.json -r zap-baseline.html -I -m 3 | tail -8
REPORTS=(zap-baseline.json)

# OpenAPI dari Scramble. Rute yang mengubah sesi dikeluarkan supaya sesi uji tidak putus di tengah scan.
(cd "$ROOT/api" && php artisan scramble:export --path="$OUT/openapi.json" >/dev/null)
python3 - "$OUT" "$BASE" <<'PY'
import json, re, sys
out, base = sys.argv[1], sys.argv[2]
spec = json.load(open(f"{out}/openapi.json", encoding="utf-8"))
spec["paths"] = {p: v for p, v in spec["paths"].items() if not re.search(r"logout|/pin|/block|/staff/setup|/login|/register", p)}
spec["servers"] = [{"url": base + "/api"}]
json.dump(spec, open(f"{out}/openapi-zap.json", "w", encoding="utf-8"))
PY

for kind in owner member; do
  echo "== ZAP API scan ($kind) =="
  session "$kind" || { echo "gagal membuat sesi $kind"; exit 1; }
  rep=""
  i=0
  for kv in "cookie|Cookie|$COOKIE" "xsrf|X-XSRF-TOKEN|$XSRF" "origin|Origin|$BASE" "referer|Referer|$BASE/"; do
    IFS='|' read -r d m v <<<"$kv"
    rep+=" -config replacer.full_list($i).description=$d -config replacer.full_list($i).enabled=true -config replacer.full_list($i).matchtype=REQ_HEADER -config replacer.full_list($i).matchstr=$m -config replacer.full_list($i).regex=false -config replacer.full_list($i).replacement=$v"
    i=$((i+1))
  done
  docker run --rm --network host -v "$OUT:/zap/wrk:rw" "$ZAP" zap-api-scan.py -t openapi-zap.json -f openapi -c zap-rules.tsv -J "zap-api-$kind.json" -r "zap-api-$kind.html" -I -T 60 -z "-config scanner.maxScanDurationInMins=20 $rep" | tail -8
  REPORTS+=("zap-api-$kind.json")
done

# Gerbang: risiko >= 2 (Medium/High) yang bukan IGNORE di zap-rules.tsv = gagal.
python3 - "$OUT" "$ROOT/tools/security/zap-false-positives.tsv" "${REPORTS[@]}" <<'PY'
import json, os, re, sys
out, reports = sys.argv[1], sys.argv[3:]
fp = [l.rstrip("\r\n").split("\t")[:2] for l in open(sys.argv[2], encoding="utf-8") if re.match(r"\d+\t", l)]
def real(a):  # jumlah temuan yang bukan positif palsu terperiksa (dibatasi per plugin dan alamat)
    urls = [u for p, u in fp if p == a["pluginid"]]
    return sum(not any(re.search(u, i["uri"], re.I) for u in urls) for i in a["instances"]) if urls else 1
ignored = {l.split("\t")[0] for l in open(f"{out}/zap-rules.tsv", encoding="utf-8") if "\tIGNORE" in l}
lines, failed = ["# OWASP ZAP", ""], False
for r in reports:
    path = os.path.join(out, r)
    if not os.path.exists(path):
        lines.append(f"- {r}: laporan tidak dihasilkan"); failed = True; continue
    alerts = [(int(a["riskcode"]), a["name"], a["count"], a["pluginid"], real(a)) for s in json.load(open(path, encoding="utf-8"))["site"] for a in s["alerts"]]
    bad = [a for a in alerts if a[0] >= 2 and a[3] not in ignored and a[4] > 0]
    lines += [f"## {r}", "", f"High/Medium: {len(bad)}, total jenis alert: {len(alerts)}", ""]
    lines += [f"- [risk {a[0]}] {a[1]} x{a[2]} (plugin {a[3]})" + ("" if a[4] else ", positif palsu terperiksa") for a in sorted(alerts, reverse=True)]
    lines.append("")
    failed |= bool(bad)
open(f"{out}/zap.md", "w", encoding="utf-8").write("\n".join(lines))
print("\n".join(lines))
sys.exit(1 if failed else 0)
PY
