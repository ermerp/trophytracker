import { describe, expect, it } from "vitest";
import backupYml from "../.github/workflows/backup.yml?raw";
import deployYml from "../.github/workflows/deploy.yml?raw";
import marktYml from "../.github/workflows/markt.yml?raw";
import storeYml from "../.github/workflows/store.yml?raw";
import skriptRoh from "../scripts/d1-export.sh?raw";

/** Ohne Kommentare - Workflows und Skript erklaeren die Regel selbst. */
const ohneKommentare = (s: string) => s.replace(/^[ \t]*#.*\n/gm, "");

const workflows = {
	"backup.yml": ohneKommentare(backupYml),
	"deploy.yml": ohneKommentare(deployYml),
	"markt.yml": ohneKommentare(marktYml),
	"store.yml": ohneKommentare(storeYml),
};
const skript = ohneKommentare(skriptRoh);

/** Die Schritte eines Workflows, je Schritt sein Text ab `- `. */
const schritte = (workflow: string) => workflow.split(/^ {6}- /m).slice(1);
const name = (s: string) => /^(?:name|uses): (.+)$/m.exec(s)?.[1] ?? "";

/**
 * `wrangler d1 export --remote` nennt von sich aus einen eine Stunde gueltigen
 * Download-Link zum vollstaendigen Dump. Ueber cloudflare/wrangler-action stand
 * er seit dem 04.09.2026 im oeffentlichen Log jedes Deploy- und Backup-Laufs
 * (Nachtrag f1v, 10.12.2026, docs/lehren.md). Der Export laeuft deshalb nur
 * noch ueber scripts/d1-export.sh, das die Ausgabe in eine Datei umleitet.
 *
 * Gelesen werden Workflows und Skript selbst, nicht eine Abschrift - ausfuehren
 * kann diese Testumgebung (workerd) beide nicht. Das Verhalten des Skripts ist
 * am 10.12.2026 mit einem nachgebauten `npx` belegt (Link und Fehlercode in der
 * Ausgabe; im Log nur Rueckgabewert und Code).
 */
describe("D1-Export ohne Ausgabe im Log (Nachtrag f1v)", () => {
	it("kein Workflow ruft d1 export selbst auf, weder ueber wrangler-action noch direkt", () => {
		for (const [datei, workflow] of Object.entries(workflows)) {
			expect(workflow, datei).not.toMatch(/d1\s+export/);
		}
	});

	it("Deploy und Sicherung exportieren ueber das Skript, vor der Pruefung", () => {
		for (const [datei, schrittName, ausgabe] of [
			["deploy.yml", "Datenbank sichern", "backup.sql"],
			["backup.yml", "SQL-Dump erzeugen", "export/backup.sql"],
		] as const) {
			const liste = schritte(workflows[datei]);
			const s = liste.find((t) => name(t) === schrittName);
			expect(s, `${datei}: ${schrittName}`).toBeDefined();
			expect(s).not.toMatch(/wrangler-action/);
			expect(s).toMatch(new RegExp(`^ {8}run: scripts/d1-export\\.sh ${ausgabe.replace(/[./]/g, "\\$&")} trophytracker$`, "m"));
			expect(s).toMatch(/CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_API_TOKEN \}\}/);
			expect(s).toMatch(/CLOUDFLARE_ACCOUNT_ID: \$\{\{ secrets\.CLOUDFLARE_ACCOUNT_ID \}\}/);
			const namen = liste.map(name);
			expect(namen.indexOf(schrittName)).toBeLessThan(namen.indexOf("Sicherung prüfen"));
		}
	});

	it("das Skript leitet stdout und stderr von Wrangler in eine Datei um", () => {
		const aufrufe = skript.split("\n").filter((z) => /\bwrangler\b/.test(z));
		expect(aufrufe).toHaveLength(1);
		expect(aufrufe[0]).toMatch(/^npx wrangler d1 export "\$datenbank" --remote --output="\$ausgabe" > "\$protokoll" 2>&1 \|\| rc=\$\?$/);
	});

	it("die umgeleitete Ausgabe kommt nie ins Log, hoechstens ihre Fehlercodes als Zahlen", () => {
		const zeilen = skript.split("\n").filter((z) => z.includes("$protokoll"));
		// Anlegen, loeschen, beschreiben - und genau ein Lesen, das nur Ziffern durchlaesst.
		const lesen = zeilen.filter((z) => !/^protokoll=\$\(mktemp /.test(z) && !/^trap 'rm -f "\$protokoll"' EXIT$/.test(z) && !/^npx wrangler /.test(z));
		expect(lesen).toEqual([`  codes=$(grep -oE 'code: [0-9]+' "$protokoll" | grep -oE '[0-9]+' | sort -u | tr '\\n' ' ' || true)`]);
		expect(skript).toMatch(/^protokoll=\$\(mktemp "\$\{RUNNER_TEMP:-/m);
	});

	it("eine leere oder fehlende Ausgabedatei laesst den Schritt scheitern", () => {
		expect(skript).toMatch(/^rm -f "\$ausgabe"$/m);
		expect(skript).toMatch(/^test -s "\$ausgabe" \|\| \{ .*exit 1; \}$/m);
	});
});
