// Sample data of the prototype: the skins, the built-in skins, the sample items and the auction category tree.
// Skins: [id, name, shape, back, panel, raised, text, dim, accent, onAccent, good].
import { G, S } from "@/scripts/lib/money";
import type { Item, SkinTuple, TreeGroup } from "@/scripts/lib/types";

type ItemRow = readonly [id: number, es: string, en: string, quality: number, category: string, market: number, minimum: number, onSale: number];

export const SKINS: readonly SkinTuple[] = [
  ["noche", "Noche cobre", "sobria", "#161b26", "#1b2130", "#202737", "#f2f3f7", "#bfc5d2", "#dca77f", "#1a1410", "#6cd49a"],
  ["clasica", "Clásica", "sobria", "#1B1712", "#231E17", "#2E271E", "#F4EBD8", "#D6C7A6", "#FFD100", "#1A1200", "#5BE35B"],
  ["bosque", "Bosque", "sobria", "#131C17", "#19251E", "#22312A", "#EFF6F0", "#BECFC3", "#D3C36C", "#1C1A08", "#6FD48C"],
  ["burdeos", "Burdeos", "sobria", "#20141A", "#2A1A22", "#38242E", "#F8EEF0", "#D9C3C8", "#E8AE9B", "#32140C", "#86D39B"],
  ["oceano", "Océano", "sobria", "#0E1B22", "#13252E", "#1B323D", "#EAF5F8", "#B5CDD6", "#58CBE0", "#06222A", "#9ADB78"],
  ["arena", "Arena", "sobria", "#1F1D1A", "#282522", "#34302C", "#F5F1EA", "#D0C8BB", "#CDB694", "#231B0E", "#8CCB8E"],
  ["ayu", "Ayu Dark", "sobria", "#10141C", "#141821", "#1F2430", "#FCF8EC", "rgba(252, 248, 236, 0.74)", "#E6B450", "#0D1017", "#AAD94C"],
  ["mirage", "Ayu Mirage", "sobria", "#242936", "#282E3B", "#303746", "#FEFAEC", "rgba(254, 250, 236, 0.77)", "#FFCC66", "#1F2430", "#D5FF80"],
  ["onedark", "One Dark Pro", "sobria", "#282C34", "#2C313A", "#3E4452", "#D8DBE0", "#ABB2BF", "#61AFEF", "#282C34", "#98C379"],
  ["github", "GitHub Dark", "sobria", "#0D1117", "#151B23", "#212830", "#F0F6FC", "rgba(240, 246, 252, 0.8)", "#4493F8", "#010409", "#3FB950"],
  ["dimmed", "GitHub Dark Dimmed", "sobria", "#212830", "#262C36", "#2A313C", "#D1D7E0", "rgba(209, 215, 224, 0.8)", "#478BE6", "#151B23", "#57AB5A"],
  ["gruvbox", "Gruvbox Dark", "sobria", "#282828", "#32302F", "#3C3836", "#EBDBB2", "#D5C4A1", "#FABD2F", "#282828", "#B8BB26"],
  ["obsidiana", "Obsidiana", "recta", "#0A0B0D", "#111214", "#16181B", "#FFFFFF", "#AEB5BF", "#0CD29D", "#03140F", "#9BE15D"],
  ["forja", "Forja", "recta", "#1a1816", "#211f1c", "#2b2824", "#f3eee6", "#d2c8bb", "#d6b06a", "#1c1608", "#8bc98a"],
  ["acero", "Acero", "recta", "#14181C", "#1B2025", "#262D34", "#EFF3F6", "#BBC5CE", "#86B4D9", "#0C1A26", "#83D197"],
  ["rubi", "Rubí", "recta", "#140C0F", "#1C1216", "#291A20", "#FAF0F2", "#D3BFC5", "#F4688A", "#2B0410", "#77D69A"],
  ["neon", "Neón", "recta", "#0C0A14", "#14111F", "#1F1A2F", "#F4F0FF", "#C5BCDB", "#D67BFF", "#25053A", "#5FE3A1"],
  ["ambar", "Ámbar", "recta", "#12100C", "#1A1712", "#26211A", "#F7F2E9", "#CFC5B4", "#FF9D3D", "#291402", "#8AD67E"],
  ["dracula", "Dracula", "recta", "#282A36", "#343746", "#424450", "#F8F8F2", "rgba(248, 248, 242, 0.8)", "#BD93F9", "#282A36", "#50FA7B"],
  ["tokyo", "Tokyo Night", "recta", "#1A1B26", "#202330", "#292E42", "#C0CAF5", "#A9B1D6", "#7AA2F7", "#1A1B26", "#9ECE6A"],
  ["storm", "Tokyo Night Storm", "recta", "#24283B", "#292E42", "#2C324A", "#C0CAF5", "#A9B1D6", "#7AA2F7", "#1F2335", "#9ECE6A"],
  ["nightowl", "Night Owl", "recta", "#011627", "#0B253A", "#0B2942", "#D6DEEB", "rgba(214, 222, 235, 0.8)", "#82AAFF", "#011627", "#22DA6E"],
  ["material", "Material Theme", "recta", "#252526", "#2C2C2D", "#333334", "#EEFFFF", "rgba(238, 255, 255, 0.8)", "#80CBC4", "#252526", "#C3E88D"],
  ["jade", "Jade", "redondeada", "#162022", "#1c292b", "#233336", "#eaf3f1", "#b4c6c3", "#5cc6ae", "#0a1d19", "#A9DC7A"],
  ["nordica", "Nórdica", "redondeada", "#1C222C", "#202732", "#2C3442", "#EEF3F8", "#C3CEDA", "#9BD0E6", "#12232C", "#A3D39C"],
  ["medianoche", "Medianoche", "redondeada", "#0D1426", "#131C33", "#1B2744", "#EDF2FF", "#B7C4E0", "#6FA8FF", "#071430", "#5FD8A4"],
  ["ciruela", "Ciruela", "redondeada", "#1E1624", "#291E32", "#35273F", "#F8EEF5", "#D6C3D2", "#F2A0BC", "#35101F", "#8FD9AE"],
  ["aurora", "Aurora", "redondeada", "#151530", "#1D1E40", "#282A54", "#F1F0FF", "#C5C4E6", "#B6A4FF", "#17103A", "#74E0B8"],
  ["grafito", "Grafito", "redondeada", "#18191B", "#202123", "#2B2C2F", "#F5F5F3", "#C4C4C1", "#D9CFB6", "#18191B", "#7ED19A"],
  ["frappe", "Catppuccin Frappé", "redondeada", "#303446", "#414559", "#51576D", "#FCFDFE", "#C5CDE8", "#CA9EE6", "#232634", "#A6D189"],
  ["macchiato", "Catppuccin Macchiato", "redondeada", "#24273A", "#363A4F", "#494D64", "#E8ECFB", "#B8C0E0", "#C6A0F6", "#181926", "#A6DA95"],
  ["mocha", "Catppuccin Mocha", "redondeada", "#1E1E2E", "#313244", "#45475A", "#DBE1F7", "#BAC2DE", "#CBA6F7", "#11111B", "#A6E3A1"],
  ["nord", "Nord", "redondeada", "#2E3440", "#3B4252", "#434C5E", "#ECEFF4", "#D8DEE9", "#88C0D0", "#2E3440", "#A3BE8C"],
];

