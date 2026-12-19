/**
 * Demo-Bestand fuer die Bildschirmfotos der GitHub-Startseite (Stufe f5b).
 *
 * ECHT sind nur oeffentliche Angaben zu den Spielen: Titel, Erscheinungsdatum,
 * IGDB-Id und -Slug, Cover- und Hintergrundbild (IGDB-Bildnummern) sowie
 * Kritiker- und Spielerwertung mit ihrer Anzahl. Sie stehen fest in SPIELE,
 * abgefragt bei IGDB am 19.12.2026, damit das Skript ohne Zugangsdaten laeuft.
 * Dazu von PSN die Trophaeenliste des Vorzeigespiels ohne Spielstand
 * (VORZEIGE) und Name und Symbol eines Platins (PLATIN_CLAIR).
 *
 * ERFUNDEN ist alles uebrige: Besitz, was wann erspielt wurde, alle anderen
 * Trophaeenlisten (Anzahl, Namen, Seltenheit), Spielzeit, eigene Bewertung,
 * Listen, Preise, Codes, Verlauf.
 * Nichts davon ist aus einer echten Sammlung abgeleitet - dieses Repository
 * ist oeffentlich (CLAUDE.md, "Keine echten PSN-Daten als Testdaten").
 *
 * Die Cover sind einzeln angesehen: keines zeigt ein Logo oder einen
 * Schriftzug von PlayStation (Abschnitt 13). Wer ein Spiel ergaenzt, sieht
 * sein Cover vorher an.
 *
 * Alle Zeitpunkte sind Abstaende zu heute, damit die Bilder nicht veralten;
 * der Zufall hat einen festen Startwert. Was in sich nicht stimmt (Trophaee
 * vor Erscheinen, Zustand gegen Fortschritt, unbekannte Ereignisart), bricht
 * das Skript ab, statt still ein falsches Bild zu ergeben.
 *
 * Aufruf (sonst macht das `scripts/demobilder.mjs`):
 *
 *   node scripts/demodaten.mjs > /tmp/demodaten.sql
 *   npx wrangler d1 execute trophytracker --local --persist-to .wrangler/demo --file=/tmp/demodaten.sql
 *
 * Immer mit `--persist-to`, nie mit `--remote`: Das Skript beginnt mit DELETE
 * ueber alle Fachtabellen.
 */
import { EREIGNIS_ARTEN } from "../src/domain/ereignis.ts";
import { pruefzifferStimmt } from "../src/domain/ean.ts";
import { PLATTFORM_START, titelSchluessel } from "../src/domain/titel.ts";

/** [igdb_id, slug, Titel, Erscheinen, Cover, Hintergrund, Kritik, Anzahl, Spieler, Anzahl] */
const SPIELE = [
	[185246, "alan-wake-ii", "Alan Wake II", "2023-10-27", "co6jar", "ar3nug", 93, 5, 87, 349],
	[191435, "animal-well", "Animal Well", "2024-05-09", "co4hdh", "ar6hqf", 89, 4, 82, 126],
	[228542, "armored-core-vi-fires-of-rubicon", "Armored Core VI: Fires of Rubicon", "2023-08-24", "coc408", "ar4ek8", 87, 7, 80, 111],
	[251833, "balatro", "Balatro", "2024-02-20", "co9f4g", "ar4m0f", 91, 5, 86, 425],
	[501, "batman-arkham-city", "Batman: Arkham City", "2011-10-18", "co1voh", "ar5jv9", 91, 10, 88, 2742],
	[20, "bioshock", "BioShock", "2007-08-21", "co2mli", "ar4wvc", 93, 8, 87, 3264],
	[538, "bioshock-infinite", "BioShock Infinite", "2013-03-25", "co2n12", "ar4koi", 93, 14, 86, 2715],
	[136879, "black-myth-wukong", "Black Myth: Wukong", "2024-08-20", "co8h3y", "ar4owl", 88, 4, 89, 260],
	[7334, "bloodborne", "Bloodborne", "2015-03-24", "cob99l", "ar3mkv", 91, 18, 91, 1907],
	[26226, "celeste", "Celeste", "2018-01-25", "cob9dh", "ar6ga3", 91, 10, 87, 1495],
	[305152, "clair-obscur-expedition-33", "Clair Obscur: Expedition 33", "2025-04-24", "co9gam", "ar3nmf", 87, 5, 92, 1025],
	[204627, "cocoon", "Cocoon", "2023-09-29", "co4v2z", "ar1pb3", 89, 5, 83, 158],
	[103329, "control", "Control", "2019-08-27", "co2evj", "ar5bz", 83, 15, 83, 983],
	[9061, "cuphead", "Cuphead", "2017-09-29", "co62ao", "ar60f7", 87, 17, 85, 941],
	[1877, "cyberpunk-2077", "Cyberpunk 2077", "2020-12-10", "coaih8", "ig0frvvkkz4jx7cyqt3f", 75, 21, 84, 1693],
	[7842, "danganronpa-trigger-happy-havoc", "Danganronpa: Trigger Happy Havoc", "2010-11-25", "co1n1w", "ar5prl", 82, 9, 82, 369],
	[2155, "dark-souls", "Dark Souls", "2011-09-22", "co1x78", "gdplcyvz8fvgxvgu2phn", 91, 8, 87, 1757],
	[11133, "dark-souls-iii", "Dark Souls III", "2016-03-24", "cob9ed", "ar77ip", 86, 26, 87, 2013],
	[203722, "dave-the-diver", "Dave the Diver", "2023-06-28", "cocdlv", "ar459s", 93, 8, 81, 194],
	[19561, "days-gone", "Days Gone", "2019-04-26", "co94bn", "arjdx", 75, 16, 79, 623],
	[159119, "dead-space--1", "Dead Space", "2023-01-27", "cobkv5", "arxuo", 91, 7, 84, 244],
	[38, "dead-space-2", "Dead Space 2", "2011-01-25", "co20xq", "ar7x0", 90, 8, 86, 1103],
	[19564, "death-stranding", "Death Stranding", "2019-11-08", "cocsvh", "ar3ptf", 84, 17, 86, 919],
	[134606, "demons-souls", "Demon's Souls", "2020-11-12", "co2kj9", "ar3sel", 92, 9, 86, 217],
	[141540, "disco-elysium-the-final-cut", "Disco Elysium: The Final Cut", "2021-03-30", "co2ve1", "ar3m2p", 91, 6, 94, 232],
	[533, "dishonored", "Dishonored", "2012-10-09", "coabgu", "ar3qnc", 85, 15, 85, 1933],
	[103298, "doom-eternal", "Doom Eternal", "2020-03-19", "co3p5n", "ar79y0", 86, 14, 85, 778],
	[11667, "dragon-quest-xi-echoes-of-an-elusive-age", "Dragon Quest XI: Echoes of an Elusive Age", "2017-07-29", "co1x9d", "wv1w4at3skbjqy0mwl1g", 84, 11, 85, 135],
	[119133, "elden-ring", "Elden Ring", "2022-02-25", "co4jni", "ar76sb", 97, 10, 93, 2382],
	[133236, "final-fantasy-vii-rebirth", "Final Fantasy VII Rebirth", "2024-02-29", "cob9k6", "ar6by1", 89, 12, 90, 159],
	[31551, "final-fantasy-xvi", "Final Fantasy XVI", "2023-06-22", "cobd9i", "ar21tj", 92, 9, 83, 223],
	[9730, "firewatch", "Firewatch", "2016-02-09", "cob1ts", "ar3nto", 79, 18, 79, 1210],
	[75235, "ghost-of-tsushima", "Ghost of Tsushima", "2020-07-17", "co2crj", "ar4u70", 92, 12, 88, 1190],
	[317627, "ghost-of-yotei", "Ghost of Yotei", "2025-10-02", "co9coo", "ar4u71", 90, 3, 90, 113],
	[19560, "god-of-war--1", "God of War", "2018-04-20", "cobkt6", "ar4u6x", 96, 26, 92, 3686],
	[112875, "god-of-war-ragnarok", "God of War Ragnarök", "2022-11-09", "coba3d", "ar3tqf", 95, 13, 91, 1226],
	[11701, "gravity-rush", "Gravity Rush", "2012-02-09", "co5tgy", "g4ixc7mrv0jadkbl76sc", 82, 7, 80, 107],
	[4838, "guacamelee", "Guacamelee!", "2013-04-09", "co2g6i", "oynzgyfasnssjdfnkuvy", 84, 11, 79, 190],
	[113112, "hades--1", "Hades", "2020-09-17", "cob9kr", "ar17ut", 94, 17, 89, 1808],
	[233585, "hi-fi-rush", "Hi-Fi Rush", "2023-01-25", "co6219", "ar6m7i", 86, 6, 85, 194],
	[136625, "hogwarts-legacy", "Hogwarts Legacy", "2023-02-10", "coaav6", "ar79n", 85, 9, 79, 717],
	[14593, "hollow-knight", "Hollow Knight", "2017-02-24", "cobfzp", "ar6bjh", 91, 8, 92, 2302],
	[115289, "hollow-knight-silksong", "Hollow Knight: Silksong", "2025-09-04", "cobebu", "ar4prh", 90, 4, 92, 539],
	[11156, "horizon-zero-dawn", "Horizon Zero Dawn", "2017-02-28", "co2una", "ar4rzq", 89, 26, 87, 2502],
	[7342, "inside", "Inside", "2016-06-29", "co2fca", "ard8r", 92, 39, 86, 1658],
	[135243, "it-takes-two", "It Takes Two", "2021-03-25", "cob22v", "ar4mbg", 90, 15, 88, 1203],
	[1352, "journey", "Journey", "2012-03-13", "cob9lk", "ar4jg", 94, 14, 85, 1193],
	[298526, "kingdom-come-deliverance-ii", "Kingdom Come: Deliverance II", "2025-02-04", "co8qmv", "ar3s9l", 93, 4, 93, 295],
	[148241, "lies-of-p", "Lies of P", "2023-09-18", "co6lxr", "ar5iqy", 85, 11, 84, 352],
	[127044, "marvels-spider-man-2", "Marvel's Spider-Man 2", "2023-10-20", "cobg1k", "ar2d8r", 82, 12, 84, 400],
	[74, "mass-effect-2", "Mass Effect 2", "2010-01-26", "co20ac", "ar50s", 96, 9, 91, 2810],
	[380, "metal-gear-solid-4-guns-of-the-patriots", "Metal Gear Solid 4: Guns of the Patriots", "2008-06-12", "co5eju", "bl1z3pkvjzgirsqbohs3", 84, 9, 87, 758],
	[26602, "metaphor-refantazio", "Metaphor: ReFantazio", "2024-10-11", "co8d9t", "ar3moq", 92, 10, 86, 114],
	[1051, "mirror-s-edge", "Mirror's Edge", "2008-11-11", "co5gbw", "ar87y", 73, 6, 77, 979],
	[250621, "neva", "Neva", "2024-10-15", "co8x5c", "ar2c1l", 93, 2, 83, 69],
	[1864, "ni-no-kuni-wrath-of-the-white-witch", "Ni no Kuni: Wrath of the White Witch", "2011-11-17", "co1rbw", "ef055dl4e63u1sqk2c5n", 84, 10, 87, 208],
	[11208, "nier-automata", "NieR:Automata", "2017-02-23", "co5pcj", "ar5l1", 86, 24, 90, 1598],
	[11737, "outer-wilds", "Outer Wilds", "2019-05-28", "co65ac", "ar3nua", 85, 7, 89, 904],
	[2985, "persona-4-golden", "Persona 4 Golden", "2012-06-15", "co1n1x", "arm0o", 86, 11, 94, 548],
	[114283, "persona-5-royal", "Persona 5 Royal", "2019-10-31", "coclf1", "ar615", 94, 10, 95, 687],
	[72, "portal-2", "Portal 2", "2011-04-18", "co1rs4", "arsj0", 92, 9, 91, 4573],
	[252476, "prince-of-persia-the-lost-crown", "Prince of Persia: The Lost Crown", "2024-01-18", "co6lli", "ar3n4l", 87, 7, 84, 141],
	[134582, "ratchet-and-clank-rift-apart", "Ratchet & Clank: Rift Apart", "2021-06-11", "co2str", "sc8bit", 91, 15, 86, 322],
	[434, "red-dead-redemption", "Red Dead Redemption", "2010-05-18", "co2lcv", "ar3qmq", 92, 8, 89, 2609],
	[25076, "red-dead-redemption-2", "Red Dead Redemption 2", "2018-10-26", "co1q1f", "l0kjrldascktx2kzqhbi", 94, 17, 93, 3992],
	[132181, "resident-evil-4--1", "Resident Evil 4", "2023-03-24", "co6bo0", "ar1xhu", 95, 6, 90, 713],
	[9643, "return-of-the-obra-dinn", "Return of the Obra Dinn", "2018-10-18", "co27j9", "arbl3", 95, 7, 90, 514],
	[134584, "returnal", "Returnal", "2021-04-30", "co3wc1", "ar7fb", 90, 19, 83, 196],
	[131890, "sea-of-stars", "Sea of Stars", "2023-08-28", "co215b", "ar6px", 89, 8, 83, 137],
	[76882, "sekiro-shadows-die-twice", "Sekiro: Shadows Die Twice", "2019-03-22", "co2a23", "ar5kdl", 90, 11, 90, 1436],
	[6066, "severed", "Severed", "2016-04-26", "co2h32", "arb9l", 84, 15, 79, 26],
	[37094, "shadow-of-the-colossus--1", "Shadow of the Colossus", "2018-02-06", "cobmel", "sdcwdhf8i8irvpe8liyx", 93, 13, 84, 380],
	[222341, "silent-hill-2--1", "Silent Hill 2", "2024-10-08", "coavaf", "ar1ys1", 87, 5, 91, 303],
	[40477, "slay-the-spire", "Slay the Spire", "2019-01-23", "co1iyf", "ar4xd", 93, 6, 84, 553],
	[325594, "split-fiction", "Split Fiction", "2025-03-06", "co95gf", "ar3me6", 91, 7, 89, 251],
	[7194, "steins-gate", "Steins;Gate", "2009-10-15", "co5ff7", "arjsm", 80, 4, 91, 361],
	[110248, "stray", "Stray", "2022-07-19", "co4tt2", "ar1nzp", 85, 8, 81, 769],
	[6363, "tearaway", "Tearaway", "2013-11-20", "co2h0d", "ar4s3", 91, 10, 83, 52],
	[1009, "the-last-of-us", "The Last of Us", "2013-06-14", "co1r7f", "ar3m4f", 92, 13, 93, 3671],
	[26192, "the-last-of-us-part-ii", "The Last of Us Part II", "2020-06-19", "co5ziw", "ar3m5u", 95, 11, 90, 1860],
	[1942, "the-witcher-3-wild-hunt", "The Witcher 3: Wild Hunt", "2015-05-19", "coaarl", "ar3lzn", 92, 26, 94, 5582],
	[5601, "the-witness", "The Witness", "2016-01-26", "co3hih", "ar1cm0", 88, 12, 82, 529],
	[1164, "tomb-raider--2", "Tomb Raider", "2013-03-05", "co1rbu", "ar5jg6", 85, 14, 82, 2414],
	[23733, "tunic", "Tunic", "2022-03-16", "td1t8kb33gyo8mvhl2pc", "ar5qqu", 89, 5, 85, 259],
	[565, "uncharted-2-among-thieves", "Uncharted 2: Among Thieves", "2009-10-13", "co1tnb", "vle5aurbgpszueahjpng", 95, 8, 89, 2252],
	[7331, "uncharted-4-a-thief-s-end", "Uncharted 4: A Thief's End", "2016-05-10", "co1r7h", "ar4v4", 93, 25, 90, 2704],
	[998, "uncharted-golden-abyss", "Uncharted: Golden Abyss", "2011-12-17", "co1un0", "zy1a9ojrkkkimgmlxio6", 81, 5, 72, 125],
	[11233, "what-remains-of-edith-finch", "What Remains of Edith Finch", "2017-04-24", "co1rbj", "ar8jz", 87, 21, 84, 1005],
	[11397, "yakuza-0", "Yakuza 0", "2015-03-12", "co252x", "ar8k7", 86, 20, 86, 518],
	[6614, "zero-escape-virtue-s-last-reward", "Zero Escape: Virtue's Last Reward", "2012-02-16", "co260l", "ar5wn", 86, 6, 88, 152],
];

