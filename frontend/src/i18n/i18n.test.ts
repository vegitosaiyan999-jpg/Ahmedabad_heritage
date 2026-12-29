import { en } from "./en";
import { gu } from "./gu";

// True if the string contains at least one character in the Gujarati Unicode
// block (U+0A80–U+0AFF). Uses code points so no literal range characters are
// needed in the source.
function hasGujarati(s: string): boolean {
  return [...s].some((ch) => {
    const cp = ch.codePointAt(0) ?? 0;
    return cp >= 0x0a80 && cp <= 0x0aff;
  });
}

describe("i18n key parity (en / gu)", () => {
  it("every English key has a Gujarati counterpart", () => {
    const missing = Object.keys(en).filter((k) => !(k in gu));
    expect(missing).toEqual([]);
  });

  it("Gujarati defines no keys absent from English", () => {
    const enKeys = new Set(Object.keys(en));
    const extra = Object.keys(gu).filter((k) => !enKeys.has(k));
    expect(extra).toEqual([]);
  });

  it("both catalogs have the same number of keys", () => {
    expect(Object.keys(gu).length).toBe(Object.keys(en).length);
  });
});

describe("i18n Gujarati strings use the Gujarati script", () => {
  // A representative sample of primary (non-variant) UI keys that must be
  // written in Gujarati. The *Gu / *En "alternate language" variant keys and
  // the language names are intentionally mixed and are not asserted here.
  const sample: (keyof typeof gu)[] = [
    "appName",
    "tagline",
    "navHome",
    "navTrails",
    "navLandmarks",
    "navAbout",
    "trailsTitle",
    "categoryArchitecture",
    "categoryReligious",
    "categoryFreedomMovement",
    "categoryUrbanHeritage",
    "categoryMixed",
    "difficultyEasy",
    "difficultyModerate",
    "nextStop",
    "previousStop",
    "startTrail",
    "downloadTrail",
    "aboutAhmedabad",
    "loading",
    "error",
    "searchPlaceholder",
    "adminDashboard",
    "adminPublish",
    "adminSavePublish",
  ];

  it.each(sample)("gu.%s is written in Gujarati script", (key) => {
    expect(hasGujarati(gu[key])).toBe(true);
  });
});