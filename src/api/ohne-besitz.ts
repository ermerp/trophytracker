import { Hono } from "hono";
import type { OhneBesitzZeile } from "../db/ohne-besitz";
import { vermerktAmAus, zuletztGespielt } from "../domain/ohne-besitz";
import type { AppEnv } from "../types";

/**
 * Gespielt ohne Besitz (Nachtrag f1u, Abschnitt 3 und 13.1): die Ansicht in
 * den Werkzeugen, ihre Zahl und der Vermerk am Release.
 *
 * Der Vermerk ist eine Aussage ueber den Besitz, getrennt von den Absichten
 * (Entscheidung des Nutzers vom 10.12.2026): Wunsch, Kauf, Luecken und
 * Backlog bleiben unberuehrt. "Auf die Wunschliste" aus der Ansicht laeuft
 * ueber den bestehenden Weg `POST /api/plans`.
 */

function eintragAntwort(z: OhneBesitzZeile) {
	return {
		releaseId: z.release_id,
		spielId: z.game_id,
		titel: z.title,
		bild: z.bild,
		plattform: z.platform,
		discFassung: z.physical_release_status,
		/** null: keine Trophaeenliste - nur Spielzeit. */
		prozent: z.progress_pct,
		status: z.play_status,
		/** null: unbekannt (nie 0). Spielzeit gibt es nur fuer PS4/PS5 - beide stehen hier. */
		spielzeitSekunden: z.spielzeit_s,
		/** Der spaetere aus Trophaeenliste und Spielzeit; null: unbekannt. */
		zuletzt: zuletztGespielt(z.liste_zuletzt, z.spielzeit_zuletzt),
		/** Offene Listeneintraege am Release (wunsch, kauf, todo, backlog). */
		listen: z.listen === null ? [] : z.listen.split(","),
		vermerktAm: z.vermerkt_am,
	};
}

export type OhneBesitzEintrag = ReturnType<typeof eintragAntwort>;

const releaseIdAus = (wert: string): number | null => {
	const id = Number(wert);
	return Number.isInteger(id) && id > 0 ? id : null;
};

export const ohneBesitzRoutes = new Hono<AppEnv>()
	/** Beide Reiter in einem Aufruf; `vermerktAm` trennt sie. Ein D1-Aufruf. */
	.get("/", async (c) => {
		const zeilen = await c.var.repos.ohneBesitz.liste();
		return c.json({ eintraege: zeilen.map(eintragAntwort) });
	})

	/** Die Marke der Werkzeugliste: was im Reiter "Offen" zu entscheiden ist. Ein D1-Aufruf. */
	.get("/anzahl", async (c) => c.json({ anzahl: await c.var.repos.ohneBesitz.zaehler() }));

export const releaseOhneBesitzRoutes = new Hono<AppEnv>()
	/**
	 * Vermerken. Koerper optional: `{ vermerktAm }` nur beim Rueckgaengig des
	 * Entfernens (der Wert, den `DELETE` zurueckgab); fehlt er, gilt jetzt,
	 * `null` ist ein Fehler. 404 ohne Release, 409 bei Besitz - dort gibt es
	 * nichts zu vermerken.
	 */
	.post("/:id{[0-9]+}/ohne-besitz", async (c) => {
		const id = releaseIdAus(c.req.param("id"));
		if (id === null) return c.json({ fehler: "Ungültige Id." }, 400);
		const text = await c.req.text();
		let koerper: Record<string, unknown> = {};
		if (text.trim() !== "") {
			try {
				const k = JSON.parse(text) as unknown;
				if (k === null || typeof k !== "object" || Array.isArray(k)) return c.json({ fehler: "Ungültiges JSON." }, 400);
				koerper = k as Record<string, unknown>;
			} catch {
				return c.json({ fehler: "Ungültiges JSON." }, 400);
			}
		}
		const am = vermerktAmAus(koerper);
		if ("fehler" in am) return c.json({ fehler: am.fehler }, 400);
		const a = await c.var.repos.ohneBesitz.vermerken(id, am.wert);
		if (a.art === "unbekannt") return c.json({ fehler: "Release nicht gefunden." }, 404);
		if (a.art === "besitz") return c.json({ fehler: "Für dieses Release ist Besitz erfasst – es gibt nichts zu vermerken." }, 409);
		return c.json({ vermerktAm: a.vermerktAm, geaendert: a.geaendert }, a.geaendert ? 201 : 200);
	})

	/** Entfernen; antwortet mit dem Zeitpunkt von vorher (null: war nicht vermerkt) - fuer "Rueckgaengig". */
	.delete("/:id{[0-9]+}/ohne-besitz", async (c) => {
		const id = releaseIdAus(c.req.param("id"));
		if (id === null) return c.json({ fehler: "Ungültige Id." }, 400);
		const a = await c.var.repos.ohneBesitz.entfernen(id);
		if (a.art === "unbekannt") return c.json({ fehler: "Release nicht gefunden." }, 404);
		return c.json({ vermerktAm: a.vermerktAm, geaendert: a.geaendert });
	});