/** Das letzte Platin steht mit Namen auf dem Dashboard: Name und Symbol sind die echten (PSN), ebenso die `anzahl` je Stufe unten. */
const PLATIN_CLAIR = {
	name: "The Greatest Expedition in History",
	symbol: "https://psnobj.prod.dl.playstation.net/psnobj/NPWR39144_00/f54a8fe3-94e5-49de-85fa-12a9a3edd4f0.png",
};

/**
 * Der erfundene Bestand: Slug -> Releases. `vor` ist der Tag der letzten
 * Trophaee (Tage vor heute), `dauer` die Spanne davor, `ab` das Erscheinen
 * auf dieser Plattform, wo es spaeter lag als das des Spiels. `gebraucht` ist
 * [Haendlerpreis, Marktpreis] in Cent, `store` [Preis, Grundpreis].
 * `disc: "ja"` heisst "es gibt eine Disc-Fassung", `besitz` was davon da ist.
 */
const BESTAND = {
	// --- gerade dabei ---
	"the-witcher-3-wild-hunt": [{ p: "PS4", s: "am_spielen", vor: 1, dauer: 64, h: 87, besitz: "disc kauf", note: 10, liste: "vorzeige", ean: "3391891979030", store: [2999, 2999] }],
	"yakuza-0": [{ p: "PS4", s: "am_spielen", pct: 27, vor: 2, dauer: 24, h: 31, besitz: "disc", ab: "2017-01-24" }],
	"black-myth-wukong": [{ p: "PS5", s: "am_spielen", pct: 41, vor: 3, dauer: 19, h: 29, besitz: "disc" }],
	balatro: [{ p: "PS5", s: "am_spielen", pct: 63, vor: 5, dauer: 290, h: 96, besitz: "kauf", note: 9, disc: "ja", gebraucht: [2299, 1990], store: [1499, 1499] }],
	// --- PS5 ---
	"alan-wake-ii": [{ p: "PS5", s: "komplettiert", vor: 520, dauer: 70, h: 52, besitz: "kauf", note: 9, disc: "ja", gebraucht: [3799, 3450] }],
	neva: [{ p: "PS5", s: "komplettiert", vor: 23, dauer: 6, h: 6, besitz: "kauf", note: 9 }],
	"cyberpunk-2077": [{ p: "PS5", s: "durchgespielt", pct: 66, vor: 800, dauer: 88, h: 71, besitz: "disc", note: 9, ab: "2022-02-15" }],
	"animal-well": [{ p: "PS5", s: "durchgespielt", pct: 58, vor: 205, dauer: 25, h: 21, besitz: "plus", note: 9, disc: "ja", gebraucht: [null, 2890] }],
	"hollow-knight-silksong": [{ p: "PS5", s: "durchgespielt", pct: 54, vor: 262, dauer: 70, h: 49, besitz: "kauf", note: 9 }],
	"ghost-of-yotei": [{ p: "PS5", s: "komplettiert", vor: 345, dauer: 70, h: 62, besitz: "disc", note: 9 }],
	"kingdom-come-deliverance-ii": [{ p: "PS5", s: "durchgespielt", pct: 61, vor: 455, dauer: 90, h: 88, besitz: "disc", note: 9 }],
	"clair-obscur-expedition-33": [{ p: "PS5", s: "komplettiert", vor: 9, dauer: 46, h: 74, besitz: "disc", note: 10, platin: PLATIN_CLAIR, anzahl: { gold: 2, silber: 5, bronze: 48 } }],
	"split-fiction": [{ p: "PS5", s: "durchgespielt", pct: 72, vor: 610, dauer: 14, h: 15, besitz: "disc", note: 9 }],
	"final-fantasy-vii-rebirth": [{ p: "PS5", s: "pausiert", pct: 46, vor: 840, dauer: 90, h: 63, besitz: "disc" }],
	cocoon: [{ p: "PS5", s: "komplettiert", vor: 1000, dauer: 10, h: 6, besitz: "kauf", note: 8 }],
	"marvels-spider-man-2": [{ p: "PS5", s: "komplettiert", vor: 1118, dauer: 28, h: 31, besitz: "disc", note: 9 }],
	"final-fantasy-xvi": [{ p: "PS5", s: "durchgespielt", pct: 58, vor: 1220, dauer: 40, h: 56, besitz: "disc", note: 7 }],
	"resident-evil-4--1": [{ p: "PS5", s: "komplettiert", vor: 1270, dauer: 70, h: 58, besitz: "disc", note: 9 }],
	"dead-space--1": [{ p: "PS5", s: "durchgespielt", pct: 71, vor: 1330, dauer: 25, h: 19, besitz: "disc", note: 8 }],
	"hogwarts-legacy": [{ p: "PS5", s: "abgebrochen", pct: 34, vor: 1375, dauer: 22, h: 18, besitz: "plus", note: 5 }],
	"god-of-war-ragnarok": [{ p: "PS5", s: "durchgespielt", pct: 74, vor: 1440, dauer: 50, h: 47, besitz: "disc", note: 9 }],
	stray: [{ p: "PS5", s: "komplettiert", vor: 1590, dauer: 12, h: 11, besitz: "plus", note: 8, disc: "ja", gebraucht: [1899, 1650] }],
	"elden-ring": [{ p: "PS5", s: "komplettiert", vor: 1640, dauer: 95, h: 128, besitz: "disc", note: 10 }],
	"hades--1": [{ p: "PS5", s: "komplettiert", vor: 1750, dauer: 140, h: 103, besitz: "kauf", note: 10, ab: "2021-08-13", disc: "ja", gebraucht: [1999, 1795] }],
	"disco-elysium-the-final-cut": [{ p: "PS5", s: "durchgespielt", pct: 51, vor: 1900, dauer: 40, h: 36, besitz: "kauf", note: 10, disc: "ja", gebraucht: [2499, 2280] }],
	"ratchet-and-clank-rift-apart": [{ p: "PS5", s: "komplettiert", vor: 1975, dauer: 25, h: 22, besitz: "disc", note: 8 }],
	returnal: [{ p: "PS5", s: "pausiert", pct: 41, vor: 1990, dauer: 60, h: 24, besitz: "disc" }],
	"demons-souls": [{ p: "PS5", s: "komplettiert", vor: 2130, dauer: 70, h: 52, besitz: "disc", note: 9 }],
	"hi-fi-rush": [{ p: "PS5", besitz: "plus" }],
	"armored-core-vi-fires-of-rubicon": [{ p: "PS5", besitz: "disc" }],
	// --- PS4 ---
	"dragon-quest-xi-echoes-of-an-elusive-age": [{ p: "PS4", besitz: "disc", liste: "backlog", ab: "2018-09-04" }],
	"it-takes-two": [{ p: "PS4", s: "durchgespielt", pct: 48, vor: 2020, dauer: 40, h: 14, besitz: "kauf", note: 9, disc: "ja", gebraucht: [1599, 1390] }],
	"persona-5-royal": [{ p: "PS4", s: "durchgespielt", pct: 77, vor: 2210, dauer: 130, h: 124, besitz: "disc", note: 10, ab: "2020-03-31" }],
	"ghost-of-tsushima": [{ p: "PS4", s: "komplettiert", vor: 2260, dauer: 70, h: 61, besitz: "disc", note: 9 }],
	"the-last-of-us-part-ii": [{ p: "PS4", s: "komplettiert", vor: 2320, dauer: 48, h: 54, besitz: "disc", note: 9 }],
	control: [{ p: "PS4", s: "durchgespielt", pct: 57, vor: 2400, dauer: 30, h: 21, besitz: "plus", note: 8, disc: "ja", gebraucht: [1199, 980] }],
	"doom-eternal": [{ p: "PS4", s: "abgebrochen", pct: 28, vor: 2440, dauer: 15, h: 11, besitz: "disc" }],
	"death-stranding": [{ p: "PS4", s: "pausiert", pct: 37, vor: 2500, dauer: 60, h: 38, besitz: "disc" }],
	"outer-wilds": [{ p: "PS4", s: "komplettiert", vor: 2540, dauer: 60, h: 28, besitz: "kauf", note: 10, ab: "2019-10-15", disc: "ja", gebraucht: [null, 3190] }],
	"return-of-the-obra-dinn": [{ p: "PS4", s: "komplettiert", vor: 2590, dauer: 9, h: 12, besitz: "kauf", note: 10, ab: "2019-10-18", disc: "ja", gebraucht: [null, 2650] }],
	"sekiro-shadows-die-twice": [{ p: "PS4", s: "durchgespielt", pct: 59, vor: 2690, dauer: 90, h: 46, besitz: "disc", note: 9 }],
	"days-gone": [{ p: "PS4", s: "unentschieden", pct: 36, vor: 2740, dauer: 40, h: 26, besitz: "disc" }],
	celeste: [{ p: "PS4", s: "durchgespielt", pct: 47, vor: 2830, dauer: 45, h: 17, besitz: "kauf", note: 9, disc: "ja", gebraucht: [null, 3890] }],
	"red-dead-redemption-2": [{ p: "PS4", s: "durchgespielt", pct: 44, vor: 2850, dauer: 110, h: 92, besitz: "disc", note: 10 }],
	"hollow-knight": [{ p: "PS4", s: "durchgespielt", pct: 63, vor: 2900, dauer: 85, h: 43, besitz: "kauf", note: 9, ab: "2018-09-25", disc: "ja", gebraucht: [2799, 2490] }],
	"god-of-war--1": [{ p: "PS4", s: "komplettiert", vor: 3110, dauer: 48, h: 49, besitz: "disc", note: 10 }],
	"shadow-of-the-colossus--1": [{ p: "PS4", s: "komplettiert", vor: 3180, dauer: 45, h: 29, besitz: "disc", note: 9 }],
	"what-remains-of-edith-finch": [{ p: "PS4", s: "durchgespielt", pct: 52, vor: 3290, dauer: 2, h: 3, besitz: "plus", note: 9, disc: "ja", gebraucht: [null, 2240] }],
	"nier-automata": [{ p: "PS4", s: "komplettiert", vor: 3390, dauer: 60, h: 57, besitz: "disc", note: 9, ab: "2017-03-10" }],
	"horizon-zero-dawn": [{ p: "PS4", s: "komplettiert", vor: 3470, dauer: 70, h: 68, besitz: "disc", note: 9 }],
	inside: [{ p: "PS4", s: "komplettiert", vor: 3640, dauer: 4, h: 5, besitz: "kauf", note: 9, ab: "2016-08-23" }],
	"dark-souls-iii": [{ p: "PS4", s: "komplettiert", vor: 3720, dauer: 110, h: 97, besitz: "disc", note: 9 }],
	"uncharted-4-a-thief-s-end": [{ p: "PS4", s: "durchgespielt", pct: 52, vor: 3845, dauer: 22, h: 18, besitz: "disc", note: 8 }],
	firewatch: [{ p: "PS4", s: "durchgespielt", pct: 60, vor: 3930, dauer: 3, h: 5, besitz: "kauf", note: 7 }],
	bloodborne: [{ p: "PS4", s: "komplettiert", vor: 4150, dauer: 110, h: 84, besitz: "disc", note: 10 }],
	journey: [
		{ p: "PS4", s: "komplettiert", vor: 4130, dauer: 5, h: 6, besitz: "plus", note: 10, ab: "2015-07-21", disc: "ja", gebraucht: [null, 1890] },
		{ p: "PS3", s: "durchgespielt", pct: 69, vor: 5320, dauer: 20, besitz: "kauf", note: 10 },
	],
	// --- PS3 ---
	"the-last-of-us": [{ p: "PS3", s: "komplettiert", vor: 4850, dauer: 70, besitz: "disc", note: 10 }],
	"ni-no-kuni-wrath-of-the-white-witch": [{ p: "PS3", s: "pausiert", pct: 52, vor: 4910, dauer: 60, besitz: "disc", ab: "2013-02-01" }],
	"bioshock-infinite": [{ p: "PS3", s: "durchgespielt", pct: 57, vor: 4980, dauer: 15, besitz: "disc", note: 8 }],
	"tomb-raider--2": [{ p: "PS3", s: "durchgespielt", pct: 64, vor: 5005, dauer: 16, besitz: "disc", note: 8 }],
	dishonored: [{ p: "PS3", s: "komplettiert", vor: 5110, dauer: 45, besitz: "disc", note: 9 }],
	"metal-gear-solid-4-guns-of-the-patriots": [{ p: "PS3", s: "durchgespielt", pct: 47, vor: 5190, dauer: 25, besitz: "disc", note: 9 }],
	"dark-souls": [{ p: "PS3", s: "komplettiert", vor: 5380, dauer: 150, besitz: "disc", note: 10 }],
	"batman-arkham-city": [{ p: "PS3", s: "durchgespielt", pct: 49, vor: 5460, dauer: 50, besitz: "disc", note: 8 }],
	"mass-effect-2": [{ p: "PS3", s: "komplettiert", vor: 5580, dauer: 70, besitz: "disc", note: 10, ab: "2011-01-18" }],
	"portal-2": [{ p: "PS3", s: "komplettiert", vor: 5660, dauer: 45, besitz: "disc", note: 10 }],
	"dead-space-2": [{ p: "PS3", s: "komplettiert", vor: 5750, dauer: 35, besitz: "disc", note: 8 }],
	"red-dead-redemption": [{ p: "PS3", s: "durchgespielt", pct: 61, vor: 5960, dauer: 75, besitz: "disc", note: 9 }],
	"uncharted-2-among-thieves": [{ p: "PS3", s: "komplettiert", vor: 6210, dauer: 40, besitz: "disc", note: 9 }],
	bioshock: [{ p: "PS3", s: "durchgespielt", pct: 68, vor: 6370, dauer: 30, besitz: "disc", note: 9, ab: "2008-10-17" }],
	"mirror-s-edge": [{ p: "PS3", s: "durchgespielt", pct: 43, vor: 6440, dauer: 16, besitz: "disc", note: 7 }],
	// --- PS Vita ---
	severed: [{ p: "PSVITA", s: "durchgespielt", pct: 70, vor: 3790, dauer: 12, besitz: "kauf", note: 8, disc: "ja", gebraucht: [null, 4450] }],
	"danganronpa-trigger-happy-havoc": [{ p: "PSVITA", s: "komplettiert", vor: 4560, dauer: 30, besitz: "disc", note: 9, ab: "2014-02-14" }],
	"persona-4-golden": [{ p: "PSVITA", s: "komplettiert", vor: 4620, dauer: 130, besitz: "disc", note: 10, ab: "2013-02-22" }],
	tearaway: [{ p: "PSVITA", s: "komplettiert", vor: 4740, dauer: 18, besitz: "disc", note: 8 }],
	"zero-escape-virtue-s-last-reward": [{ p: "PSVITA", s: "durchgespielt", pct: 55, vor: 4790, dauer: 30, besitz: "kauf", note: 9, ab: "2012-11-23", disc: "ja", gebraucht: [null, 3390] }],
	guacamelee: [{ p: "PSVITA", s: "komplettiert", vor: 4955, dauer: 14, besitz: "plus", note: 8 }],
	"gravity-rush": [{ p: "PSVITA", s: "komplettiert", vor: 5230, dauer: 35, besitz: "disc", note: 8 }],
	"uncharted-golden-abyss": [{ p: "PSVITA", s: "durchgespielt", pct: 58, vor: 5290, dauer: 18, besitz: "disc", note: 7 }],
	"steins-gate": [{ p: "PSVITA", besitz: "disc", liste: "backlog" }],
	// --- Wunschliste (gehoert nicht zur Sammlung) ---
	"metaphor-refantazio": [{ p: "PS5", wunsch: "favorit", disc: "ja", preise: "vorzeige" }],
	"silent-hill-2--1": [{ p: "PS5", wunsch: "favorit", disc: "ja", gebraucht: [null, 2750], store: [3499, 6999], kauf: "wunsch" }],
	"sea-of-stars": [{ p: "PS5", wunsch: "favorit", disc: "ja", gebraucht: [2499, 2190], store: [2099, 3499] }],
	"lies-of-p": [{ p: "PS5", wunsch: "ja", disc: "ja", gebraucht: [2699, 2490], store: [2999, 5999] }],
	"dave-the-diver": [{ p: "PS5", wunsch: "ja", disc: "ja", gebraucht: [2399, 2150], store: [1999, 1999] }],
	"prince-of-persia-the-lost-crown": [{ p: "PS5", wunsch: "ja", disc: "ja", gebraucht: [1499, 1290], store: [1599, 3999] }],
	tunic: [{ p: "PS5", wunsch: "ja", disc: "ja", gebraucht: [2199, 1980], store: [1399, 2799] }],
	cuphead: [{ p: "PS4", wunsch: "ja", disc: "ja", gebraucht: [2899, 2640], store: [1999, 1999], ab: "2020-07-28" }],
	"slay-the-spire": [{ p: "PS4", wunsch: "ja", disc: "ja", gebraucht: [null, 2890], store: [839, 2099] }],
	"the-witness": [{ p: "PS4", wunsch: "ja", disc: "nein", store: [874, 3499] }],
};

