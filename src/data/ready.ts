// Ready-made lists (issue #260): the lists the site offers to copy into Agio. The public site prices them with the real
// lowest price of the chosen house; the reference prices (approximate, copper, of 2026-12-24) are the prototype's sample.
// Ids and names come from the game client. Quantities (qty) exist only in the dungeon lists.
import type { BaseLang } from "@/scripts/lib/i18n";
import type { Bilingual, Item } from "@/scripts/lib/types";
import { ITEMS } from "./sample";

export interface ReadyListItem {
  id: number;
  es: string;
  en: string;
  q: number;
  /** The item category that picks its drawing; absent when the catalogue gives none (ammunition). */
  cat?: string;
  /** The approximate reference price (copper). Absent when the repo has none: the page then shows only the chosen house's price. */
  ref?: number;
  qty?: number;
}

export interface ReadyGroup {
  name: Bilingual;
  items: ReadyListItem[];
}

export interface ReadyList {
  key: string;
  kind: "raid" | "prof" | "pvp" | "bags" | "dungeon";
  name: Bilingual;
  role?: "healer" | "tank" | "caster" | "ranged" | "melee";
  cheap?: boolean;
  groups: ReadyGroup[];
}

export const READY_PRICES_DATE = "2026-12-24";
export const READY_LISTS: readonly ReadyList[] = [
 {
  "key": "raid_consumes",
  "kind": "raid",
  "name": {
   "es": "Consumibles de raid",
   "en": "Raid consumables"
  },
  "groups": [
   {
    "name": {
     "es": "Frascos",
     "en": "Flasks"
    },
    "items": [
     {
      "id": 13510,
      "es": "Frasco de los Titanes",
      "en": "Flask of the Titans",
      "q": 1,
      "cat": "potion",
      "ref": 240764
     },
     {
      "id": 13511,
      "es": "Frasco de sabiduría destilada",
      "en": "Flask of Distilled Wisdom",
      "q": 1,
      "cat": "potion",
      "ref": 244000
     },
     {
      "id": 13512,
      "es": "Frasco de poder supremo",
      "en": "Flask of Supreme Power",
      "q": 1,
      "cat": "potion",
      "ref": 233668
     }
    ]
   },
   {
    "name": {
     "es": "Elixires",
     "en": "Elixirs"
    },
    "items": [
     {
      "id": 13452,
      "es": "Elixir de la mangosta",
      "en": "Elixir of the Mongoose",
      "q": 1,
      "cat": "potion",
      "ref": 6232
     },
     {
      "id": 13454,
      "es": "Elixir superior arcano",
      "en": "Greater Arcane Elixir",
      "q": 1,
      "cat": "potion",
      "ref": 13488
     },
     {
      "id": 9155,
      "es": "Elixir Arcano",
      "en": "Arcane Elixir",
      "q": 1,
      "cat": "potion",
      "ref": 4846
     },
     {
      "id": 9264,
      "es": "Elixir de poder de las Sombras",
      "en": "Elixir of Shadow Power",
      "q": 1,
      "cat": "potion",
      "ref": 10546
     },
     {
      "id": 21546,
      "es": "Elixir de poder Sagrado",
      "en": "Elixir of Holy Power",
      "q": 1,
      "cat": "potion",
      "ref": 6625
     },
     {
      "id": 13445,
      "es": "Elixir de defensa superior",
      "en": "Elixir of Greater Defense",
      "q": 1,
      "cat": "potion",
      "ref": 1843
     },
     {
      "id": 250334,
      "es": "Elixir de entereza",
      "en": "Elixir of Fortitude",
      "q": 1,
      "cat": "potion",
      "ref": 2865
     },
     {
      "id": 13447,
      "es": "Elixir de los sabios",
      "en": "Elixir of the Sages",
      "q": 1,
      "cat": "potion",
      "ref": 6396
     }
    ]
   },
   {
    "name": {
     "es": "Pociones",
     "en": "Potions"
    },
    "items": [
     {
      "id": 13442,
      "es": "Poción de ira poderosa",
      "en": "Mighty Rage Potion",
      "q": 1,
      "cat": "potion",
      "ref": 11965
     },
     {
      "id": 13446,
      "es": "Poción de curación sublime",
      "en": "Major Healing Potion",
      "q": 1,
      "cat": "potion",
      "ref": 2943
     },
     {
      "id": 13444,
      "es": "Poción de maná sublime",
      "en": "Major Mana Potion",
      "q": 1,
      "cat": "potion",
      "ref": 13477
     },
     {
      "id": 13457,
      "es": "Poción de protección de Fuego superior",
      "en": "Greater Fire Protection Potion",
      "q": 1,
      "cat": "potion",
      "ref": 8676
     },
     {
      "id": 13456,
      "es": "Poción de protección de Escarcha superior",
      "en": "Greater Frost Protection Potion",
      "q": 1,
      "cat": "potion",
      "ref": 6515
     },
     {
      "id": 13458,
      "es": "Poción de protección de Naturaleza superior",
      "en": "Greater Nature Protection Potion",
      "q": 1,
      "cat": "potion",
      "ref": 14059
     },
     {
      "id": 13459,
      "es": "Poción de protección de las Sombras superior",
      "en": "Greater Shadow Protection Potion",
      "q": 1,
      "cat": "potion",
      "ref": 10989
     }
    ]
   },
   {
    "name": {
     "es": "Aceites y piedras",
     "en": "Oils and stones"
    },
    "items": [
     {
      "id": 12404,
      "es": "Piedra de afilar densa",
      "en": "Dense Sharpening Stone",
      "q": 1,
      "cat": "metal",
      "ref": 979
     }
    ]
   },
   {
    "name": {
     "es": "Comida y varios",
     "en": "Food and misc"
    },
    "items": [
     {
      "id": 20452,
      "es": "Bolas de masa del desierto ahumadas",
      "en": "Smoked Desert Dumplings",
      "q": 1,
      "cat": "potion",
      "ref": 2615
     },
     {
      "id": 13928,
      "es": "Calamar a la parrilla",
      "en": "Grilled Squid",
      "q": 1,
      "cat": "potion",
      "ref": 285
     },
     {
      "id": 20520,
      "es": "Runa oscura",
      "en": "Dark Rune",
      "q": 2,
      "cat": "potion",
      "ref": 21016
     },
     {
      "id": 12820,
      "es": "Piroagua de los Nevada",
      "en": "Winterfall Firewater",
      "q": 1,
      "cat": "potion",
      "ref": 12500
     }
    ]
   }
  ]
 },
 {
  "key": "enchant_mats",
  "kind": "prof",
  "name": {
   "es": "Materiales de encantamiento",
   "en": "Enchanting materials"
  },
  "groups": [
   {
    "name": {
     "es": "Esencias y polvos",
     "en": "Essences and dusts"
    },
    "items": [
     {
      "id": 10938,
      "es": "Esencia mágica inferior",
      "en": "Lesser Magic Essence",
      "q": 2,
      "cat": "enchant",
      "ref": 218
     },
     {
      "id": 10939,
      "es": "Esencia mágica superior",
      "en": "Greater Magic Essence",
      "q": 2,
      "cat": "enchant",
      "ref": 555
     },
     {
      "id": 10940,
      "es": "Polvo extraño",
      "en": "Strange Dust",
      "q": 1,
      "cat": "enchant",
      "ref": 158
     },
     {
      "id": 10998,
      "es": "Esencia astral inferior",
      "en": "Lesser Astral Essence",
      "q": 2,
      "cat": "enchant",
      "ref": 1085
     },
     {
      "id": 11082,
      "es": "Esencia astral superior",
      "en": "Greater Astral Essence",
      "q": 2,
      "cat": "enchant",
      "ref": 3273
     },
     {
      "id": 11083,
      "es": "Polvo de alma",
      "en": "Soul Dust",
      "q": 1,
      "cat": "enchant",
      "ref": 516
     },
     {
      "id": 11134,
      "es": "Esencia mística inferior",
      "en": "Lesser Mystic Essence",
      "q": 2,
      "cat": "enchant",
      "ref": 887
     },
     {
      "id": 11135,
      "es": "Esencia mística superior",
      "en": "Greater Mystic Essence",
      "q": 2,
      "cat": "enchant",
      "ref": 2449
     },
     {
      "id": 11137,
      "es": "Polvo de visión",
      "en": "Vision Dust",
      "q": 1,
      "cat": "enchant",
      "ref": 796
     },
     {
      "id": 11174,
      "es": "Esencia abisal inferior",
      "en": "Lesser Nether Essence",
      "q": 2,
      "cat": "enchant",
      "ref": 5994
     },
     {
      "id": 11175,
      "es": "Esencia abisal superior",
      "en": "Greater Nether Essence",
      "q": 2,
      "cat": "enchant",
      "ref": 17887
     },
     {
      "id": 11176,
      "es": "Polvo onírico",
      "en": "Dream Dust",
      "q": 1,
      "cat": "enchant",
      "ref": 2522
     },
     {
      "id": 16202,
      "es": "Esencia eterna inferior",
      "en": "Lesser Eternal Essence",
      "q": 2,
      "cat": "enchant",
      "ref": 11549
     },
     {
      "id": 16203,
      "es": "Esencia eterna superior",
      "en": "Greater Eternal Essence",
      "q": 2,
      "cat": "enchant",
      "ref": 32946
     },
     {
      "id": 16204,
      "es": "Polvo de ilusión",
      "en": "Illusion Dust",
      "q": 1,
      "cat": "enchant",
      "ref": 1979
     }
    ]
   },
   {
    "name": {
     "es": "Fragmentos",
     "en": "Shards"
    },
    "items": [
     {
      "id": 10978,
      "es": "Fragmento de luz trémula pequeño",
      "en": "Small Glimmering Shard",
      "q": 3,
      "cat": "gem",
      "ref": 492
     },
     {
      "id": 11084,
      "es": "Fragmento con luz trémula grande",
      "en": "Large Glimmering Shard",
      "q": 3,
      "cat": "gem",
      "ref": 5931
     },
     {
      "id": 11138,
      "es": "Fragmento resplandeciente pequeño",
      "en": "Small Glowing Shard",
      "q": 3,
      "cat": "gem",
      "ref": 1156
     },
     {
      "id": 11139,
      "es": "Fragmento resplandeciente grande",
      "en": "Large Glowing Shard",
      "q": 3,
      "cat": "gem",
      "ref": 3444
     },
     {
      "id": 11177,
      "es": "Fragmento radiante pequeño",
      "en": "Small Radiant Shard",
      "q": 3,
      "cat": "gem",
      "ref": 10855
     },
     {
      "id": 11178,
      "es": "Fragmento radiante grande",
      "en": "Large Radiant Shard",
      "q": 3,
      "cat": "gem",
      "ref": 9987
     },
     {
      "id": 14343,
      "es": "Fragmento luminoso pequeño",
      "en": "Small Brilliant Shard",
      "q": 3,
      "cat": "gem",
      "ref": 7560
     },
     {
      "id": 14344,
      "es": "Fragmento luminoso grande",
      "en": "Large Brilliant Shard",
      "q": 3,
      "cat": "gem",
      "ref": 19999
     }
    ]
   },
   {
    "name": {
     "es": "Cristales",
     "en": "Crystals"
    },
    "items": [
     {
      "id": 20725,
      "es": "Cristal Nexus",
      "en": "Nexus Crystal",
      "q": 4,
      "cat": "gem",
      "ref": 445376
     }
    ]
   }
  ]
 },
 {
  "key": "craft_mats",
  "kind": "prof",
  "name": {
   "es": "Telas, menas y hierbas",
   "en": "Cloths, ores and herbs"
  },
  "groups": [
   {
    "name": {
     "es": "Telas",
     "en": "Cloths"
    },
    "items": [
     {
      "id": 2589,
      "es": "Paño de lino",
      "en": "Linen Cloth",
      "q": 1,
      "cat": "cloth",
      "ref": 25
     },
     {
      "id": 2592,
      "es": "Paño de lana",
      "en": "Wool Cloth",
      "q": 1,
      "cat": "cloth",
      "ref": 183
     },
     {
      "id": 4306,
      "es": "Paño de seda",
      "en": "Silk Cloth",
      "q": 1,
      "cat": "cloth",
      "ref": 200
     },
     {
      "id": 4338,
      "es": "Tela de paño mágico",
      "en": "Mageweave Cloth",
      "q": 1,
      "cat": "cloth",
      "ref": 436
     },
     {
      "id": 14047,
      "es": "Paño rúnico",
      "en": "Runecloth",
      "q": 1,
      "cat": "cloth",
      "ref": 506
     },
     {
      "id": 14256,
      "es": "Tela de inferi",
      "en": "Felcloth",
      "q": 1,
      "cat": "cloth",
      "ref": 5748
     },
     {
      "id": 14342,
      "es": "Tela lunar",
      "en": "Mooncloth",
      "q": 1,
      "cat": "cloth",
      "ref": 416929
     }
    ]
   },
   {
    "name": {
     "es": "Minerales y barras",
     "en": "Ores and bars"
    },
    "items": [
     {
      "id": 2772,
      "es": "Hierro",
      "en": "Iron Ore",
      "q": 1,
      "cat": "metal",
      "ref": 389
     },
     {
      "id": 3858,
      "es": "Mineral de mitril",
      "en": "Mithril Ore",
      "q": 1,
      "cat": "metal",
      "ref": 1057
     },
     {
      "id": 10620,
      "es": "Torio",
      "en": "Thorium Ore",
      "q": 1,
      "cat": "metal",
      "ref": 1631
     },
     {
      "id": 12359,
      "es": "Lingote de torio",
      "en": "Thorium Bar",
      "q": 1,
      "cat": "metal",
      "ref": 1815
     },
     {
      "id": 12360,
      "es": "Lingote de arcanita",
      "en": "Arcanite Bar",
      "q": 2,
      "cat": "metal",
      "ref": 253360
     }
    ]
   },
   {
    "name": {
     "es": "Hierbas",
     "en": "Herbs"
    },
    "items": [
     {
      "id": 8831,
      "es": "Loto morado",
      "en": "Purple Lotus",
      "q": 1,
      "cat": "herb",
      "ref": 640
     },
     {
      "id": 8838,
      "es": "Solea",
      "en": "Sungrass",
      "q": 1,
      "cat": "herb",
      "ref": 1356
     },
     {
      "id": 8845,
      "es": "Champiñón fantasma",
      "en": "Ghost Mushroom",
      "q": 1,
      "cat": "herb",
      "ref": 4500
     },
     {
      "id": 13463,
      "es": "Hojasueño",
      "en": "Dreamfoil",
      "q": 1,
      "cat": "herb",
      "ref": 5178
     },
     {
      "id": 13464,
      "es": "Sansam dorado",
      "en": "Golden Sansam",
      "q": 1,
      "cat": "herb",
      "ref": 1657
     },
     {
      "id": 13465,
      "es": "Salviargenta de montaña",
      "en": "Mountain Silversage",
      "q": 1,
      "cat": "herb",
      "ref": 841
     },
     {
      "id": 13466,
      "es": "Flor de peste",
      "en": "Plaguebloom",
      "q": 1,
      "cat": "herb",
      "ref": 1725
     },
     {
      "id": 13467,
      "es": "Setelo",
      "en": "Icecap",
      "q": 1,
      "cat": "herb",
      "ref": 1494
     },
     {
      "id": 13468,
      "es": "Loto negro",
      "en": "Black Lotus",
      "q": 2,
      "cat": "herb",
      "ref": 96699
     }
    ]
   },
   {
    "name": {
     "es": "Cueros",
     "en": "Leathers"
    },
    "items": [
     {
      "id": 4304,
      "es": "Cuero grueso",
      "en": "Thick Leather",
      "q": 1,
      "cat": "leather",
      "ref": 510
     },
     {
      "id": 8170,
      "es": "Cuero basto",
      "en": "Rugged Leather",
      "q": 1,
      "cat": "leather",
      "ref": 1351
     },
     {
      "id": 15407,
      "es": "Pellejo basto curado",
      "en": "Cured Rugged Hide",
      "q": 1,
      "cat": "leather",
      "ref": 79659
     }
    ]
   },
   {
    "name": {
     "es": "Esencias elementales",
     "en": "Elemental essences"
    },
    "items": [
     {
      "id": 7076,
      "es": "Esencia de tierra",
      "en": "Essence of Earth",
      "q": 2,
      "cat": "enchant",
      "ref": 12002
     },
     {
      "id": 7078,
      "es": "Esencia de Fuego",
      "en": "Essence of Fire",
      "q": 2,
      "cat": "enchant",
      "ref": 5023
     },
     {
      "id": 7080,
      "es": "Esencia de agua",
      "en": "Essence of Water",
      "q": 2,
      "cat": "enchant",
      "ref": 38534
     },
     {
      "id": 7082,
      "es": "Esencia de aire",
      "en": "Essence of Air",
      "q": 2,
      "cat": "enchant",
      "ref": 5587
     }
    ]
   },
   {
    "name": {
     "es": "Varios",
     "en": "Misc"
    },
    "items": [
     {
      "id": 12363,
      "es": "Cristal Arcano",
      "en": "Arcane Crystal",
      "q": 2,
      "cat": "gem",
      "ref": 80437
     }
    ]
   }
  ]
 },
 {
  "key": "pvp_consumes",
  "kind": "pvp",
  "name": {
   "es": "Consumibles PvP",
   "en": "PvP consumables"
  },
  "groups": [
   {
    "name": {
     "es": "Pociones",
     "en": "Potions"
    },
    "items": [
     {
      "id": 5634,
      "es": "Poción de acción libre",
      "en": "Free Action Potion",
      "q": 1,
      "cat": "potion",
      "ref": 2155
     },
     {
      "id": 3387,
      "es": "Poción de invulnerabilidad limitada",
      "en": "Limited Invulnerability Potion",
      "q": 1,
      "cat": "potion",
      "ref": 11064
     },
     {
      "id": 2459,
      "es": "Poción de velocidad",
      "en": "Swiftness Potion",
      "q": 1,
      "cat": "potion",
      "ref": 1189
     },
     {
      "id": 9172,
      "es": "Poción de invisibilidad",
      "en": "Invisibility Potion",
      "q": 1,
      "cat": "potion",
      "ref": 7398
     },
     {
      "id": 13446,
      "es": "Poción de curación sublime",
      "en": "Major Healing Potion",
      "q": 1,
      "cat": "potion",
      "ref": 2943
     },
     {
      "id": 13444,
      "es": "Poción de maná sublime",
      "en": "Major Mana Potion",
      "q": 1,
      "cat": "potion",
      "ref": 13477
     }
    ]
   },
   {
    "name": {
     "es": "Granadas y explosivos",
     "en": "Grenades and explosives"
    },
    "items": [
     {
      "id": 4390,
      "es": "Granada de hierro",
      "en": "Iron Grenade",
      "q": 1,
      "cat": "element",
      "ref": 489
     },
     {
      "id": 18641,
      "es": "Dinamita densa",
      "en": "Dense Dynamite",
      "q": 1,
      "cat": "element",
      "ref": 2894
     },
     {
      "id": 10646,
      "es": "Carga de zapador goblin",
      "en": "Goblin Sapper Charge",
      "q": 1,
      "cat": "element",
      "ref": 5377
     }
    ]
   },
   {
    "name": {
     "es": "Vendas y comida",
     "en": "Bandages and food"
    },
    "items": [
     {
      "id": 14530,
      "es": "Venda de paño rúnico pesada",
      "en": "Heavy Runecloth Bandage",
      "q": 1,
      "cat": "cloth",
      "ref": 1159
     },
     {
      "id": 7676,
      "es": "Té de cardo",
      "en": "Thistle Tea",
      "q": 1,
      "cat": "cloth",
      "ref": 850
     }
    ]
   },
   {
    "name": {
     "es": "Varios",
     "en": "Misc"
    },
    "items": [
     {
      "id": 12820,
      "es": "Piroagua de los Nevada",
      "en": "Winterfall Firewater",
      "q": 1,
      "cat": "element",
      "ref": 12500
     }
    ]
   }
  ]
 },
 {
  "key": "bags_utils",
  "kind": "bags",
  "name": {
   "es": "Bolsas y utilidades",
   "en": "Bags and utilities"
  },
  "groups": [
   {
    "name": {
     "es": "Bolsas",
     "en": "Bags"
    },
    "items": [
     {
      "id": 14046,
      "es": "Bolsa de paño rúnico",
      "en": "Runecloth Bag",
      "q": 1,
      "cat": "cloth",
      "ref": 21306
     },
     {
      "id": 14155,
      "es": "Bolsa de tela lunar",
      "en": "Mooncloth Bag",
      "q": 2,
      "cat": "cloth",
      "ref": 529786
     },
     {
      "id": 14156,
      "es": "Bolsa sin fondo",
      "en": "Bottomless Bag",
      "q": 3,
      "cat": "cloth",
      "ref": 6450000
     },
     {
      "id": 4500,
      "es": "Mochila de trampero",
      "en": "Traveler's Backpack",
      "q": 2,
      "cat": "cloth",
      "ref": 197156
     },
     {
      "id": 21341,
      "es": "Bolsa de tela de inferi",
      "en": "Felcloth Bag",
      "q": 3,
      "cat": "cloth",
      "ref": 264765
     },
     {
      "id": 22246,
      "es": "Faltriquera de tejido mágico encantada",
      "en": "Enchanted Mageweave Pouch",
      "q": 2,
      "cat": "cloth",
      "ref": 17000
     },
     {
      "id": 22248,
      "es": "Bolsa de paño rúnico encantada",
      "en": "Enchanted Runecloth Bag",
      "q": 2,
      "cat": "cloth",
      "ref": 58575
     },
     {
      "id": 22251,
      "es": "Bolsa de hierbas Cenarion",
      "en": "Cenarion Herb Bag",
      "q": 2,
      "cat": "cloth",
      "ref": 69750
     }
    ]
   }
  ]
 },
 {
  "key": "dungeon_healer",
  "kind": "dungeon",
  "name": {
   "es": "Mazmorra: sanador",
   "en": "Dungeon: healer"
  },
  "groups": [
   {
    "name": {
     "es": "Maná",
     "en": "Mana"
    },
    "items": [
     {
      "id": 13443,
      "es": "Poción de maná excelente",
      "en": "Superior Mana Potion",
      "q": 1,
      "cat": "potion",
      "ref": 5600,
      "qty": 5
     },
     {
      "id": 6149,
      "es": "Poción de maná superior",
      "en": "Greater Mana Potion",
      "q": 1,
      "cat": "potion",
      "ref": 569,
      "qty": 5
     },
     {
      "id": 20747,
      "es": "Aceite de maná inferior",
      "en": "Lesser Mana Oil",
      "q": 1,
      "cat": "element",
      "ref": 2999,
      "qty": 1
     }
    ]
   },
   {
    "name": {
     "es": "Elixires y comida",
     "en": "Elixirs and food"
    },
    "items": [
     {
      "id": 9179,
      "es": "Elixir de intelecto superior",
      "en": "Elixir of Greater Intellect",
      "q": 1,
      "cat": "potion",
      "ref": 3694,
      "qty": 2
     },
     {
      "id": 13931,
      "es": "Sopa de pargo nocturno",
      "en": "Nightfin Soup",
      "q": 1,
      "cat": "potion",
      "ref": 133,
      "qty": 10
     }
    ]
   },
   {
    "name": {
     "es": "Emergencia",
     "en": "Emergency"
    },
    "items": [
     {
      "id": 3928,
      "es": "Poción de curación excelente",
      "en": "Superior Healing Potion",
      "q": 1,
      "cat": "potion",
      "qty": 5
     },
     {
      "id": 14530,
      "es": "Venda de paño rúnico pesada",
      "en": "Heavy Runecloth Bandage",
      "q": 1,
      "cat": "cloth",
      "ref": 1159,
      "qty": 10
     }
    ]
   }
  ],
  "role": "healer",
  "cheap": true
 },
 {
  "key": "dungeon_tank",
  "kind": "dungeon",
  "name": {
   "es": "Mazmorra: tanque",
   "en": "Dungeon: tank"
  },
  "groups": [
   {
    "name": {
     "es": "Defensa",
     "en": "Defense"
    },
    "items": [
     {
      "id": 13445,
      "es": "Elixir de defensa superior",
      "en": "Elixir of Greater Defense",
      "q": 1,
      "cat": "potion",
      "ref": 1843,
      "qty": 2
     },
     {
      "id": 250334,
      "es": "Elixir de entereza",
      "en": "Elixir of Fortitude",
      "q": 1,
      "cat": "potion",
      "ref": 2865,
      "qty": 2
     }
    ]
   },
   {
    "name": {
     "es": "Comida y piedras",
     "en": "Food and stones"
    },
    "items": [
     {
      "id": 13927,
      "es": "Vigorpez lustroso cocido",
      "en": "Cooked Glossy Mightfish",
      "q": 1,
      "cat": "potion",
      "ref": 261,
      "qty": 10
     },
     {
      "id": 12404,
      "es": "Piedra de afilar densa",
      "en": "Dense Sharpening Stone",
      "q": 1,
      "cat": "metal",
      "ref": 979,
      "qty": 3
     },
     {
      "id": 12643,
      "es": "Piedrafuerte densa",
      "en": "Dense Weightstone",
      "q": 1,
      "cat": "potion",
      "ref": 999,
      "qty": 3
     }
    ]
   },
   {
    "name": {
     "es": "Emergencia",
     "en": "Emergency"
    },
    "items": [
     {
      "id": 3928,
      "es": "Poción de curación excelente",
      "en": "Superior Healing Potion",
      "q": 1,
      "cat": "potion",
      "qty": 5
     },
     {
      "id": 14530,
      "es": "Venda de paño rúnico pesada",
      "en": "Heavy Runecloth Bandage",
      "q": 1,
      "cat": "cloth",
      "ref": 1159,
      "qty": 10
     }
    ]
   }
  ],
  "role": "tank",
  "cheap": true
 },
 {
  "key": "dungeon_caster",
  "kind": "dungeon",
  "name": {
   "es": "Mazmorra: DPS mágico",
   "en": "Dungeon: caster DPS"
  },
  "groups": [
   {
    "name": {
     "es": "Mágico",
     "en": "Casters"
    },
    "items": [
     {
      "id": 9155,
      "es": "Elixir Arcano",
      "en": "Arcane Elixir",
      "q": 1,
      "cat": "potion",
      "ref": 4846,
      "qty": 2
     },
     {
      "id": 20746,
      "es": "Aceite de zahorí inferior",
      "en": "Lesser Wizard Oil",
      "q": 1,
      "cat": "element",
      "ref": 1420,
      "qty": 1
     },
     {
      "id": 13443,
      "es": "Poción de maná excelente",
      "en": "Superior Mana Potion",
      "q": 1,
      "cat": "potion",
      "ref": 5600,
      "qty": 5
     },
     {
      "id": 13931,
      "es": "Sopa de pargo nocturno",
      "en": "Nightfin Soup",
      "q": 1,
      "cat": "potion",
      "ref": 133,
      "qty": 10
     }
    ]
   },
   {
    "name": {
     "es": "Emergencia",
     "en": "Emergency"
    },
    "items": [
     {
      "id": 3928,
      "es": "Poción de curación excelente",
      "en": "Superior Healing Potion",
      "q": 1,
      "cat": "potion",
      "qty": 5
     },
     {
      "id": 14530,
      "es": "Venda de paño rúnico pesada",
      "en": "Heavy Runecloth Bandage",
      "q": 1,
      "cat": "cloth",
      "ref": 1159,
      "qty": 10
     }
    ]
   }
  ],
  "role": "caster",
  "cheap": true
 },
 {
  "key": "dungeon_ranged",
  "kind": "dungeon",
  "name": {
   "es": "Mazmorra: DPS a distancia",
   "en": "Dungeon: ranged DPS"
  },
  "groups": [
   {
    "name": {
     "es": "Físico",
     "en": "Physical"
    },
    "items": [
     {
      "id": 9187,
      "es": "Elixir de agilidad superior",
      "en": "Elixir of Greater Agility",
      "q": 1,
      "cat": "potion",
      "qty": 2
     },
     {
      "id": 13928,
      "es": "Calamar a la parrilla",
      "en": "Grilled Squid",
      "q": 1,
      "cat": "potion",
      "ref": 285,
      "qty": 10
     },
     {
      "id": 18042,
      "es": "Espada con punta de torio",
      "en": "Thorium Headed Arrow",
      "q": 2,
      "qty": 200
     },
     {
      "id": 15997,
      "es": "Proyectiles de torio",
      "en": "Thorium Shells",
      "q": 2,
      "qty": 200
     }
    ]
   },
   {
    "name": {
     "es": "Maná",
     "en": "Mana"
    },
    "items": [
     {
      "id": 6149,
      "es": "Poción de maná superior",
      "en": "Greater Mana Potion",
      "q": 1,
      "cat": "potion",
      "ref": 569,
      "qty": 5
     }
    ]
   },
   {
    "name": {
     "es": "Emergencia",
     "en": "Emergency"
    },
    "items": [
     {
      "id": 3928,
      "es": "Poción de curación excelente",
      "en": "Superior Healing Potion",
      "q": 1,
      "cat": "potion",
      "qty": 5
     },
     {
      "id": 14530,
      "es": "Venda de paño rúnico pesada",
      "en": "Heavy Runecloth Bandage",
      "q": 1,
      "cat": "cloth",
      "ref": 1159,
      "qty": 10
     }
    ]
   }
  ],
  "role": "ranged",
  "cheap": true
 },
 {
  "key": "dungeon_melee",
  "kind": "dungeon",
  "name": {
   "es": "Mazmorra: DPS cuerpo a cuerpo",
   "en": "Dungeon: melee DPS"
  },
  "groups": [
   {
    "name": {
     "es": "Físico",
     "en": "Physical"
    },
    "items": [
     {
      "id": 9187,
      "es": "Elixir de agilidad superior",
      "en": "Elixir of Greater Agility",
      "q": 1,
      "cat": "potion",
      "qty": 2
     },
     {
      "id": 9206,
      "es": "Elixir de fuerza superior",
      "en": "Elixir of Greater Strength",
      "q": 1,
      "cat": "potion",
      "qty": 2
     },
     {
      "id": 20452,
      "es": "Bolas de masa del desierto ahumadas",
      "en": "Smoked Desert Dumplings",
      "q": 1,
      "cat": "potion",
      "ref": 2615,
      "qty": 10
     },
     {
      "id": 12404,
      "es": "Piedra de afilar densa",
      "en": "Dense Sharpening Stone",
      "q": 1,
      "cat": "metal",
      "ref": 979,
      "qty": 3
     },
     {
      "id": 12643,
      "es": "Piedrafuerte densa",
      "en": "Dense Weightstone",
      "q": 1,
      "cat": "potion",
      "ref": 999,
      "qty": 3
     }
    ]
   },
   {
    "name": {
     "es": "Emergencia",
     "en": "Emergency"
    },
    "items": [
     {
      "id": 3928,
      "es": "Poción de curación excelente",
      "en": "Superior Healing Potion",
      "q": 1,
      "cat": "potion",
      "qty": 5
     },
     {
      "id": 14530,
      "es": "Venda de paño rúnico pesada",
      "en": "Heavy Runecloth Bandage",
      "q": 1,
      "cat": "cloth",
      "ref": 1159,
      "qty": 10
     }
    ]
   }
  ],
  "role": "melee",
  "cheap": true
 }
];

