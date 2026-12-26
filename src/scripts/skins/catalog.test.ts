import { describe, expect, it } from "vitest";
import { BUILT_IN } from "@/data/sample";
import { renderIn } from "@/scripts/lib/i18n";
import { code, fromSkin, importable, readSkin } from "./format";
import { ALL } from "./window";
import {
  AGIO_NAMES,
  countOptions,
  DEFAULT_FILTER,
  EDITOR_ALIASES,
  filterSkins,
  foldText,
  isFiltered,
  readFilterFromSearch,
  skinDisplayName,
  skinOrigin,
  skinTone,
  writeFilterToSearch,
} from "./catalog";

describe("skin names and validity", () => {
  it("keeps exact original names for the 15 editor themes", () => {
    const expected: Record<string, string> = {
      ayu: "Ayu Dark",
      mirage: "Ayu Mirage",
      onedark: "One Dark Pro",
      github: "GitHub Dark",
      dimmed: "GitHub Dark Dimmed",
      gruvbox: "Gruvbox Dark",
      dracula: "Dracula",
      tokyo: "Tokyo Night",
      storm: "Tokyo Night Storm",
      nightowl: "Night Owl",
      material: "Material Theme",
      frappe: "Catppuccin Frappé",
      macchiato: "Catppuccin Macchiato",
      mocha: "Catppuccin Mocha",
      nord: "Nord",
    };
    for (const [id, name] of Object.entries(expected)) {
      const s = ALL.find((x) => x.id === id);
      expect(s).toBeDefined();
      expect(s?.name).toBe(name);
      expect(renderIn("en", () => skinDisplayName(s!))).toBe(name);
      expect(renderIn("es", () => skinDisplayName(s!))).toBe(name);
      expect(EDITOR_ALIASES[id]).toBeTruthy();
    }
  });

  it("translates Agio's own skins in Spanish and English", () => {
    const noche = ALL.find((x) => x.id === "noche")!;
    expect(renderIn("es", () => skinDisplayName(noche))).toBe("Noche cobre");
    expect(renderIn("en", () => skinDisplayName(noche))).toBe("Copper Night");
    for (const s of ALL) {
      if (skinOrigin(s) !== "editor") {
        expect(AGIO_NAMES[s.id!]).toBeDefined();
      }
    }
  });

  it("keeps every skin within addon format limits in Spanish and English", () => {
    for (const lang of ["es", "en"] as const) {
      for (const s of ALL) {
        const name = renderIn(lang, () => skinDisplayName(s));
        const file = { ...fromSkin(s), name };
        expect(importable(file)).toBe(true);
        const raw = code(file);
        expect(readSkin(raw)).toEqual(file);
      }
    }
  });

  it("accepts accented characters such as é in Catppuccin Frappé", () => {
    const frappe = ALL.find((x) => x.id === "frappe")!;
    const file = { ...fromSkin(frappe), name: skinDisplayName(frappe) };
    expect(file.name).toBe("Catppuccin Frappé");
    expect(readSkin(code(file))).toEqual(file);
  });
});

describe("skin origins and tones", () => {
  it("splits the 33 skins into 9 built-in, 9 Agio own and 15 editor themes", () => {
    expect(ALL).toHaveLength(33);
    expect(BUILT_IN).toHaveLength(9);
    const counts = { builtin: 0, agio: 0, editor: 0 };
    for (const s of ALL) counts[skinOrigin(s)] += 1;
    expect(counts).toEqual({ builtin: 9, agio: 9, editor: 15 });
  });

  it("assigns a valid tone to every skin with no empty bucket", () => {
    const counts: Record<string, number> = {};
    for (const s of ALL) {
      const t = skinTone(s);
      counts[t] = (counts[t] ?? 0) + 1;
    }
    expect(counts.copper).toBeGreaterThan(0);
    expect(counts.gold).toBeGreaterThan(0);
    expect(counts.teal).toBeGreaterThan(0);
    expect(counts.blue).toBeGreaterThan(0);
    expect(counts.purple).toBeGreaterThan(0);
    expect(counts.rose).toBeGreaterThan(0);
  });
});

describe("search, filters and counts", () => {
  it("folds accents and case when searching", () => {
    expect(foldText("Catppuccin Frappé")).toBe("catppuccin frappe");
    expect(foldText("Índigo")).toBe("indigo");
  });

  it("matches both original editor name and legacy Agio Spanish name", () => {
    const byNew = filterSkins(ALL, { ...DEFAULT_FILTER, q: "frappe" });
    expect(byNew.map((s) => s.id)).toEqual(["frappe"]);

    const byOld = filterSkins(ALL, { ...DEFAULT_FILTER, q: "hechizo" });
    expect(byOld.map((s) => s.id)).toEqual(["dracula"]);

    const byOldAccent = filterSkins(ALL, { ...DEFAULT_FILTER, q: "indigo" });
    expect(byOldAccent.map((s) => s.id)).toEqual(["tokyo"]);
  });

  it("filters by shape, origin and tone and computes faceted counts", () => {
    const f = { ...DEFAULT_FILTER, origin: "editor" as const };
    const counts = countOptions(ALL, f);
    expect(counts.origin.all).toBe(33);
    expect(counts.origin.editor).toBe(15);
    expect(counts.shape.all).toBe(15);
    expect(counts.shape.sobria + counts.shape.recta + counts.shape.redondeada).toBe(15);

    const empty = filterSkins(ALL, { ...DEFAULT_FILTER, q: "zzzz-no-skin" });
    expect(empty).toHaveLength(0);
  });

  it("detects when any filter is active", () => {
    expect(isFiltered(DEFAULT_FILTER)).toBe(false);
    expect(isFiltered({ ...DEFAULT_FILTER, q: "nord" })).toBe(true);
    expect(isFiltered({ ...DEFAULT_FILTER, shape: "recta" })).toBe(true);
    expect(isFiltered({ ...DEFAULT_FILTER, origin: "builtin" })).toBe(true);
    expect(isFiltered({ ...DEFAULT_FILTER, tone: "blue" })).toBe(true);
  });
});

describe("URL query state", () => {
  it("round-trips non-default filter values and drops defaults", () => {
    const state = { q: "Catppuccin", shape: "redondeada" as const, origin: "editor" as const, tone: "purple" as const };
    const query = writeFilterToSearch(state);
    expect(query).toContain("q=Catppuccin");
    expect(query).toContain("shape=redondeada");
    expect(query).toContain("origin=editor");
    expect(query).toContain("tone=purple");
    expect(readFilterFromSearch(query)).toEqual(state);

    expect(writeFilterToSearch(DEFAULT_FILTER)).toBe("");
    expect(readFilterFromSearch("?shape=invalid&origin=nope&tone=brown")).toEqual(DEFAULT_FILTER);
  });
});
