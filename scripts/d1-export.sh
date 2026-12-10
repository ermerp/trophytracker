#!/usr/bin/env bash
#
# Zieht einen SQL-Dump der D1-Datenbank, ohne dass Wrangler ins Log schreibt.
#
#   scripts/d1-export.sh <ausgabe.sql> [datenbank]
#
# Braucht CLOUDFLARE_API_TOKEN und CLOUDFLARE_ACCOUNT_ID in der Umgebung.
# Deploy-Job (15.2) und Backup-Action (14.2) rufen dasselbe Skript.
#
# Warum nicht cloudflare/wrangler-action: `wrangler d1 export --remote` nennt
# von sich aus einen vorsignierten Download-Link zum VOLLSTAENDIGEN Dump, eine
# Stunde gueltig ("You can also download your export from the following URL
# manually ..."). Die Action reicht jede Zeile ins Log, und das Log dieses
# Repositories ist oeffentlich (Nachtrag f1v, docs/lehren.md). Hier geht die
# gesamte Ausgabe von Wrangler - stdout und stderr - in eine Datei im
# Runner-Temp, die nie ins Log kommt und am Ende geloescht wird.
#
# Im Fehlerfall erscheinen nur Zahlen: der Rueckgabewert und die Fehlercodes
# der Cloudflare-API ("[code: 7500]"), die Wrangler nennt. Bewusst KEIN
# gefilterter Auszug der Ausgabe (etwa ohne Zeilen mit "http"): Eine Sperrliste
# haelt nur, was sie kennt - ein umbrochener Link, ein Link ohne Schema oder
# eine Fehlermeldung mit SQL-Text kaemen durch. Wer mehr braucht, ruft das
# Skript lokal auf; dort ist das Log nicht oeffentlich.
#
# Die Bytezahl des Dumps nennt scripts/sicherung-pruefen.sh, das in beiden
# Workflows danach laeuft - hier nur, ob die Datei da und nicht leer ist.
set -euo pipefail

ausgabe="${1:?Aufruf: $0 <ausgabe.sql> [datenbank]}"
datenbank="${2:-trophytracker}"

protokoll=$(mktemp "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/d1-export.XXXXXX")
trap 'rm -f "$protokoll"' EXIT

# Eine Datei aus einem frueheren Lauf darf die Pruefung unten nicht bestehen.
rm -f "$ausgabe"

rc=0
npx wrangler d1 export "$datenbank" --remote --output="$ausgabe" > "$protokoll" 2>&1 || rc=$?

if [ "$rc" != 0 ]; then
  codes=$(grep -oE 'code: [0-9]+' "$protokoll" | grep -oE '[0-9]+' | sort -u | tr '\n' ' ' || true)
  echo "::error::d1 export gescheitert, Rückgabewert $rc; API-Fehlercodes: ${codes:-keine}(Ausgabe nicht im Log, siehe scripts/d1-export.sh)"
  exit 1
fi

test -s "$ausgabe" || { echo "::error::d1 export endete ohne Fehler, aber $ausgabe fehlt oder ist leer"; exit 1; }
echo "d1 export: beendet, Rückgabewert 0 (Ausgabe von Wrangler nicht im Log)"