// The nine that would ship inside the addon (issue 244); the others are importable.
export const BUILT_IN: readonly string[] = ["noche", "oceano", "burdeos", "obsidiana", "neon", "ambar", "aurora", "medianoche", "jade"];

// Items: [game id, es, en, quality, category, market, minimum, on sale]. Prices are invented samples, in copper.
const ITEM_ROWS: readonly ItemRow[] = [
  [14047, "Tela rúnica", "Runecloth", 1, "cloth", 1 * G + 15 * S, 98 * S, 3400],
  [14227, "Seda de araña", "Ironweb Spider Silk", 1, "cloth", 1 * G + 70 * S, 1 * G + 55 * S, 610],
  [10620, "Mena de torio", "Thorium Ore", 1, "metal", 2 * G + 10 * S, 1 * G + 95 * S, 1260],
  [11370, "Hierro negro", "Dark Iron Ore", 1, "metal", 9 * G + 40 * S, 8 * G + 75 * S, 310],
  [3860, "Barra de mitril", "Mithril Bar", 1, "metal", 1 * G + 30 * S, 1 * G + 18 * S, 880],
  [12360, "Lingote de arcanita", "Arcanite Bar", 2, "metal", 48 * G, 44 * G + 50 * S, 42],
  [13468, "Loto negro", "Black Lotus", 2, "herb", 95 * G, 88 * G, 9],
  [13464, "Sansam dorado", "Golden Sansam", 1, "herb", 3 * G + 80 * S, 3 * G + 40 * S, 410],
  [9187, "Elixir de agilidad superior", "Elixir of Greater Agility", 1, "potion", 3 * G + 20 * S, 2 * G + 90 * S, 240],
  [13510, "Frasco de titanes", "Flask of the Titans", 1, "potion", 38 * G, 35 * G, 31],
  [7068, "Fuego elemental", "Elemental Fire", 1, "element", 2 * G + 60 * S, 2 * G + 20 * S, 690],
  [7080, "Esencia de agua", "Essence of Water", 2, "element", 4 * G + 10 * S, 3 * G + 85 * S, 260],
  [16204, "Polvo ilusorio", "Illusion Dust", 1, "enchant", 1 * G + 45 * S, 1 * G + 30 * S, 1800],
  [16203, "Esencia eterna mayor", "Greater Eternal Essence", 2, "enchant", 14 * G, 12 * G + 80 * S, 120],
  [12363, "Cristal arcano", "Arcane Crystal", 2, "gem", 31 * G, 28 * G + 50 * S, 64],
  [12361, "Zafiro azur", "Blue Sapphire", 2, "gem", 6 * G + 40 * S, 5 * G + 90 * S, 88],
  [12364, "Esmeralda enorme", "Huge Emerald", 2, "gem", 62 * G, 58 * G, 11],
  [8170, "Cuero rugoso", "Rugged Leather", 1, "leather", 1 * G + 5 * S, 92 * S, 2100],
  [90001, "Tela de lino", "Linen Cloth", 1, "cloth", 45 * S, 40 * S, 900],
  [90002, "Capa de seda de araña", "Spider Silk Cloak", 1, "cloth", 17 * G, 16 * G, 120],
  [90003, "Bolsa de tela rúnica", "Runecloth Bag", 1, "cloth", 7 * G, 6 * G + 20 * S, 180],
  [90004, "Pantalones de lino", "Linen Pants", 1, "cloth", 5 * G, 4 * G + 50 * S, 260],
  [90005, "Guantes de lino", "Linen Gloves", 1, "cloth", 2 * G, 1 * G + 80 * S, 240],
];
export const ITEMS: readonly Item[] = ITEM_ROWS.map(([id, es, en, q, cat, mkt, min, vol]) => ({ id, es, en, q, cat, mkt, min, vol }));

