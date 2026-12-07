import { Hono } from "hono";
import {
	DIGITALE_QUELLEN,
	ZUSTAENDE,
	type DigitaleQuelle,
	type PhysicalCopyFelder,
	type PhysicalCopyZeile,
	type Zustand,
} from "../db/ownership";
import type { Repositories } from "../db";
import type { PlanZeile } from "../db/plan";
import { EAN_MUSTER } from "../domain/ean";
import type { AppEnv } from "../types";
import { ISO_DATUM, liesJson } from "./validierung";

/**
 * Besitz erfassen: physische Exemplare und digitale Berechtigungen
 * (Abschnitt 12, Use Case 1).
 *
 * Die Eingabefelder sind deutsch, die Spalten englisch. Uebersetzt wird
 * genau hier, nirgends sonst.
 *
 * Seit Stufe 15 (Entscheidung des Nutzers vom 16.09.2026) erledigt das
 * Erfassen offene Kauf- und Wunscheintraege am Release und am Spiel von
 * selbst - die Disc immer, digital seit f1p nur, was `src/db/erfuellt.ts`
 * erfuellt nennt (Entscheidung vom 07.12.2026); Abschnitt 5 nennt das als zweite
 * Ausnahme neben der Kopplung 5.5. Die Antwort zaehlt sie auf, damit die
 * Oberflaeche es sagen und mit "Rueckgaengig" wieder oeffnen kann, und nennt
 * mit `aufListe`, ob das Release schon auf To-Do oder im Backlog steht -
 * sonst bietet sie "ins Backlog uebernehmen" an.
 */

/** Was das Erfassen erledigt (Abschnitt 5) und wonach "ins Backlog" fragt. */
const ERLEDIGT_DURCH_BESITZ = ["kauf", "wunsch"] as const;
const LISTEN = ["todo", "backlog"] as const;

/**
 * Nach dem Erfassen: die offenen Kauf- und Wunscheintraege am Release und am
 * Spiel erledigen - bei der Disc immer, bei einer digitalen Berechtigung nur,
 * wenn der Release danach `DIGITAL_ERFUELLT` ist (Nachtrag f1p, Abschnitt 5:
 * Disc-Fassung `nein` und Kauf, oder PS Plus und gespielt). `trial` und
 * `sonstiges` erfuellen nie; die Regel fragt nach dem Anlegen den Stand.
 */
export async function absichtenErledigen(repos: Repositories, releaseId: number, weg: "disc" | "digital") {
	const erfuellt = weg === "disc" || (await repos.plan.digitalErfuellt(releaseId));
	const offen = erfuellt ? await repos.plan.offeneAmZiel(ERLEDIGT_DURCH_BESITZ, { releaseId }) : [];
	await repos.plan.erledigen(offen.map((e) => e.id), "besitz");
	const listen = await repos.plan.offeneAmZiel(LISTEN, { releaseId });
	return {
		absichtenErledigt: offen.map((e) => ({ id: e.id, art: e.kind, titel: e.titel })),
		aufListe: listen.some((e) => e.release_id === releaseId),
	};
}

/**
 * Dieselbe Regel fuer die Discs EINER Huelle (Nachtrag f1h), aber nur der
 * lesende Teil: Je Release die offenen Kauf- und Wunscheintraege am Release
 * und am Spiel, dazu `aufListe` - in einem Batch. Das Erledigen legt
 * `ScanRepository.huelleErfassen` in denselben Batch wie die Discs, damit
 * keine Disc ohne ihre erledigten Absichten (und umgekehrt) stehen bleibt.
 * Ein Eintrag, den zwei Releases treffen (Wunsch am Spiel, zwei Plattformen
 * auf einer Huelle), gehoert dem ersten.
 */
export async function absichtenFuerHuelle(
	repos: Repositories,
	ziele: ReadonlyArray<{ releaseId: number; gameId: number }>,
): Promise<Array<{ erledigen: PlanZeile[]; aufListe: boolean }>> {
	const je = await repos.plan.offeneAnZielen(ABSICHTEN_ARTEN, ziele);
	const vergeben = new Set<number>();
	return je.map((zeilen, i) => absichtenAus(zeilen, ziele[i].releaseId, vergeben));
}