// The items of the ready-made lists that the sample does not have. They are kept apart from ITEMS, so the auction page
// (the sample) does not show them; the Lists page finds them by id (the catalogue lookup of the lists). Their reference price, when
// the repo has one, is both the market and the lowest price here: the reference has no lowest price. Without one, the entry has
// no price at all (the lists price only with the chosen house, see ../scripts/lists/ready.ts).
export const READY_ITEMS = new Map<number, Item>();
for (const list of READY_LISTS) {
  for (const group of list.groups) {
    for (const it of group.items) {
      if (!ITEMS.some((x) => x.id === it.id) && !READY_ITEMS.has(it.id))
        READY_ITEMS.set(it.id, {
          id: it.id,
          es: it.es,
          en: it.en,
          q: it.q,
          cat: it.cat,
          ...(it.ref === undefined ? {} : { mkt: it.ref, min: it.ref }),
          vol: 0,
        });
    }
  }
}

// The text the "Copy for Agio" button copies: agio-lists version 1, the format the addon imports as a new list. Every group
// goes in. Optional `qty` (whole integer 2..9999) is written right after `id` only when over 1; the addon reads only `id`
// and ignores `qty`.
// The list and each group also carry `names`, their name in both languages, right after `name` (which is the page's
// language). Only this copy has them: a list the visitor creates, or a ready-made list saved to their own lists, keeps
// only `name` (see saveReady in ../scripts/lists/page.ts).
const validReadyQty = (v: unknown): number | undefined =>
  typeof v === "number" && Number.isInteger(v) && v >= 2 && v <= 9999
    ? v
    : undefined;

export const readyDocument = (list: ReadyList, lang: BaseLang): string =>
  JSON.stringify(
    {
      format: "agio-lists",
      version: 1,
      lists: [
        {
          name: list.name[lang],
          names: { es: list.name.es, en: list.name.en },
          items: [],
          groups: list.groups.map((g) => ({
            name: g.name[lang],
            names: { es: g.name.es, en: g.name.en },
            items: g.items.map((i) => {
              const q = validReadyQty(i.qty);
              return q !== undefined ? { id: i.id, qty: q } : { id: i.id };
            }),
          })),
        },
      ],
    },
    null,
    2,
  );
