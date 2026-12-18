/**
 * Transcribed from the supplied physical game cards and board.
 * Coordinates are normalized to the full, unrotated board-map.webp image.
 * See DATA_NOTES.md for source gaps and interpretations that need confirmation.
 */
export type AssetDefinition = {
  id: string;
  name: string;
  kind: "property" | "investment";
  price: number;
  /** Property rent for vacant land, level 1, level 2 and level 3 respectively. */
  rents: [number, number, number, number];
  upgradeCost: number;
  /** Null means unknown or unavailable; investment projects cannot be mortgaged. */
  mortgage: number | null;
  image: string;
  tileImage: string;
  color: string;
  description?: string;
};

export type TileType =
  | "start"
  | "property"
  | "investment"
  | "chance"
  | "news"
  | "tax"
  | "prison"
  | "go-to-prison"
  | "park"
  | "reward";

export type BoardTile = {
  id: string;
  name: string;
  type: TileType;
  assetId?: string;
  x: number;
  y: number;
};

const COLORS = {
  red: "#dc5653",
  brown: "#b68650",
  green: "#72a956",
  charcoal: "#68a2a2",
  blue: "#4f82db",
  purple: "#a566c6",
  investment: "#d4a84e",
};

function property(
  id: string,
  name: string,
  price: number,
  rents: AssetDefinition["rents"],
  upgradeCost: number,
  mortgage: number | null,
  color: string,
): AssetDefinition {
  return {
    id,
    name,
    kind: "property",
    price,
    rents,
    upgradeCost,
    mortgage,
    image: `/game/properties/property-${id}.webp`,
    tileImage: `/game/tile-cards/property-${id}.webp`,
    color,
  };
}

function investment(
  id: string,
  name: string,
  price: number,
  description: string,
): AssetDefinition {
  return {
    id,
    name,
    kind: "investment",
    price,
    // These cards use individual effect formulas, not property level rents.
    // Zero is deliberately not an implementation of their payment effects.
    rents: [0, 0, 0, 0],
    upgradeCost: 0,
    mortgage: null,
    image: `/game/investments/investment-${id}.webp`,
    tileImage: `/game/tile-cards/investment-${id}.webp`,
    color: COLORS.investment,
    description,
  };
}

export const ASSETS: Record<string, AssetDefinition> = {
  shenyang: property("shenyang", "沈阳", 2400, [200, 1200, 3000, 6500], 1000, 1200, COLORS.red),
  tianjin: property("tianjin", "天津", 2600, [200, 1000, 3500, 7000], 1000, 1300, COLORS.red),
  beijing: property("beijing", "北京", 2300, [200, 1100, 3000, 6500], 1000, 1100, COLORS.red),
  dalian: property("dalian", "大连", 1200, [100, 600, 1500, 3500], 500, 600, COLORS.red),
  guiyang: property("guiyang", "贵阳", 1000, [100, 500, 1500, 3000], 500, 500, COLORS.brown),
  changsha: property("changsha", "长沙", 1500, [100, 700, 1500, 3500], 500, 700, COLORS.brown),
  yinchuan: property("yinchuan", "银川", 1800, [100, 700, 2000, 4000], 500, 900, COLORS.brown),
  lanzhou: property("lanzhou", "兰州", 2400, [200, 1200, 3000, 6500], 1000, 1200, COLORS.brown),
  lasa: property("lasa", "拉萨", 2000, [200, 1100, 2500, 6000], 1000, 1000, COLORS.brown),
  hangzhou: property("hangzhou", "杭州", 2200, [200, 1100, 2500, 6500], 1000, 1100, COLORS.green),
  nanjing: property("nanjing", "南京", 3800, [300, 1500, 5000, 11500], 1500, 1900, COLORS.green),
  suzhou: property("suzhou", "苏州", 3500, [300, 1400, 5000, 11000], 1500, 1700, COLORS.green),
  xiamen: property("xiamen", "厦门", 4000, [400, 1800, 6000, 14000], 2000, 2000, COLORS.green),
  taibei: property("taibei", "台北", 4000, [400, 1800, 6000, 14000], 2000, 2000, COLORS.green),
  chongqing: property("chongqing", "重庆", 3000, [300, 1300, 4500, 9000], 1500, 1500, COLORS.charcoal),
  chengdu: property("chengdu", "成都", 3300, [300, 1400, 3000, 11000], 1500, 1600, COLORS.charcoal),
  shenzhen: property("shenzhen", "深圳", 3100, [300, 1300, 4500, 10500], 1500, 1500, COLORS.blue),
  // Guangzhou has no corresponding mortgage face in the supplied PDF.
  guangzhou: property("guangzhou", "广州", 4400, [400, 1800, 6500, 14500], 2000, null, COLORS.blue),
  sanya: property("sanya", "三亚", 4400, [400, 1800, 6500, 14500], 2000, 2200, COLORS.blue),
  hongkong: property("hongkong", "香港", 4800, [400, 1900, 7000, 15000], 2000, 2400, COLORS.purple),
  macau: property("macau", "澳门", 5000, [500, 2200, 7500, 17500], 2500, 2500, COLORS.purple),
  shanghai: property("shanghai", "上海", 5100, [500, 2200, 8000, 17500], 2500, 2500, COLORS.purple),
  diaoyu: property("diaoyu", "钓鱼岛", 5500, [500, 2300, 8000, 18000], 2500, 2700, COLORS.purple),
  nuclear: investment(
    "nuclear", "核能发电站", 3500,
    "收取500元，若对方拥有2级/3级地产，额外收取500/1000元。",
  ),
  construction: investment(
    "construction", "建筑公司", 4000,
    "拥有建筑公司时，自己的地产从空地升至1级无须支付费用。",
  ),
  "continental-transport": investment(
    "continental-transport", "大陆运输", 3000,
    "当你拥有1/2/3项运输项目时，向到达者收取500/1000/2000元。",
  ),
  television: investment(
    "television", "电视台", 3500,
    "当任何玩家到达新闻格时，电视台所有者获得200元奖励。",
  ),
  "aviation-transport": investment(
    "aviation-transport", "航空运输", 3000,
    "当你拥有1/2/3项运输项目时，向到达者收取500/1000/2000元。",
  ),
  wastewater: investment(
    "wastewater", "污水处理厂", 3500,
    "收取500元。此外，对方每拥有5块地产，额外收取500元。",
  ),
  "ocean-transport": investment(
    "ocean-transport", "大洋运输", 3000,
    "当你拥有1/2/3项运输项目时，向到达者收取500/1000/2000元。",
  ),
};