/** Die Arten, die `absichtenAus` lesen muss: was Besitz erledigt, und die Listen fuer `aufListe`. */
export const ABSICHTEN_ARTEN = [...ERLEDIGT_DURCH_BESITZ, ...LISTEN] as const;

/**
 * Die Regel selbst, ohne Lesen: aus den offenen Eintraegen am Release und am
 * Spiel (Arten `ABSICHTEN_ARTEN`) die zu erledigenden und `aufListe`. Fuer
 * Schreiber, die die Eintraege in IHREM Lese-Batch holen - die Huelle oben
 * und das Vermerken eines Kaufs (Nachtrag 18t-c). `vergeben`: Eintraege, die
 * schon ein anderes Release derselben Aktion erledigt.
 */
export function absichtenAus(
	zeilen: readonly PlanZeile[],
	releaseId: number,
	vergeben: Set<number> = new Set(),
): { erledigen: PlanZeile[]; aufListe: boolean } {
	const erledigen = zeilen.filter((e) => (ERLEDIGT_DURCH_BESITZ as readonly string[]).includes(e.kind) && !vergeben.has(e.id));
	erledigen.forEach((e) => vergeben.add(e.id));
	return {
		erledigen,
		aufListe: zeilen.some((e) => (LISTEN as readonly string[]).includes(e.kind) && e.release_id === releaseId),
	};
}

type Koerper = Record<string, unknown>;

/**
 * Prueft die Felder eines Exemplars. Nur Felder, die im Koerper vorkommen,
 * landen im Ergebnis - so kann PATCH gezielt einzelne Felder aendern und
 * ein Feld mit null leeren.
 */
function pruefeExemplar(k: Koerper): { felder: PhysicalCopyFelder } | { fehler: string } {
	const felder: PhysicalCopyFelder = {};

	if ("ean" in k) {
		if (k.ean === null || k.ean === "") felder.ean = null;
		else if (typeof k.ean === "string" && EAN_MUSTER.test(k.ean.trim())) felder.ean = k.ean.trim();
		else return { fehler: "EAN muss aus 8 bis 14 Ziffern bestehen." };
	}
	if ("zustand" in k) {
		if (k.zustand === null || k.zustand === "") felder.condition = null;
		else if (typeof k.zustand === "string" && (ZUSTAENDE as readonly string[]).includes(k.zustand)) {
			felder.condition = k.zustand as Zustand;
		} else return { fehler: `Zustand muss einer von ${ZUSTAENDE.join(", ")} sein.` };
	}
	if ("anleitung" in k) {
		if (typeof k.anleitung !== "boolean") return { fehler: "Feld 'anleitung' muss true oder false sein." };
		felder.hasManual = k.anleitung;
	}
	if ("kaufdatum" in k) {
		if (k.kaufdatum === null || k.kaufdatum === "") felder.purchaseDate = null;
		else if (typeof k.kaufdatum === "string" && ISO_DATUM.test(k.kaufdatum)) felder.purchaseDate = k.kaufdatum;
		else return { fehler: "Kaufdatum muss die Form JJJJ-MM-TT haben." };
	}
	if ("kaufpreisCents" in k) {
		if (k.kaufpreisCents === null || k.kaufpreisCents === "") felder.purchasePriceCents = null;
		else if (typeof k.kaufpreisCents === "number" && Number.isInteger(k.kaufpreisCents) && k.kaufpreisCents >= 0) {
			felder.purchasePriceCents = k.kaufpreisCents;
		} else return { fehler: "Kaufpreis muss eine ganze Zahl in Cent sein, nicht negativ." };
	}
	if ("notiz" in k) {
		if (k.notiz === null || k.notiz === "") felder.notes = null;
		else if (typeof k.notiz === "string") felder.notes = k.notiz.trim();
		else return { fehler: "Notiz muss Text sein." };
	}

	return { felder };
}

