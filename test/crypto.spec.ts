import { env } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { CryptoError, SchluesselError, entschluesseln, verschluesseln } from "../src/domain/crypto";
import { Geheimnis } from "../src/domain/secret";

const KEY = env.NPSSO_KEY;
const ANDERER_KEY = "YW5kZXJlci1zY2hsdWVzc2VsLTMyLWJ5dGVzLWxhbmc=";

describe("Verschluesselung", () => {
	it("verschluesselt und entschluesselt verlustfrei", async () => {
		const daten = await verschluesseln(new Geheimnis("npsso-abc"), KEY);
		expect((await entschluesseln(daten, KEY)).offenlegen()).toBe("npsso-abc");
	});

	it("gibt den Klartext nicht im Chiffretext preis", async () => {
		const daten = await verschluesseln(new Geheimnis("npsso-abc"), KEY);
		expect(daten.chiffre).not.toContain("npsso-abc");
	});

	it("nutzt je Vorgang ein neues IV", async () => {
		const a = await verschluesseln(new Geheimnis("gleich"), KEY);
		const b = await verschluesseln(new Geheimnis("gleich"), KEY);

		expect(a.iv).not.toBe(b.iv);
		expect(a.chiffre).not.toBe(b.chiffre);
	});

	it("scheitert mit falschem Schluessel", async () => {
		const daten = await verschluesseln(new Geheimnis("npsso-abc"), KEY);
		await expect(entschluesseln(daten, ANDERER_KEY)).rejects.toThrow(CryptoError);
	});

	it("scheitert bei manipuliertem Chiffretext", async () => {
		const daten = await verschluesseln(new Geheimnis("npsso-abc"), KEY);
		// Erstes Zeichen garantiert veraendern: Ein festes "A" waere in einem
		// von 64 Laeufen schon das vorhandene Zeichen gewesen - der Test haette
		// dann unveraenderte Daten geprueft und zufaellig rot gemeldet.
		const erstes = daten.chiffre[0] === "A" ? "B" : "A";
		const kaputt = { ...daten, chiffre: `${erstes}${daten.chiffre.slice(1)}` };

		await expect(entschluesseln(kaputt, KEY)).rejects.toThrow(CryptoError);
	});

	it.each([
		["fehlt", undefined],
		["leer", ""],
		["falsche Laenge", btoa("zu kurz")],
		["kein Base64", "%%%"],
	])("weist einen unbrauchbaren Schluessel zurueck, ohne etwas ueber ihn zu sagen: %s", async (_, key) => {
		const fehler = await verschluesseln(new Geheimnis("x"), key).catch((f: unknown) => f);
		expect(fehler).toBeInstanceOf(SchluesselError);
		expect((fehler as Error).message).toBe(
			"Am Worker fehlt das Secret NPSSO_KEY oder es ist ungültig – ohne gültigen Schlüssel ist kein PSN-Abruf möglich.",
		);
	});

	it("verraet in der Fehlermeldung nicht, was schiefging", async () => {
		const daten = await verschluesseln(new Geheimnis("npsso-abc"), KEY);
		await expect(entschluesseln(daten, ANDERER_KEY)).rejects.toThrow(
			/^Der gespeicherte PSN-Zugang lässt sich nicht entschlüsseln – bitte das NPSSO neu eintragen\.$/,
		);
	});
});