/** Offene Kaeufe aus einer Luecke (Abschnitt 5). */
const KAUF_AUS_LUECKE = ["hollow-knight"];

const JETZT = new Date();
const TAG = 86_400_000;

/** Ein fester Generator - derselbe Aufruf gibt denselben Bestand. */
let saat = 2026;
const zufall = () => {
	saat = (saat * 1103515245 + 12345) % 2147483648;
	return saat / 2147483648;
};
const zwischen = (von, bis) => von + Math.floor(zufall() * (bis - von + 1));

/** Tag vor heute mit fester Uhrzeit (UTC). */
const am = (tage, uhr = "19:30:00") => new Date(Date.parse(`${new Date(JETZT - tage * TAG).toISOString().slice(0, 10)}T${uhr}Z`));
const vorStunden = (h) => new Date(JETZT - h * 3_600_000);
/** Sony schreibt ISO mit T und Z, D1 `YYYY-MM-DD HH:MM:SS` - beides UTC. */
const iso = (d) => `${d.toISOString().slice(0, 19)}Z`;
const d1 = (d) => d.toISOString().slice(0, 19).replace("T", " ");

const fehler = (text) => {
	throw new Error(`demodaten: ${text}`);
};
const pruefe = (bedingung, text) => {
	if (!bedingung) fehler(text);
};