function assetTile(id: string, x: number, y: number): BoardTile {
  const asset = ASSETS[id];
  return { id, name: asset.name, type: asset.kind, assetId: id, x, y };
}

/**
 * Forty consecutive spaces, following the left-pointing arrow at Start.
 * The original board has four inward bends; do not replace this with an outer rectangle.
 */
export const BOARD: BoardTile[] = [
  { id: "start", name: "起点", type: "start", x: 0.924, y: 0.903 },
  assetTile("shenyang", 0.827, 0.903),
  assetTile("tianjin", 0.743, 0.903),
  assetTile("nuclear", 0.645, 0.903),
  assetTile("beijing", 0.645, 0.775),
  { id: "news-south", name: "新闻", type: "news", x: 0.645, y: 0.646 },
  assetTile("dalian", 0.546, 0.646),
  assetTile("guiyang", 0.462, 0.646),
  assetTile("construction", 0.363, 0.646),
  assetTile("changsha", 0.363, 0.775),
  { id: "go-to-prison", name: "入狱", type: "go-to-prison", x: 0.363, y: 0.903 },
  assetTile("yinchuan", 0.265, 0.903),
  assetTile("lanzhou", 0.180, 0.903),
  assetTile("continental-transport", 0.085, 0.903),
  assetTile("lasa", 0.085, 0.775),
  { id: "chance-west", name: "运气", type: "chance", x: 0.085, y: 0.662 },
  assetTile("hangzhou", 0.085, 0.552),
  assetTile("television", 0.085, 0.441),
  assetTile("nanjing", 0.085, 0.330),
  assetTile("suzhou", 0.085, 0.220),
  { id: "investment-reward", name: "证券中心", type: "reward", x: 0.085, y: 0.090 },
  assetTile("xiamen", 0.180, 0.090),
  assetTile("taibei", 0.265, 0.090),
  { id: "prison", name: "监狱", type: "prison", x: 0.363, y: 0.090 },
  assetTile("aviation-transport", 0.363, 0.220),
  { id: "news-north", name: "新闻", type: "news", x: 0.363, y: 0.348 },
  assetTile("chongqing", 0.462, 0.348),
  assetTile("chengdu", 0.546, 0.348),
  { id: "park", name: "公园", type: "park", x: 0.645, y: 0.348 },
  assetTile("shenzhen", 0.645, 0.220),
  assetTile("wastewater", 0.645, 0.090),
  assetTile("guangzhou", 0.743, 0.090),
  assetTile("sanya", 0.827, 0.090),
  assetTile("ocean-transport", 0.924, 0.090),
  assetTile("hongkong", 0.924, 0.220),
  { id: "chance-east", name: "运气", type: "chance", x: 0.924, y: 0.330 },
  assetTile("macau", 0.924, 0.441),
  { id: "tax", name: "税务中心", type: "tax", x: 0.924, y: 0.552 },
  assetTile("shanghai", 0.924, 0.662),
  assetTile("diaoyu", 0.924, 0.775),
];