function exemplarAntwort(z: PhysicalCopyZeile) {
	return {
		id: z.id,
		releaseId: z.release_id,
		ean: z.ean,
		zustand: z.condition,
		anleitung: z.has_manual === 1,
		kaufdatum: z.purchase_date,
		kaufpreisCents: z.purchase_price_cents,
		notiz: z.notes,
		angelegtAm: z.created_at,
	};
}

function idAus(roh: string): number | null {
	const id = Number(roh);
	return Number.isInteger(id) && id > 0 ? id : null;
}

export const physicalCopyRoutes = new Hono<AppEnv>()
	.get("/", async (c) => {
		const limit = Math.min(500, Math.max(1, Number(c.req.query("limit")) || 100));
		const offset = Math.max(0, Number(c.req.query("offset")) || 0);
		const { zeilen, gesamt, huellen } = await c.var.repos.ownership.listPhysicalCopies(limit, offset);
		return c.json({
			gesamt,
			/** Discs als Huellen gezaehlt (Nachtrag f1h): gleicher Code ist eine Huelle. */
			huellen,
			limit,
			offset,
			exemplare: zeilen.map((z) => ({ ...exemplarAntwort(z), titel: z.title, plattform: z.platform })),
		});
	})

	.post("/", async (c) => {
		const k = await liesJson(c);
		if (!k) return c.json({ fehler: "Ungültiges JSON." }, 400);

		const releaseId = Number(k.releaseId);
		if (!Number.isInteger(releaseId) || releaseId <= 0) {
			return c.json({ fehler: "Feld 'releaseId' fehlt oder ist ungültig." }, 400);
		}
		const geprueft = pruefeExemplar(k);
		if ("fehler" in geprueft) return c.json({ fehler: geprueft.fehler }, 400);

		if (!(await c.var.repos.ownership.releaseExistiert(releaseId))) {
			return c.json({ fehler: "Release nicht gefunden." }, 404);
		}
		// Je Release genau eine Disc (Entscheidung des Nutzers vom 27.09.2026).
		if (await c.var.repos.ownership.hatExemplar(releaseId)) {
			return c.json({ fehler: "Für dieses Release steht schon eine Disc im Regal." }, 409);
		}

		const ergebnis = await c.var.repos.ownership.addPhysicalCopy(releaseId, geprueft.felder);
		const absichten = await absichtenErledigen(c.var.repos, releaseId, "disc");
		return c.json({ id: ergebnis.id, releaseId, physischStatusGesetzt: ergebnis.physischStatusGesetzt, ...absichten }, 201);
	})

	.patch("/:id", async (c) => {
		const id = idAus(c.req.param("id"));
		if (id === null) return c.json({ fehler: "Ungültige Id." }, 400);

		const k = await liesJson(c);
		if (!k) return c.json({ fehler: "Ungültiges JSON." }, 400);
		const geprueft = pruefeExemplar(k);
		if ("fehler" in geprueft) return c.json({ fehler: geprueft.fehler }, 400);

		if (!(await c.var.repos.ownership.updatePhysicalCopy(id, geprueft.felder))) {
			return c.json({ fehler: "Exemplar nicht gefunden." }, 404);
		}
		return c.json({ id, geaendert: true });
	})

	.delete("/:id", async (c) => {
		const id = idAus(c.req.param("id"));
		if (id === null) return c.json({ fehler: "Ungültige Id." }, 400);
		if (!(await c.var.repos.ownership.deletePhysicalCopy(id))) {
			return c.json({ fehler: "Exemplar nicht gefunden." }, 404);
		}
		return c.json({ id, geloescht: true });
	});