// The category tree of the addon's auction view: [es, en, [[key, es, en, item category], ...]].
export const TREE: readonly TreeGroup[] = [
  ["Armas", "Weapons", [["Espadas", "Swords"], ["Hachas", "Axes"], ["Dagas", "Daggers"]]],
  ["Armaduras", "Armor", [["Telas", "Cloth"], ["Cuero", "Leather"], ["Mallas", "Mail"], ["Placas", "Plate"]]],
  ["Contenedores", "Containers", [["Bolsas", "Bags"]]],
  ["Consumibles", "Consumables", [["Pociones", "Potions", "potion"], ["Comida", "Food"]]],
  ["Glifos", "Glyphs", []],
  ["Objetos de comercio", "Trade goods", [["Telas", "Cloth", "cloth"], ["Metal y piedra", "Metal and stone", "metal"], ["Hierbas", "Herbs", "herb"], ["Elemental", "Elemental", "element"], ["Encantamiento", "Enchanting", "enchant"], ["Gemas", "Gems", "gem"], ["Cuero", "Leather", "leather"], ["Carnes", "Meat"]]],
  ["Recetas", "Recipes", [["Alquimia", "Alchemy"], ["Herrería", "Blacksmithing"], ["Cocina", "Cooking"], ["Sastrería", "Tailoring"]]],
  ["Misceláneo", "Miscellaneous", []],
];
