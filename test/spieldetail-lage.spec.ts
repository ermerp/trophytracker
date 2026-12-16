import { describe, expect, it } from "vitest";
import { releaseLage, releasesNachLage } from "../frontend/src/spieldetail/lage";

type R = Parameters<typeof releaseLage>[0];
type P = Parameters<typeof releaseLage>[1][number];

const leer: R = { id: 1, trophaeen: null, spielzeit: null, bewertung: null, ohneBesitzAm: null, exemplare: [], digital: [] };
const r = (teil: Record<string, unknown> = {}): R => ({ ...leer, ...teil }) as R;
const liste = { fortschritt: 0 };
const disc = [{ id: 1 }];
const plan = (art: P["art"], releaseId: number | null = 1): P => ({ art, releaseId });

describe("releaseLage (f2l)", () => {
	it("gespielt: Preise zu, Status da", () => {
		expect(releaseLage(r({ trophaeen: liste, exemplare: disc }), [])).toMatchObject({ gespielt: true, preise: "zu", status: true });
	});

	it("nur gewollt: Preise zuoberst, ohne Status - Wunsch wie Kauf", () => {
		for (const art of ["wunsch", "kauf"] as const) {
			expect(releaseLage(r(), [plan(art)])).toMatchObject({ gespielt: false, gewollt: true, preise: "oben", status: false });
		}
	});

	it("gespielt und gewollt: Preise offen, aber nicht zuoberst", () => {
		expect(releaseLage(r({ trophaeen: liste }), [plan("wunsch")])).toMatchObject({ preise: "offen", status: true });
	});

	it("im Besitz und nie gestartet: Status, Preise zu", () => {
		expect(releaseLage(r({ exemplare: disc }), [])).toMatchObject({ gespielt: false, besitz: true, preise: "zu", status: true });
		expect(releaseLage(r({ digital: [{ id: 1 }] }), [])).toMatchObject({ besitz: true });
	});

	it("im Besitz und gewollt: der Preis steht offen unter dem Status", () => {
		expect(releaseLage(r({ exemplare: disc }), [plan("kauf")])).toMatchObject({ preise: "offen", status: true });
	});

	it("ein Wunsch an einem anderen Release zaehlt hier nicht", () => {
		expect(releaseLage(r(), [plan("wunsch", 2), plan("wunsch", null)])).toMatchObject({ gewollt: false, preise: "zu" });
	});

	it("To-Do und Backlog sind kein Wunsch", () => {
		for (const art of ["todo", "backlog"] as const) {
			expect(releaseLage(r(), [plan(art)])).toMatchObject({ gewollt: false, gelistet: true, preise: "zu", status: true });
		}
	});

	it("Wunsch und Backlog, nie gestartet: Preis zuoberst, der Status bleibt sichtbar", () => {
		expect(releaseLage(r(), [plan("wunsch"), plan("backlog")])).toMatchObject({ preise: "oben", status: true });
	});

	it("gespielt ist auch, was nur der Nutzer sagt", () => {
		expect(releaseLage(r({ bewertung: { status: "durchgespielt" } }), [plan("wunsch")])).toMatchObject({ gespielt: true, preise: "offen" });
		expect(releaseLage(r({ ohneBesitzAm: "2026-12-01 10:00:00" }), []).gespielt).toBe(true);
	});

	it("Spielzeit belegt das Spielen, null Sekunden nicht", () => {
		expect(releaseLage(r({ spielzeit: { sekunden: 60 } }), []).gespielt).toBe(true);
		expect(releaseLage(r({ spielzeit: { sekunden: 0 } }), []).gespielt).toBe(false);
		expect(releaseLage(r({ spielzeit: { sekunden: null } }), []).gespielt).toBe(false);
	});

	it("unentschieden heisst nicht gespielt, wird beim Wunsch aber nicht verschwiegen", () => {
		expect(releaseLage(r({ bewertung: { status: "unentschieden" } }), [plan("wunsch")])).toMatchObject({
			gespielt: false,
			preise: "oben",
			status: true,
		});
		expect(releaseLage(r({ bewertung: { status: "nicht_gespielt" } }), [plan("wunsch")]).status).toBe(false);
	});

	it("ein alter Cache-Stand ohne den Vermerk gilt nicht als gespielt", () => {
		expect(releaseLage(r({ ohneBesitzAm: undefined }), []).gespielt).toBe(false);
	});
});

describe("releasesNachLage (f2l)", () => {
	const kurz = (releases: R[], plaene: P[] = []) => releasesNachLage(releases, plaene).map((x) => [x.release.id, x.zeile]);

	it("Gespieltes zuerst, das ungespielte und ungewollte daneben als Zeile - auch im Besitz", () => {
		expect(kurz([r({ id: 1 }), r({ id: 2, trophaeen: liste }), r({ id: 3, exemplare: disc })])).toEqual([
			[2, false],
			[3, true],
			[1, true],
		]);
	});

	it("ein gewolltes oder gelistetes Release wird nie zur Zeile", () => {
		expect(kurz([r({ id: 1 }), r({ id: 2 }), r({ id: 3, trophaeen: liste })], [plan("backlog", 1), plan("kauf", 2)])).toEqual([
			[3, false],
			[2, false],
			[1, false],
		]);
	});

	it("ein einzelnes Release steht immer offen", () => {
		expect(kurz([r()])).toEqual([[1, false]]);
	});

	it("stehen nur unwichtige da, bleibt das gewichtigste offen", () => {
		expect(kurz([r({ id: 1 }), r({ id: 2, exemplare: disc })])).toEqual([
			[2, false],
			[1, true],
		]);
		expect(kurz([r({ id: 1 }), r({ id: 2 })])).toEqual([
			[1, false],
			[2, false],
		]);
	});

	it("ohne Release ist die Liste leer", () => {
		expect(kurz([])).toEqual([]);
	});
});
