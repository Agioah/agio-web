// The ready-made lists (src/data/ready.ts) against the item catalogue (scripts/catalogue/catalogue.json): every id is in the
// catalogue, its two names are the catalogue's, the list and group names are at most 30 characters, the quantities are whole
// and positive. Each problem is one line of the failure message.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { READY_LISTS, type ReadyGroup, type ReadyList } from "./ready";

type Row = [number, string, string, ...unknown[]];
const catalogue: { items: Row[] } = JSON.parse(
  readFileSync(
    new URL("../../scripts/catalogue/catalogue.json", import.meta.url),
    "utf8",
  ),
);
const byId = new Map(catalogue.items.map((r) => [r[0], r]));

const NAME_LIMIT = 30;
const length = (s: string): number => [...s].length;

function problems(lists: readonly ReadyList[]): string[] {
  const out: string[] = [];
  for (const list of lists) {
    const where = `${list.key}`;
    for (const [lang, name] of Object.entries(list.name)) {
      if (length(name) > NAME_LIMIT)
        out.push(`${where}: list name "${name}" (${lang}) is longer than ${NAME_LIMIT} characters`);
    }
    for (const group of list.groups as readonly ReadyGroup[]) {
      for (const [lang, name] of Object.entries(group.name)) {
        if (length(name) > NAME_LIMIT)
          out.push(`${where}: group name "${name}" (${lang}) is longer than ${NAME_LIMIT} characters`);
      }
      for (const item of group.items) {
        const at = `${where} / ${group.name.en} / id ${item.id}`;
        const row = byId.get(item.id);
        if (!row) {
          out.push(`${at}: not in scripts/catalogue/catalogue.json`);
          continue;
        }
        const [, es, en] = row;
        if (item.es !== es)
          out.push(`${at}: es "${item.es}" is not the catalogue's "${es}"`);
        if (item.en !== en)
          out.push(`${at}: en "${item.en}" is not the catalogue's "${en}"`);
        if (item.qty !== undefined && (!Number.isInteger(item.qty) || item.qty <= 0))
          out.push(`${at}: qty ${item.qty} is not a whole positive number`);
      }
    }
  }
  return out;
}

describe("ready-made lists", () => {
  it("match the catalogue: ids, names, name lengths and quantities", () => {
    expect(problems(READY_LISTS)).toEqual([]);
  });

});