export const digitalEntitlementRoutes = new Hono<AppEnv>()
	.post("/", async (c) => {
		const k = await liesJson(c);
		if (!k) return c.json({ fehler: "Ungültiges JSON." }, 400);

		const releaseId = Number(k.releaseId);
		if (!Number.isInteger(releaseId) || releaseId <= 0) {
			return c.json({ fehler: "Feld 'releaseId' fehlt oder ist ungültig." }, 400);
		}
		if (typeof k.quelle !== "string" || !(DIGITALE_QUELLEN as readonly string[]).includes(k.quelle)) {
			return c.json({ fehler: `Quelle muss eine von ${DIGITALE_QUELLEN.join(", ")} sein.` }, 400);
		}
		let erworbenAm: string | null = null;
		if (k.erworbenAm !== undefined && k.erworbenAm !== null && k.erworbenAm !== "") {
			if (typeof k.erworbenAm !== "string" || !ISO_DATUM.test(k.erworbenAm)) {
				return c.json({ fehler: "Feld 'erworbenAm' muss die Form JJJJ-MM-TT haben." }, 400);
			}
			erworbenAm = k.erworbenAm;
		}

		if (!(await c.var.repos.ownership.releaseExistiert(releaseId))) {
			return c.json({ fehler: "Release nicht gefunden." }, 404);
		}

		const ergebnis = await c.var.repos.ownership.addDigitalEntitlement(
			releaseId,
			k.quelle as DigitaleQuelle,
			erworbenAm,
		);
		if (!ergebnis) {
			return c.json({ fehler: "Diese Quelle ist an dem Release bereits eingetragen." }, 409);
		}
		const absichten = await absichtenErledigen(c.var.repos, releaseId, "digital");
		return c.json({ id: ergebnis.id, releaseId, quelle: k.quelle, erworbenAm, ...absichten }, 201);
	})

	.delete("/:id", async (c) => {
		const id = idAus(c.req.param("id"));
		if (id === null) return c.json({ fehler: "Ungültige Id." }, 400);
		if (!(await c.var.repos.ownership.deleteDigitalEntitlement(id))) {
			// Auch der Fall "von PSN erkannt" landet hier: Solche Zeilen sind
			// nicht von Hand loeschbar (7.7).
			return c.json({ fehler: "Berechtigung nicht gefunden oder von PSN erkannt." }, 404);
		}
		return c.json({ id, geloescht: true });
	})
	/**
	 * Cross-Gen-Vermerk eines Kaufs von Hand (Nachtrag f1o, 7.7): "gilt
	 * nicht fuer X" schickt `{ auchPlattform: null, auchPlattformNein: "X" }`,
	 * das Rueckgaengig den Stand aus `vorher`. Beide Schluessel sind Pflicht -
	 * ein fehlender ist nicht "keine" (CLAUDE.md, `undefined` gegen `null`).
	 * Auch an einer von PSN erkannten Zeile: Der Vermerk ist eine Angabe neben
	 * ihr, und die Ablehnung haelt der Lauf (`auch_plattform_nein`).
	 */
	.put("/:id/auch-plattform", async (c) => {
		const id = idAus(c.req.param("id"));
		if (id === null) return c.json({ fehler: "Ungültige Id." }, 400);
		const k = await liesJson(c);
		if (!k) return c.json({ fehler: "Ungültiges JSON." }, 400);
		const neu: { auchPlattform: string | null; auchPlattformNein: string | null } = { auchPlattform: null, auchPlattformNein: null };
		for (const feld of ["auchPlattform", "auchPlattformNein"] as const) {
			if (!(feld in k)) return c.json({ fehler: `Feld '${feld}' fehlt (null für keine).` }, 400);
			const wert = k[feld];
			if (wert !== null && !(typeof wert === "string" && VIER_PLATTFORMEN.has(wert))) {
				return c.json({ fehler: `Feld '${feld}' muss PS3, PS4, PS5, PSVITA oder null sein.` }, 400);
			}
			neu[feld] = wert as string | null;
		}
		if (neu.auchPlattform !== null && neu.auchPlattform === neu.auchPlattformNein) {
			return c.json({ fehler: "Eine Plattform kann nicht zugleich gelten und abgelehnt sein." }, 400);
		}
		const ergebnis = await c.var.repos.besitz.auchPlattformSetzen(id, neu);
		if (!ergebnis) return c.json({ fehler: "Kauf nicht gefunden." }, 404);
		return c.json({ id, ...neu, vorher: ergebnis.vorher });
	});

/** Die vier Plattformen, die ein Cross-Gen-Vermerk nennen darf (Migration 0049). */
const VIER_PLATTFORMEN = new Set(["PS3", "PS4", "PS5", "PSVITA"]);

export { exemplarAntwort };
