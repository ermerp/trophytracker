import { describe, expect, it } from "vitest";
import { zugangHaeltWeiter, type ZugangStand } from "../frontend/src/zugangsatz";

/** Wann der stille Satz zu Sonys NPSSO-Datum dasteht (Nachtrag 18m-c) - erfundene Werte. */

const JETZT = new Date("2026-12-04T10:00:00Z");
const LAEUFT: ZugangStand = {
	eingerichtet: true,
	status: "ok",
	npssoLaeuftAbUm: "2026-11-28T17:58:58.225Z",
	refreshLaeuftAbUm: "2026-12-14 03:00:12",
};

describe("zugangHaeltWeiter (18m-c)", () => {
	it("steht da, wenn Sonys Datum vorbei ist und der Zugang laeuft", () => {
		expect(zugangHaeltWeiter(LAEUFT, JETZT)).toEqual({
			sonyAm: "2026-11-28T17:58:58.225Z",
			refreshAm: "2026-12-14 03:00:12",
		});
	});

	it("schweigt, solange Sonys Datum nicht vorbei ist", () => {
		expect(zugangHaeltWeiter(LAEUFT, new Date("2026-11-28T17:58:58.000Z"))).toBeNull();
		expect(zugangHaeltWeiter(LAEUFT, new Date("2026-11-28T17:58:58.225Z"))).toBeNull();
		expect(zugangHaeltWeiter(LAEUFT, new Date("2026-11-28T17:58:58.226Z"))).not.toBeNull();
	});

	it("schweigt ohne Frist des Refresh-Tokens - keine erfundene Angabe", () => {
		expect(zugangHaeltWeiter({ ...LAEUFT, refreshLaeuftAbUm: null }, JETZT)).toBeNull();
	});

	it("schweigt ohne Sonys Datum", () => {
		expect(zugangHaeltWeiter({ ...LAEUFT, npssoLaeuftAbUm: null }, JETZT)).toBeNull();
	});

	it("schweigt bei abgelaufenem oder nicht eingerichtetem Zugang", () => {
		expect(zugangHaeltWeiter({ ...LAEUFT, status: "abgelaufen" }, JETZT)).toBeNull();
		expect(zugangHaeltWeiter({ ...LAEUFT, eingerichtet: false }, JETZT)).toBeNull();
	});

	it("liest D1-Zeiten ohne Zone als UTC", () => {
		expect(zugangHaeltWeiter({ ...LAEUFT, npssoLaeuftAbUm: "2026-12-04 09:59:59" }, JETZT)).not.toBeNull();
		expect(zugangHaeltWeiter({ ...LAEUFT, npssoLaeuftAbUm: "2026-12-04 10:00:01" }, JETZT)).toBeNull();
	});
});