const zeilen = [];
const s = (text) => zeilen.push(text);
const w = (v) => (v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
/** Eine Zeile als Objekt: Die Spaltennamen stehen neben ihren Werten. */
const rein = (tabelle, zeile) => s(`INSERT INTO ${tabelle} (${Object.keys(zeile).join(", ")}) VALUES (${Object.values(zeile).map(w).join(", ")});`);

const bild = (nummer) => `https://images.igdb.com/igdb/image/upload/t_cover_big/${nummer}.jpg`;

// --- Trophaeen ---------------------------------------------------------------

const PUNKTE = { platin: 300, gold: 90, silber: 30, bronze: 15 };
const FELD = { platin: "platinum", gold: "gold", silber: "silver", bronze: "bronze" };

/** Erfundene Namen fuer alle Listen ausser dem Vorzeigespiel - keiner davon steht auf einem Bild. */
const NAMEN = {
	bronze: [
		"Erste Schritte", "Aller Anfang", "Frühaufsteher", "Nachtschicht", "Auf eigene Faust", "Umweg lohnt sich",
		"Gut gerüstet", "Kleiner Finderlohn", "Offene Türen", "Kein Blick zurück", "Alte Bekannte", "Ruhige Hand",
		"Mit Anlauf", "Ortskundig", "Leichtes Gepäck", "Volle Taschen", "Zweiter Versuch", "Guter Rat",
		"Knapp daneben", "Auf leisen Sohlen", "Feierabend", "Schnell gelernt", "Handwerkszeug", "Neugierig",
		"Höhenluft", "Tiefgang", "Letztes Licht", "Rückenwind", "Gegenwind", "Wegzehrung", "Spurensuche", "Abkürzung",
		"Kalte Füße", "Standfest", "Das war knapp", "Gast im Haus", "Wortlos", "Morgengrauen", "Zu zweit", "Heimweg",
	],
	silber: [
		"Meister seines Fachs", "Nichts übersehen", "Durchgebissen", "Unter Druck", "Die halbe Miete", "Lückenlos",
		"Ohne Kratzer", "Langer Atem", "Alles auf eine Karte", "Wendepunkt", "Doppelt hält besser", "Schwindelfrei",
	],
	gold: ["Bis zum Schluss", "Schwerer Weg", "Vollständig erkundet", "Was bleibt", "Ohne Netz"],
	platin: ["Alles erreicht", "Nichts mehr offen", "Das ganze Bild", "Kein Stein auf dem anderen", "Restlos"],
};

/**
 * Die oeffentliche Trophaeenliste des Vorzeigespiels (PS4) von PSN: Stufe,
 * Gruppe, Name, Text, Symbol, Seltenheit und "versteckt" sind ECHT, der Platz
 * in der Liste ist Sonys Trophaeen-Id. ERFUNDEN ist nur die letzte Spalte -
 * der Tag (vor heute), an dem die Trophaee erspielt wurde, oder null.
 */
const VORZEIGE_NP = "NPWR07895_00";
const VORZEIGE_SYMBOLE = "https://image.api.playstation.com/trophy/np/NPWR07895_00_00F3835DB9D03005B3AFA34E5DCFB01A7DF3BC14A8/";
const VORZEIGE = [
	["platin", "default", "The Limits of the Possible", "Collect all trophies.", "A425712E14F96C7B714EC0DC7B2327093C31BF40", 1.1, 0, null],
	["bronze", "default", "Lilac and Gooseberries", "Find Yennefer of Vengerberg.", "FA47907674274558B0AC1EE956728E900BF93219", 70.8, 1, 64],
	["bronze", "default", "A Friend in Need", "Find and free Dandelion.", "2A1E196DE1A1D67C50E5A5F65CFC667AE1E9F370", 38, 1, 33],
	["bronze", "default", "Necromancer", "Help Yennefer extract information from Skjall's body.", "37FAC15180113771BDA5ABE747F8A49E005F1123", 36.4, 1, null],
	["bronze", "default", "Family Counselor", "Find the baron's wife and daughter.", "99508851DC47641BF6D321F7714407A28282D933", 45.2, 1, 55],
	["bronze", "default", "Something More", "Find Ciri.", "3A0D0DBA2CAAF029C545560D9CFF31F51AEF70D7", 31.2, 1, null],
	["bronze", "default", "Xenonaut", "Visit Tir ná Lia and convince Ge'els to betray Eredin.", "52CFEAC3D4FD1EAFF7E52AFE98779B77B17FF955", 29.5, 1, null],
	["silber", "default", "The King is Dead", "Defeat Eredin.", "DAE424839F6EB9C04AC3519CBC4B7C532C3FB3F5", 27.3, 1, null],
	["bronze", "default", "Passed the Trial", "Finish the game on any difficulty.", "98948B67037603C47C68AD4A9033204A39F233E8", 27.2, 0, null],
	["silber", "default", "Ran the Gauntlet", "Finish the game on the \"Blood and Broken Bones!\" or \"Death March!\" difficulty levels.", "580F66897056CBF7B7E262C381A7D23EEE3E05BA", 5.1, 0, null],
	["gold", "default", "Walked the Path", "Finish the game on the \"Death March!\" difficulty level.", "4EA2D9EAADF06E7F0723D0A14BEF4DE3BC575B94", 2.4, 0, null],
	["bronze", "default", "Geralt: The Professional", "Complete all witcher contracts.", "71862F744D70A848973C2F89171350762230ED8C", 12, 1, null],
	["bronze", "default", "Kingmaker", "Complete the subplot about choosing Skellige's ruler.", "4C9AA35CFD6863BFD95482A7F6ACBE33D67D2E49", 30.8, 1, null],
	["bronze", "default", "Assassin of Kings", "Take part in the assassination of King Radovid.", "87C9E6BBDA532049D19A120505B4EDFBC5997F21", 17.2, 1, null],
	["bronze", "default", "Friends With Benefits", "Complete the subplot involving Keira Metz.", "582F0105C65F1DEE5FE308CBCDC3BF3ED2EDED93", 40.9, 1, 52],
	["bronze", "default", "Full Crew", "Bring all possible allies to Kaer Morhen for the battle against the Hunt.", "03EB00E16C83F032E7627CDE2319FC883CC6CD69", 20.9, 1, null],
	["bronze", "default", "Dendrologist", "Acquire all the Abilities in one tree.", "DE8028E3087AE790AD14E82FF7B4873291A03173", 5, 0, 1],
	["bronze", "default", "The Enemy of My Enemy", "Use the Axii Sign to force one opponent to kill another. Do this 20 times.", "25CC832C618F349EC9D97CCB8E491E8B10498359", 4, 0, null],
	["bronze", "default", "Humpty Dumpty", "Kill 10 opponents by knocking them off somewhere high with the Aard Sign.", "47590F73CC0CD63E277B72BF094916929281F3D1", 1.7, 0, null],
	["bronze", "default", "Environmentally Unfriendly", "Kill 50 opponents using the environment (e.g. swamp gas, insects or objects).", "1E0E0E2215B5D925AF64F94FEE62C78E0E1DDE58", 34.9, 0, 50],
	["bronze", "default", "Kaer Morhen Trained", "Perform 10 effective counterattacks in a row without getting hit or parrying.", "DC34997CA843D120181EC4D23FF8F7C5ADF51E66", 3.9, 0, null],
	["bronze", "default", "Can't Touch This!", "Kill 5 foes in a fight without taking damage (except for Toxicity) and without using the Quen Sign.", "91F8610C0757134E41C3DE234D33C422A6EDB4A5", 48.6, 0, 58],
	["bronze", "default", "That Is the Evilest Thing…", "Ignite the gas produced by a Dragon's Dream bomb using a burning opponent. Do this 10 times.", "AA26A510CAC787984E73180A0385CB3B3447BDA6", 3, 0, null],
	["bronze", "default", "Mutant", "Fill all mutagen slots.", "498B253CEF3BA2BECA17FE865C845FF6028D3335", 28.1, 0, 18],
	["silber", "default", "Butcher of Blaviken", "Kill at least 5 opponents in under 10 seconds.", "F7F9B27F14338B741279EB0E5183E50C5E26C806", 57.7, 0, 57],
	["bronze", "default", "Triple Threat", "Kill 3 opponents in one fight using 3 different methods (swords, bombs, crossbow, Signs, etc.).", "127ADC8CB5DA42A73D6FCA62C43B3635323986B5", 37.4, 1, 36],
	["silber", "default", "Brawler", "Defeat Olaf, the Skellige champion of unarmed combat.", "066ABC62754E9806C62499B461D776D35D6B24F1", 19.3, 0, 8],
	["silber", "default", "Overkill", "Make an opponent suffer from bleeding, poisoning and burning simultaneously. Do this 10 times.", "939D136915544EDD3819ED8F0028184DAFC689DE", 2.2, 0, null],
	["bronze", "default", "Master Marksman", "Kill 50 human and nonhuman opponents by striking them in the head with a crossbow bolt.", "499042AAEB584596DA5446EB640CA34BDDA0367B", 1.3, 0, null],
	["bronze", "default", "What Was That?", "Attack, counter, cast a Sign and throw a bomb (in any order) in under 4 seconds.", "F557F64ADD6B2AF7BE7D48495BB189D4C3D93006", 3.4, 1, null],
	["silber", "default", "Even Odds", "Kill 2 monsters you have a contract on without using Signs, potions, mutagens, oils or bombs.", "E1C6CC9E7A21FC48D875C1D9DC9820DC1FF02AF4", 11.9, 0, 4],
	["bronze", "default", "Globetrotter", "Discover 100 fast travel points.", "9260A4BCA607F759ADC2146A3CB045FFE1568B48", 28.3, 0, 15],
	["silber", "default", "Pest Control", "Destroy all monster nests in the Velen / Novigrad region, or in Skellige.", "8CC3DBDA2A2B8D9D3023FD95549F04F7CCA71A3F", 11.7, 0, null],
	["bronze", "default", "Card Collector", "Acquire all gwent cards available in the base version of the game.", "C65D89832DBAE3717108836902143EBC774A3E52", 2.9, 0, null],
	["bronze", "default", "Gwent Master", "Defeat Tybalt and win the gwent tournament held at the Passiflora.", "D5BFF2C7282668B81F560B5E9B6125C126033366", 9.9, 0, 12],
	["bronze", "default", "Let's Cook!", "Learn 12 potion formulae.", "F6A6D12DC20D4CB2E813DDFBB1DDBE578BE9FB83", 50.1, 0, 62],
	["bronze", "default", "Bombardier", "Collect the formulae for 6 different bomb types.", "2E9E684B60FAF62DF7D1380E6CB7F3D68932EF30", 37, 0, 47],
	["bronze", "default", "Bookworm", "Read 30 books, journals or other documents.", "4B3FCE997B1EA44C8E48B68BB37F05D7D1B55BB4", 44.7, 0, 44],
	["silber", "default", "Armed and Dangerous", "Find and equip all the elements of one set of witcher gear.", "DA475EB740464C0A0B15F7FC1951A7589F38E5E2", 16.1, 0, 1],
	["bronze", "default", "Power Overwhelming", "Have all possible Place of Power bonuses active at the same time.", "A55C89678836864048E9A1F099F9A8AEFEDA19E5", 5.1, 0, null],
	["bronze", "default", "Brawl Master", "Complete all fistfighting quests in Velen, Skellige and Novigrad.", "7342FB2B2DFDE291C3A7667104E0596ACE3C2378", 16.6, 0, 6],
	["bronze", "default", "Fast and Furious", "Win all the horse races in the game.", "FE9E230C2E4CB765F4909D314009AAEE1F771312", 9.2, 0, 10],
	["gold", "default", "Munchkin", "Reach character development level 35.", "194302F8410363C293EAEFDA5195D7D510D09247", 22.6, 0, null],
	["bronze", "default", "Fire in the Hole", "Destroy 10 monster nests using bombs.", "AE6E64EB40A169EF4262DF77D09228A38358D146", 30.1, 0, 39],
	["bronze", "default", "Fist of the South Star", "Defeat an opponent in a fistfight without taking any damage.", "F28ECD11E91CF31EA2617BF54045AFAA9DF7C1D2", 47.6, 0, 60],
	["bronze", "default", "Geralt and Friends", "Win a round of gwent using only neutral cards.", "180D457F5FA091BB8D3749850D7821CABA50D186", 17.4, 0, 30],
	["bronze", "default", "All In", "Play three hero cards in one round of gwent and win the match.", "4662F2BFC573A704EEE2259EF7FC2B5A04A6CF0A", 16.5, 0, 30],
	["bronze", "default", "Shrieker", "Complete the contract on the shrieker.", "C7715D41046A05B0E9FE6BD07FFB45D04C96148C", 38, 1, 41],
	["bronze", "default", "Fearless Vampire Slayer", "Complete the contract on Sarasti.", "C1607290AE93042F6406E4DBDA949E2EC968076D", 26.6, 1, 20],
	["bronze", "default", "Woodland Spirit", "Complete the contract on the Woodland Spirit.", "EF2B298CBB484A5C0FA83327AA0E56475D96EC86", 14.4, 1, null],
	["bronze", "default", "Fiend or Foe?", "Complete the contract on Morvudd.", "3E8911A775B08FC1FE3C25B19D93E30BA34844D9", 22.5, 1, 12],
	["bronze", "default", "Ashes to Ashes", "Complete the contract on Therazane.", "E1940FB5C96EFA57076A53B7001DB497F535F047", 25.3, 1, 23],
	["bronze", "default", "The Doppler Effect", "Resolve the doppler problem in Novigrad.", "E2D3EFCDE5CD4C991C65F24BF1F196966E5A4A43", 31.3, 1, 26],
	["bronze", "001", "I'm Not Kissing That", "Kill the prince cursed into a toad.", "CAE08A70E5C592925F64F7E9EFD2B873AB358FE1", 12.6, 1, null],
	["bronze", "001", "Let the Good Times Roll!", "Participate in all the activities at the wedding.", "FEB7A846994A924B27D30DF1D9ECD0674E094C4E", 5.4, 1, null],
	["bronze", "001", "Shopaholic", "Buy all the items put on the block at the Borsodis' Auction House.", "DB71A91AB9A5C21042B7F628C5814DFC30593109", 5.6, 1, null],
	["bronze", "001", "Curator of Nightmares", "Recreate all of Iris' nightmares in the Painted World.", "CB24878AC7E0A3B9E244F33DB2F0D2DF873180EB", 7, 1, null],
	["bronze", "001", "Pacta Sunt Servanda", "Finish the \"Hearts of Stone\" expansion.", "9BA10F4DDF322073A44E64C4A51B417588ABF270", 11.1, 1, null],
	["bronze", "001", "When It's Many Against One…", "Provoke all Iris von Everec's Nightmares into fighting you at the same time and defeat them.", "8F06354C439D4FD60FEE9377BA0C8043A8C389EB", 1.1, 1, null],
	["bronze", "001", "Return to Sender", "Kill 3 opponents with their own arrows.", "5AFA8A8559BFDD7484CB64B00B8E65418F7E9ACF", 1.4, 0, null],
	["bronze", "001", "Can Quit Anytime I Want", "Be under the influence of seven potions or decoctions at the same time.", "464D0437F48737599B6596FA5A23C66FDD5C7871", 1.5, 0, null],
	["bronze", "001", "Wild Rose Dethorned", "Defeat all the fallen knights and loot their campsites.", "4DCB1383016849E97DD6E9F378824039E27B5083", 4.4, 0, null],
	["bronze", "001", "I Wore Ofieri Before It Was Cool", "Collect all available Ofieri armor and horse gear, and at least one Ofieri sword.", "A6E4EEDD4499C9B7CB36514431FF7C26B41A402E", 1, 0, null],
	["bronze", "001", "Moo-rderer", "Kill 20 cows.", "EBB6BA14D8E19E775E80A2E1FFAB35FE52292294", 1.2, 1, null],
	["bronze", "001", "Rad Steez, Bro!", "Slide downhill uninterrupted for at least 10 seconds.", "46483FEFD390B312F73FEFFC5347F7BC004FD836", 6.4, 1, null],
	["bronze", "001", "Killed It", "Win a round of gwent with a total strength of at least 187.", "8AB5A37338A2D229DE4673D3593FD63416F1476D", 3.8, 0, null],
	["bronze", "002", "The Witcher's Gone South", "Travel to the Duchy of Toussaint.", "4596C73C77E078418E18C00EFA49A1EB1D9E8D0C", 11.9, 0, null],
	["bronze", "002", "Last Action Hero", "Be decorated with the Order of Vitis Vinifera.", "A03C1169294BF8DF75C24A4DA67C8B94FD08FE2A", 8.1, 0, null],
	["bronze", "002", "Kling of the Clink", "Serve time in Toussaint.", "3D8692A289307B806BEF7F908DAABCE9816685E1", 1.3, 0, null],
	["bronze", "002", "A Knight to Remember", "Obtain a flawless victory in all the competitions during the knights' tourney.", "52E17D17EF91FE1DFF2E005104F52099AA128E8A", 6.5, 0, null],
	["bronze", "002", "Embodiment of the Five Virtues", "Be given Aerondight by the Lady of the Lake.", "9AFEA5442CD3B6E533E79CF16F46DEBCFD4A97E1", 7.8, 0, null],
	["bronze", "002", "Playing House", "Use all available options for developing Corvo Bianco.", "16BAEB235CBEF334E7E569EA716AB0B7199548DD", 8.2, 0, null],
	["bronze", "002", "Turned Every Stone", "Find all grandmaster diagrams for each witcher school.", "7430C0AA350081D8125F8536CF5AD56455387C99", 5, 0, null],
	["bronze", "002", "I Have a Gwent Problem", "Collect all the cards in the Skellige deck.", "C6F10DA859AF3F0D1F68CB3BF10E7CF73003E8E9", 4.3, 0, null],
	["bronze", "002", "The Grapes of Wrath Stomped", "Help unite the warring vineyards and have a wine named in your honor.", "8F49AB398035CD37DA36EF8A8F5F01AE40EE8C56", 6.4, 1, null],
	["bronze", "002", "Dressed to Kill", "Unlock the bonus for equipping all the witcher gear elements from one School.", "C2B2FDF973593FB2631F849D65000EA641A89678", 4.7, 0, null],
	["bronze", "002", "Weapon \"W\"", "Develop a mutation.", "79C655BBDDD491A50260EA2D810446FD9EDD15CC", 9.5, 0, null],
	["bronze", "002", "Hasta la Vista™", "Kill a frozen opponent with a crossbow bolt.", "1A30712D63DCBB6F2C897A0957EC9AC06364E352", 0.8, 1, null],
	["bronze", "002", "David and Golyat", "Kill Golyat with a crossbow bolt to his eye.", "96DCCCF30028AEF62DEA89F0F7FCB5F854728CCF", 1.2, 1, null],
];
const VORZEIGE_GRUPPEN = { default: "The Witcher 3: Wild Hunt", "001": "Hearts of Stone", "002": "Blood and Wine" };

const SELTENHEIT = { platin: [3, 14], gold: [6, 28], silber: [14, 48], bronze: [30, 90] };
const mische = (liste) => liste.map((x) => [zufall(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

/** Eine erfundene Liste: so lange erspielt, bis der gewuenschte Fortschritt erreicht ist. */
function listeErfinden(r) {
	const komplett = r.s === "komplettiert";
	const anzahl = r.anzahl ?? { bronze: zwischen(20, 34), silber: zwischen(5, 11), gold: zwischen(2, 4) };
	const liste = [{ stufe: "platin", ...(r.platin ?? { name: NAMEN.platin[zwischen(0, NAMEN.platin.length - 1)] }) }];
	for (const stufe of ["gold", "silber", "bronze"]) {
		const namen = mische(NAMEN[stufe]);
		// Eine echte Anzahl kann groesser sein als der Vorrat an Namen.
		for (let i = 0; i < anzahl[stufe]; i++) liste.push({ stufe, name: i < namen.length ? namen[i] : `${namen[i % namen.length]} II` });
	}
	const ganz = liste.reduce((n, t) => n + (t.stufe === "platin" ? 0 : PUNKTE[t.stufe]), 0);
	// Bronze faellt frueher als Gold - wie beim Spielen.
	const folge = liste
		.filter((t) => t.stufe !== "platin")
		.map((t) => [zufall() + { bronze: 0, silber: 0.35, gold: 0.7 }[t.stufe], t])
		.sort((a, b) => a[0] - b[0])
		.map(([, t]) => t);
	const erspielt = [];
	let punkte = 0;
	for (const t of folge) {
		if (!komplett && (100 * punkte) / ganz >= r.pct) break;
		erspielt.push(t);
		punkte += PUNKTE[t.stufe];
	}
	// Spielabende ueber die Spanne verteilt, der letzte ist `vor`.
	const abende = [...new Set(Array.from({ length: Math.max(2, Math.round(erspielt.length / 3)) }, () => zwischen(0, r.dauer)))].sort((a, b) => b - a);
	abende[abende.length - 1] = 0;
	erspielt.forEach((t, i) => {
		const tag = r.vor + abende[Math.min(abende.length - 1, Math.floor((i * abende.length) / erspielt.length))];
		t.am = new Date(am(tag, "18:10:00").getTime() + i * 290_000 + zwischen(0, 200) * 1000);
	});
	if (komplett) liste[0].am = new Date(erspielt.at(-1).am.getTime() + 2000);
	for (const t of liste) {
		const [von, bis] = SELTENHEIT[t.stufe];
		t.selten = Math.round((von + zufall() * (bis - von)) * 10) / 10;
		t.gruppe = "default";
	}
	return liste;
}

function vorzeigeListe() {
	return VORZEIGE.map(([stufe, gruppe, name, detail, bildname, selten, versteckt, tag], i) => ({
		stufe, gruppe, name, detail, selten, versteckt,
		symbol: `${VORZEIGE_SYMBOLE}${bildname}.PNG`,
		am: tag === null ? null : new Date(am(tag, "19:05:00").getTime() + i * 120_000),
	}));
}

// --- Preise ------------------------------------------------------------------

let kennungNr = 0;
/** Zwoelfstellig wie eine eBay-Kennung, erfunden. */
const kennung = () => `9990000${String(++kennungNr).padStart(5, "0")}`;

function preispunkte(releaseId, kanal, quelle, punkte, zustand, item) {
	for (const [tage, cents, sale = 0] of punkte) {
		const store = kanal === "store";
		rein("price_snapshot", {
			release_id: releaseId, channel: store ? "psn_store" : "gebraucht", source: quelle, condition: store ? null : zustand,
			price_cents: cents, is_sale: sale, currency: "EUR", captured_at: d1(am(tage, store ? "02:20:00" : "03:40:00")),
			kanal: store ? null : kanal, ebay_item_id: store ? null : item,
		});
	}
}

function angebot(releaseId, kanal, titel, plattform, punkte) {
	const anbieter = kanal === "markt" ? "eBay" : releaseId % 2 ? "rebuy" : "medimops";
	const zustand = kanal === "markt" ? "Gut" : "Sehr gut";
	const item = kennung();
	rein("market_offer", {
		source: "ebay", source_product_id: `${kanal}:${releaseId}`, anbieter, kanal, title_raw: titel, platform_raw: plattform, condition: zustand,
		price_cents: punkte.at(-1)[1], currency: "EUR", in_stock: 1, url: `https://example.invalid/${kanal}/${releaseId}`,
		imported_at: d1(vorStunden(5)), release_id: releaseId, ebay_item_id: item,
	});
	preispunkte(releaseId, kanal, kanal === "markt" ? "ebay" : anbieter, punkte, zustand, item);
	return item;
}

/**
 * Ein erfundener Verlauf, der beim heutigen Preis endet. Keiner unterbietet
 * sein bisheriges Tief um zehn Prozent: Das waere ein Preisalarm (16.2), und
 * der stuende dann nicht an der Glocke.
 */
function verlauf(cents, schwankung) {
	const tage = [71, 58, 46, 33, 21, 12, 4].map((t) => t - zwischen(0, 3));
	return tage.map((t, i) => {
		const anteil = i === tage.length - 1 ? 1 : 1 + schwankung * (0.25 + zufall()) * (1 - i / tage.length);
		return [t, i === tage.length - 1 ? cents : Math.round((cents * anteil) / 10) * 10 - (cents % 10 === 9 ? 1 : 0)];
		// Geschrieben wird nur ein geaenderter Preis (6): gleiche Nachbarn kaemen in der App nicht vor.
	}).filter(([, preis], i, alle) => i === 0 || preis !== alle[i - 1][1]);
}

function storePreis(releaseId, titel, [preis, grund], punkte) {
	const sale = preis < grund ? 1 : 0;
	s(
		`UPDATE release SET psn_product_id = 'EP0000-DEMO${String(releaseId).padStart(5, "0")}_00-DEMO000000000000', store_produkt_name = ${w(titel)}, ` +
			`store_price_cents = ${preis}, store_base_price_cents = ${grund}, store_is_sale = ${sale}, store_befund = 'preis', ` +
			`store_geprueft_am = '${d1(vorStunden(6))}' WHERE id = ${releaseId};`,
	);
	preispunkte(releaseId, "store", "psn", punkte ?? [[68, grund], [44, sale ? preis : Math.round(grund * 0.6), 1], [30, grund], ...(sale ? [[5, preis, 1]] : [])]);
}

function alarm(releaseId, kanal, art, reihe, preis, vorher, item, tage) {
	const zeit = d1(am(tage, "03:40:00"));
	rein("preis_alarm", { release_id: releaseId, kanal, art, reihe, preis_cents: preis, vorher_cents: vorher, ebay_item_id: item, erstellt_am: zeit, aktualisiert_am: zeit });
}

// --- Schreiben ---------------------------------------------------------------

s("-- Demo-Bestand, erzeugt von scripts/demodaten.mjs. Nur fuer --local mit --persist-to.");
s("PRAGMA foreign_keys = OFF;");
for (const tabelle of [
	"game_event", "ohne_besitz_vermerk", "disc_hinweis", "plan_entry", "play_status", "physical_copy", "digital_entitlement", "review_queue",
	"trophy", "trophy_group", "trophy_progress", "psn_played_title", "psn_purchase_open", "psn_purchase_hidden", "ean_mapping", "preis_alarm",
	"price_snapshot", "market_offer_verworfen", "market_offer", "igdb_candidate", "wishlist_import", "release", "game", "psn_raw_response",
	"psn_sync_run", "psn_credentials", "psn_zugang", "app_setting",
]) {
	s(`DELETE FROM ${tabelle};`);
}

const ereignisse = [];
/** Wie `EventRepository.statement`: Label ist der Titel, am Release mit Plattform. */
function ereignis(zeit, source, kind, ziel, rest = {}) {
	pruefe(EREIGNIS_ARTEN.includes(kind), `unbekannte Ereignisart ${kind}`);
	ereignisse.push({
		occurred_at: d1(zeit), source, game_id: ziel.spielId, release_id: rest.amSpiel ? null : ziel.id,
		label: rest.amSpiel ? ziel.titel : `${ziel.titel} (${ziel.p})`, kind,
		field: rest.field ?? null, old_value: rest.alt ?? null, new_value: rest.neu ?? null, detail: rest.detail ?? null,
	});
}

const releases = new Map();
const jahre = new Map();
let releaseId = 0;
let trophaeenPunkte = 0;
let todoPlatz = 0;
let listen = 0;

/** Erfundene Codes aus dem Bereich fuer hausinterne Nummern (Praefix 20-29): kein echter Artikel traegt sie. */
function ean(nr) {
	const rumpf = `20${String(7_100_000_000 + nr * 37)}`;
	const summe = [...rumpf].reduce((n, z, i) => n + Number(z) * (i % 2 ? 3 : 1), 0);
	const code = `${rumpf}${(10 - (summe % 10)) % 10}`;
	pruefe(code.length === 13 && pruefzifferStimmt(code), `EAN ${code}`);
	return code;
}

pruefe(new Set(SPIELE.map((x) => x[1])).size === SPIELE.length, "ein Slug steht doppelt");
for (const slug of Object.keys(BESTAND)) pruefe(SPIELE.some((x) => x[1] === slug), `${slug} fehlt in SPIELE`);

SPIELE.forEach(([igdbId, slug, titel, datum, cover, hintergrund, kritik, kritikAnzahl, spieler, spielerAnzahl], n) => {
	const spielId = n + 1;
	const eigene = BESTAND[slug] ?? fehler(`${slug} hat keinen Bestand`);
	const aufgefrischt = d1(am(1 + (n % 7), "03:20:00"));
	rein("game", {
		id: spielId, title: titel, sort_title: titelSchluessel(titel), cover_url: bild(cover), igdb_id: igdbId, igdb_slug: slug,
		release_date: datum, release_status: "erschienen", critic_score: kritik, critic_score_count: kritikAnzahl, critic_source: "igdb",
		critic_updated_at: aufgefrischt, user_score: spieler, user_score_count: spielerAnzahl, created_at: d1(am(120)),
		igdb_checked_at: aufgefrischt, igdb_matched_at: d1(am(120)), igdb_matched_source: "automatisch", igdb_synced_at: aufgefrischt,
		hintergrund_bild: hintergrund, hintergrund_gesucht_am: d1(am(60)),
	});

	for (const r of eigene) {
		const id = ++releaseId;
		const ziel = { ...r, id, spielId, titel };
		releases.set(slug, releases.get(slug) ?? ziel);
		const besitz = (r.besitz ?? "").split(" ").filter(Boolean);
		const hatDisc = besitz.includes("disc");
		const start = Date.parse([datum, r.ab ?? "", `${PLATTFORM_START[r.p]}-01`].sort().at(-1));
		const fassung = hatDisc ? "ja" : (r.disc ?? "unbekannt");
		rein("release", {
			id, game_id: spielId, platform: r.p, physical_release_status: fassung,
			physical_source: fassung === "unbekannt" ? null : fassung === "nein" ? "nutzer" : "igdb", physical_checked_at: d1(am(9, "03:30:00")),
		});

		// Besitz: je Release hoechstens eine Disc, Kauf oder PS Plus daneben.
		if (hatDisc) {
			const code = r.ean ?? ean(id);
			const gekauft = am(Math.max(1, (r.vor ?? 30) + (r.dauer ?? 0) + 2));
			rein("physical_copy", { release_id: id, ean: code, condition: ["sehr gut", "gut", "neu"][id % 3], has_manual: r.p === "PS3" ? 1 : 0, purchase_date: iso(gekauft).slice(0, 10), created_at: d1(am(100)) });
			rein("ean_mapping", { ean: code, release_id: id, source: "scan", created_at: d1(am(100)) });
		}
		for (const source of besitz.filter((b) => b !== "disc")) {
			rein("digital_entitlement", { release_id: id, source, acquired_at: source === "kauf" ? iso(am((r.vor ?? 30) + (r.dauer ?? 0) + 1)).slice(0, 10) : null, herkunft: "psn" });
		}

		if (r.s) {
			const liste = r.liste === "vorzeige" ? vorzeigeListe() : listeErfinden(r);
			const np = r.liste === "vorzeige" ? VORZEIGE_NP : `NPWR${String(90000 + id)}_00`;
			const zaehle = (stufe, nur) => liste.filter((t) => t.stufe === stufe && (!nur || t.am)).length;
			const summe = (nur) => liste.reduce((p, t) => p + (t.stufe !== "platin" && (!nur || t.am) ? PUNKTE[t.stufe] : 0), 0);
			const pct = Math.floor((100 * summe(true)) / summe(false));
			const erspielt = liste.filter((t) => t.am);
			const letzte = new Date(Math.max(...erspielt.map((t) => t.am)));

			pruefe((r.s === "komplettiert") === (pct === 100), `${slug}: ${r.s} bei ${pct} %`);
			const grund = liste.filter((t) => t.gruppe === "default" && t.stufe !== "platin");
			pruefe(Boolean(liste[0].am) === grund.every((t) => t.am), `${slug}: Platin passt nicht zur Liste`);
			pruefe(Math.min(...erspielt.map((t) => t.am)) >= start, `${slug} (${r.p}): Trophaee vor Erscheinen`);
			pruefe(letzte < JETZT, `${slug}: Trophaee in der Zukunft`);

			const def = {};
			const ver = {};
			for (const [stufe, feld] of Object.entries(FELD)) {
				def[feld] = zaehle(stufe, false);
				ver[feld] = zaehle(stufe, true);
				trophaeenPunkte += ver[feld] * PUNKTE[stufe];
			}
			listen++;
			const total = (o) => Object.values(o).reduce((a, b) => a + b, 0);
			rein("trophy_progress", {
				np_communication_id: np, np_service_name: r.p === "PS5" ? "trophy2" : "trophy", title_name: titel, platform: r.p,
				...Object.fromEntries(Object.entries(def).map(([k, v]) => [`defined_${k}`, v])),
				...Object.fromEntries(Object.entries(ver).map(([k, v]) => [`earned_${k}`, v])),
				progress_pct: pct, last_played_at: iso(letzte), synced_at: d1(vorStunden(6)), release_id: id,
				matched_at: d1(am(110)), matched_source: "automatisch",
				reviewed_earned_total: total(ver), reviewed_defined_total: total(def), reviewed_progress_pct: pct, reviewed_at: d1(am(1)),
				trophies_synced_at: d1(vorStunden(6)), trophies_synced_sum: total(def) + total(ver),
			});
			liste.forEach((t, i) => {
				if (t.am) jahre.set(t.am.getUTCFullYear(), (jahre.get(t.am.getUTCFullYear()) ?? 0) + 1);
				rein("trophy", {
					np_communication_id: np, trophy_id: i, grade: t.stufe, name: t.name, detail: t.detail ?? null, icon_url: t.symbol ?? null,
					hidden: t.versteckt ?? 0, group_id: t.gruppe, earned: t.am ? 1 : 0, earned_at: t.am ? iso(t.am) : null, earned_rate: t.selten,
					synced_at: d1(vorStunden(6)),
				});
			});
			if (r.liste === "vorzeige") {
				for (const [gruppe, name] of Object.entries(VORZEIGE_GRUPPEN)) {
					const drin = liste.filter((t) => t.gruppe === gruppe);
					rein("trophy_group", {
						np_communication_id: np, group_id: gruppe, name,
						...Object.fromEntries(Object.entries(FELD).map(([stufe, feld]) => [`defined_${feld}`, drin.filter((t) => t.stufe === stufe).length])),
					});
				}
			}
			const beendet = ["komplettiert", "durchgespielt"].includes(r.s);
			rein("play_status", {
				release_id: id, status: r.s, started_at: iso(am(r.vor + r.dauer)).slice(0, 10), finished_at: beendet ? iso(letzte).slice(0, 10) : null,
				rating: r.note ?? null, updated_at: d1(am(Math.min(r.vor, 90), "21:40:00")),
			});
			// Spielzeit meldet Sony nur fuer PS4 und PS5 (7.7).
			if (r.h) {
				pruefe(r.p === "PS4" || r.p === "PS5", `${slug}: Spielzeit auf ${r.p}`);
				rein("psn_played_title", {
					title_id: `${r.p === "PS5" ? "PPSA" : "CUSA"}${90000 + id}_00`, name: titel, platform: r.p, play_duration_s: r.h * 3600 + zwischen(0, 3500),
					play_count: Math.max(3, Math.round(r.h / 2.2)), first_played_at: iso(am(r.vor + r.dauer, "17:50:00")), last_played_at: iso(letzte),
					release_id: id, synced_at: d1(vorStunden(6)),
				});
			}
		}

		// To-Do und Backlog folgen dem Zustand (5.5); ein nie gestartetes Spiel darf im Backlog stehen.
		const plan = (kind, mehr = {}) => rein("plan_entry", { kind, release_id: id, status: "offen", origin: "manuell", created_at: d1(am(40)), ...mehr });
		if (r.s === "am_spielen") plan("todo", { position: ++todoPlatz });
		if (r.s === "pausiert" || r.liste === "backlog") plan("backlog");
		if (r.wunsch) plan("wunsch", { is_favorite: r.wunsch === "favorit" ? 1 : 0, created_at: d1(am(90)) });
		if (r.kauf) plan("kauf", { origin: r.kauf, created_at: d1(am(6)) });
		if (KAUF_AUS_LUECKE.includes(slug)) plan("kauf", { origin: "luecke", created_at: d1(am(12)) });

		const [haendler, markt] = r.gebraucht ?? [null, null];
		if (slug === "silent-hill-2--1") {
			// Unterschreitet die eigene Grenze: der zweite Preisalarm. Kein Haendlerangebot - es stuende sonst
			// in der Liste vor dem Markt (7.3), und Liste und Glocke nennten verschiedene Preise.
			const item = angebot(id, "markt", titel, r.p, [[70, 3890], [55, 3650], [41, 3480], [28, 3290], [13, 3050], [2, markt]]);
			s(`UPDATE release SET preis_grenze_cents = 3000, preis_grenze_am = '${d1(am(34))}' WHERE id = ${id};`);
			alarm(id, "gebraucht", "grenze", "markt", markt, 3000, item, 2);
		} else {
			if (haendler) angebot(id, "haendler", titel, r.p, verlauf(haendler, 0.18));
			if (markt) angebot(id, "markt", titel, r.p, verlauf(markt, 0.35));
		}
		if (r.preise === "vorzeige") {
			// Drei Reihen ueber zwoelf Wochen; der letzte Haendlerpreis ist der Preisalarm.
			const item = angebot(id, "haendler", titel, r.p, [[82, 4999], [69, 4799], [57, 4599], [44, 4399], [31, 4199], [18, 3899], [1, 3299]]);
			angebot(id, "markt", titel, r.p, [[80, 4650], [73, 4390], [64, 4550], [55, 4180], [47, 4290], [39, 3950], [30, 4080], [22, 3790], [15, 3690], [8, 3750], [3, 3590]]);
			storePreis(id, titel, [4899, 6999], [[83, 6999], [60, 5249, 1], [46, 6999], [20, 4899, 1]]);
			s(`UPDATE release SET preis_grenze_cents = 3000, preis_grenze_am = '${d1(am(4))}' WHERE id = ${id};`);
			alarm(id, "gebraucht", "tief", "haendler", 3299, 3899, item, 1);
		}
		if (slug === "the-witness") {
			// Ohne Disc-Fassung meldet der Store: 38 % unter dem bisherigen Tief.
			storePreis(id, titel, r.store, [[75, 3499], [52, 1399, 1], [38, 3499], [3, 874, 1]]);
			alarm(id, "store", "tief", "store", 874, 1399, null, 3);
		} else if (r.store) storePreis(id, titel, r.store);
		if (r.gebraucht || r.preise) s(`UPDATE release SET markt_geprueft_am = '${d1(vorStunden(5))}', markt_rohangebote = ${zwischen(6, 24)} WHERE id = ${id};`);
	}
});

// Die Liste ist um einen DLC gewachsen - ein Fall fuer die Pruefliste.
{
	const r = releases.get("kingdom-come-deliverance-ii");
	const detail = "74 % → 61 %, Liste um 9 Trophäen gewachsen";
	rein("review_queue", { release_id: r.id, reason: "dlc_erweitert", detail, enqueued_at: d1(am(6, "00:40:00")) });
	ereignis(am(6, "00:40:00"), "sync", "pruefliste_eingereiht", r, { field: "dlc_erweitert", detail });
}

// --- Verlauf -----------------------------------------------------------------
{
	const x = (slug) => releases.get(slug) ?? fehler(slug);
	const witcher = x("the-witcher-3-wild-hunt");
	ereignis(am(66, "20:11:00"), "nutzer", "exemplar_angelegt", witcher, { detail: "scan" });
	ereignis(am(66, "20:14:30"), "nutzer", "liste_eintrag_angelegt", witcher, { field: "backlog", neu: "offen", detail: "manuell" });
	ereignis(am(64, "17:40:00"), "nutzer", "liste_eintrag_geaendert", witcher, { field: "kind", alt: "backlog", neu: "todo" });
	ereignis(am(64, "17:40:00"), "nutzer", "status_geaendert", witcher, { alt: "nicht_gespielt", neu: "am_spielen" });
	ereignis(am(63, "00:20:00"), "sync", "zugeordnet", witcher, { field: "matched_source", neu: "automatisch", detail: witcher.titel });
	ereignis(am(59, "01:05:00"), "sync", "berechtigung_angelegt", witcher, { field: "source", neu: "kauf", detail: "psn" });
	ereignis(am(1, "21:52:00"), "nutzer", "bewertung_geaendert", witcher, { field: "rating", alt: null, neu: "10" });

	const clair = x("clair-obscur-expedition-33");
	ereignis(am(9, "21:58:00"), "nutzer", "status_geaendert", clair, { alt: "am_spielen", neu: "komplettiert" });
	ereignis(am(9, "21:58:00"), "nutzer", "liste_eintrag_erledigt", clair, { field: "todo", alt: "offen", neu: "erledigt", detail: "kopplung" });
	ereignis(am(9, "21:59:30"), "nutzer", "bewertung_geaendert", clair, { field: "rating", alt: null, neu: "10" });
	ereignis(am(23, "22:20:00"), "nutzer", "status_geaendert", x("neva"), { alt: "am_spielen", neu: "komplettiert" });
	ereignis(am(24, "18:00:00"), "nutzer", "liste_eintrag_angelegt", x("yakuza-0"), { field: "todo", neu: "offen", detail: "manuell" });
	ereignis(am(22, "17:30:00"), "nutzer", "exemplar_angelegt", x("black-myth-wukong"), { detail: "scan" });

	const prince = x("prince-of-persia-the-lost-crown");
	ereignis(am(3, "12:15:00"), "nutzer", "spiel_angelegt", prince, { amSpiel: true, detail: "aus IGDB" });
	ereignis(am(3, "12:15:00"), "nutzer", "igdb_verknuepft", prince, { amSpiel: true, field: "igdb_matched_source", neu: "manuell", detail: "prince-of-persia-the-lost-crown" });
	ereignis(am(3, "12:15:00"), "nutzer", "release_angelegt", prince, { neu: prince.p });
	ereignis(am(3, "12:15:00"), "nutzer", "liste_eintrag_angelegt", prince, { field: "wunsch", neu: "offen", detail: "manuell" });
	ereignis(am(2, "17:05:00"), "nutzer", "exemplar_angelegt", x("armored-core-vi-fires-of-rubicon"), { detail: "scan" });
	ereignis(am(4, "19:20:00"), "nutzer", "release_geaendert", x("metaphor-refantazio"), { field: "preis_grenze_cents", alt: null, neu: "3000" });
	ereignis(am(6, "18:45:00"), "nutzer", "liste_eintrag_angelegt", x("silent-hill-2--1"), { field: "kauf", neu: "offen", detail: "wunsch" });
	ereignis(am(5, "01:10:00"), "sync", "berechtigung_angelegt", x("hi-fi-rush"), { field: "source", neu: "plus", detail: "psn" });
	ereignis(am(7, "03:30:00"), "igdb", "disc_fassung_belegt", x("animal-well"), { field: "physical_release_status", alt: "unbekannt", neu: "ja" });
	ereignis(am(12, "20:30:00"), "nutzer", "liste_eintrag_angelegt", x("hollow-knight"), { field: "kauf", neu: "offen", detail: "luecke" });
	ereignis(am(14, "16:10:00"), "nutzer", "status_geaendert", x("days-gone"), { alt: "pausiert", neu: "unentschieden" });
	ereignis(am(16, "19:00:00"), "nutzer", "liste_eintrag_angelegt", x("steins-gate"), { field: "backlog", neu: "offen", detail: "manuell" });
}
// Die Ids folgen der Zeit - das Protokoll blaettert ueber `id`.
ereignisse.sort((a, b) => (a.occurred_at < b.occurred_at ? -1 : a.occurred_at > b.occurred_at ? 1 : 0));
for (const e of ereignisse) rein("game_event", e);

// --- Betrieb: alles lief zuletzt, damit keine Warnung steht ---------------------
{
	const heute = JETZT.toISOString().slice(0, 10);
	const setze = (key, value) => rein("app_setting", { key, value: typeof value === "string" ? value : JSON.stringify(value) });

	// Sonys Stufen des Trophaeen-Levels: je Hundert teurer.
	let level = 1;
	let rest = trophaeenPunkte;
	const kosten = (l) => (l < 100 ? 60 : l < 200 ? 90 : 450 * (Math.floor(l / 100) - 1));
	while (rest >= kosten(level)) rest -= kosten(level++);
	setze("trophaeen_level", { level, punkte: trophaeenPunkte, bisNaechstes: kosten(level) - rest, prozent: Math.floor((100 * rest) / kosten(level)), standAm: heute });
	setze("trophaeen_jahre", { standAm: heute, jahre: [...jahre].sort((a, b) => a[0] - b[0]).map(([jahr, anzahl]) => ({ jahr, anzahl })) });

	const minute = (h) => d1(vorStunden(h)).slice(0, 16);
	const lauf = (h, getan, mehr = {}) => ({ am: minute(h), getan, meldung: false, ...mehr });
	setze("cron_stand", {
		psn: lauf(5, "nichts"), wartung: lauf(3, "nichts"),
		markt_begonnen: lauf(5.2, "markt"), markt: lauf(5, "markt", { offen: 0, geprueft: 24 }), markt_geprueft: lauf(5, "markt", { offen: 0, geprueft: 24 }),
		store_begonnen: lauf(6.2, "store"), store: lauf(6, "store", { offen: 0, geprueft: 11, aeltester: minute(6) }), store_geprueft: lauf(6, "store", { offen: 0, geprueft: 11 }),
	});
	setze("backup_letzter_erfolg_am", vorStunden(40).toISOString());
	for (const tage of [1, 0]) {
		const beginn = new Date(vorStunden(7) - tage * TAG);
		rein("psn_sync_run", { started_at: d1(beginn), finished_at: d1(new Date(beginn.getTime() + 2_400_000)), status: "erfolg", titles_seen: listen, phase: "normalisierung", started_by: "cron" });
	}
	// Kein Geheimnis: Die Werte sind Woerter und lassen sich mit keinem Schluessel entschluesseln.
	rein("psn_credentials", {
		id: 1, status: "ok", npsso_ciphertext: "DEMO-UNGUELTIG", npsso_iv: "DEMO", npsso_stored_at: d1(am(12)), npsso_expires_at: am(-48).toISOString(),
		refresh_expires_at: am(-48).toISOString(), last_success_at: d1(vorStunden(6)),
	});
	rein("psn_zugang", { eingetragen_am: d1(am(12)), angekuendigt_bis: am(-48).toISOString(), letzter_erfolg_am: d1(vorStunden(6)) });
}
s("PRAGMA foreign_keys = ON;");

process.stdout.write(`${zeilen.join("\n")}\n`);
