import { ASSETS, BOARD } from "./data.ts";

export type PrimitiveKind = "box" | "cylinder" | "cone" | "sphere";
export type ColorRole = "accent" | "paper" | "ink" | "gold" | "green" | "water" | "white";
export type LandmarkPart = {
  kind: PrimitiveKind;
  position: [number, number, number];
  size: number[];
  color: ColorRole;
  rotation?: [number, number, number];
};
export type TileVisualDefinition = {
  motif: string;
  accent: string;
  surface: string;
  motion: "none" | "pulse" | "spin" | "wave";
  parts: LandmarkPart[];
};

const box = (
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  depth: number,
  color: ColorRole,
): LandmarkPart => ({ kind: "box", position: [x, y, z], size: [width, height, depth], color });

const cylinder = (
  x: number,
  y: number,
  z: number,
  radiusTop: number,
  radiusBottom: number,
  height: number,
  color: ColorRole,
): LandmarkPart => ({
  kind: "cylinder",
  position: [x, y, z],
  size: [radiusTop, radiusBottom, height, 12],
  color,
});

const cone = (
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  color: ColorRole,
): LandmarkPart => ({
  kind: "cone",
  position: [x, y, z],
  size: [radius, height, 10],
  color,
});

const sphere = (
  x: number,
  y: number,
  z: number,
  radius: number,
  color: ColorRole,
): LandmarkPart => ({
  kind: "sphere",
  position: [x, y, z],
  size: [radius, 12, 8],
  color,
});

const city = (
  accent: string,
  surface: string,
  parts: LandmarkPart[],
): TileVisualDefinition => ({ motif: "city", accent, surface, motion: "pulse", parts });

const investment = (
  accent: string,
  parts: LandmarkPart[],
  motion: TileVisualDefinition["motion"],
): TileVisualDefinition => ({ motif: "investment", accent, surface: "#3e3b2c", motion, parts });

const visual: Record<string, TileVisualDefinition> = {
  shenyang: city("#d85a53", "#ead8a8", [
    box(0, 0.14, 0, 0.48, 0.14, 0.3, "paper"),
    cone(0, 0.3, 0, 0.38, 0.18, "accent"),
    box(-0.22, 0.22, 0.16, 0.12, 0.26, 0.12, "ink"),
  ]),
  tianjin: city("#d85a53", "#d9dfe1", [
    box(0, 0.13, 0, 0.62, 0.08, 0.12, "ink"),
    box(-0.2, 0.22, 0, 0.08, 0.25, 0.28, "accent"),
    cylinder(0.18, 0.28, 0, 0.2, 0.2, 0.04, "gold"),
  ]),
  beijing: city("#c95048", "#d3292e", [
    box(0, 0.16, 0, 0.52, 0.2, 0.32, "accent"),
    box(0, 0.32, 0, 0.62, 0.09, 0.4, "ink"),
    cone(0, 0.42, 0, 0.32, 0.16, "gold"),
  ]),
  dalian: city("#bd4c46", "#cdd9d7", [
    box(-0.2, 0.18, 0, 0.08, 0.32, 0.08, "ink"),
    box(0.02, 0.31, 0, 0.42, 0.05, 0.06, "accent"),
    box(0.2, 0.2, 0.02, 0.28, 0.08, 0.2, "water"),
  ]),
  guiyang: city("#a87843", "#9eb5a2", [
    box(-0.15, 0.12, 0.08, 0.32, 0.12, 0.2, "green"),
    cone(-0.15, 0.22, 0.08, 0.2, 0.16, "paper"),
    box(0.2, 0.24, -0.08, 0.18, 0.32, 0.16, "accent"),
  ]),
  changsha: city("#b4874b", "#d9b64d", [
    box(0, 0.23, 0, 0.08, 0.42, 0.08, "accent"),
    sphere(0, 0.45, 0, 0.11, "gold"),
    box(0.18, 0.15, 0.08, 0.25, 0.17, 0.22, "paper"),
  ]),
  yinchuan: city("#9f7644", "#d6b75b", [
    cylinder(0, 0.19, 0, 0.1, 0.15, 0.28, "paper"),
    cone(0, 0.4, 0, 0.14, 0.18, "accent"),
    box(-0.22, 0.14, 0, 0.2, 0.16, 0.26, "ink"),
  ]),
  lanzhou: city("#a87645", "#ba7b3d", [
    box(0, 0.13, 0, 0.68, 0.07, 0.12, "water"),
    box(-0.2, 0.24, 0, 0.08, 0.25, 0.3, "paper"),
    box(0.2, 0.24, 0, 0.08, 0.25, 0.3, "paper"),
  ]),
  lasa: city("#a77845", "#c9b57c", [
    box(0, 0.2, 0, 0.58, 0.3, 0.32, "paper"),
    box(0, 0.38, 0, 0.42, 0.12, 0.26, "accent"),
    cone(0, 0.5, 0, 0.2, 0.16, "gold"),
  ]),
  hangzhou: city("#63a260", "#aac89c", [
    box(-0.2, 0.18, 0, 0.34, 0.16, 0.26, "paper"),
    cone(-0.2, 0.29, 0, 0.25, 0.15, "accent"),
    cylinder(0.22, 0.24, 0, 0.05, 0.07, 0.34, "ink"),
  ]),
  nanjing: city("#5b9f5c", "#8eba82", [
    box(-0.22, 0.15, 0, 0.22, 0.2, 0.3, "ink"),
    box(0.16, 0.15, 0, 0.36, 0.2, 0.3, "ink"),
    box(0.02, 0.28, 0.04, 0.08, 0.18, 0.38, "accent"),
  ]),
  suzhou: city("#5f9d59", "#c7b27b", [
    box(0, 0.11, -0.03, 0.62, 0.06, 0.16, "water"),
    cylinder(-0.18, 0.18, 0.02, 0.04, 0.06, 0.22, "paper"),
    cone(-0.18, 0.3, 0.02, 0.18, 0.12, "accent"),
  ]),
  xiamen: city("#5b9d5e", "#75b9bd", [
    cylinder(-0.17, 0.22, 0, 0.06, 0.08, 0.34, "paper"),
    cone(-0.17, 0.42, 0, 0.12, 0.12, "accent"),
    cylinder(0.2, 0.2, 0.05, 0.025, 0.035, 0.32, "green"),
  ]),
  taibei: city("#62965b", "#85b6c2", [
    box(0, 0.13, 0, 0.34, 0.16, 0.28, "paper"),
    cone(0, 0.27, 0, 0.28, 0.13, "accent"),
    cone(0, 0.39, 0, 0.2, 0.13, "gold"),
  ]),
  chongqing: city("#619c9d", "#73908e", [
    box(-0.2, 0.15, 0.1, 0.22, 0.2, 0.2, "accent"),
    box(0.1, 0.23, -0.02, 0.2, 0.36, 0.18, "ink"),
    box(0.3, 0.13, 0.15, 0.18, 0.16, 0.18, "paper"),
  ]),
  chengdu: city("#639d70", "#b7aa79", [
    cylinder(-0.16, 0.25, 0, 0.03, 0.05, 0.36, "green"),
    cylinder(-0.06, 0.28, 0, 0.03, 0.05, 0.42, "green"),
    box(0.16, 0.17, 0, 0.3, 0.2, 0.25, "paper"),
    cone(0.16, 0.3, 0, 0.23, 0.13, "accent"),
  ]),
  shenzhen: city("#557fd4", "#7388c2", [
    box(-0.18, 0.28, 0, 0.15, 0.48, 0.15, "paper"),
    box(0.08, 0.36, 0, 0.15, 0.64, 0.15, "accent"),
    box(0.29, 0.2, 0, 0.12, 0.32, 0.12, "ink"),
  ]),
  guangzhou: city("#547fce", "#7387c0", [
    cylinder(0, 0.3, 0, 0.025, 0.11, 0.56, "paper"),
    box(0.27, 0.18, 0, 0.17, 0.28, 0.17, "accent"),
    box(-0.25, 0.14, 0, 0.16, 0.2, 0.16, "ink"),
  ]),
  sanya: city("#557fce", "#80b9ba", [
    cylinder(-0.22, 0.22, 0, 0.025, 0.04, 0.36, "green"),
    sphere(-0.22, 0.4, 0, 0.15, "green"),
    cylinder(0.18, 0.17, 0, 0.035, 0.055, 0.3, "green"),
    sphere(0.18, 0.32, 0, 0.12, "accent"),
  ]),
  hongkong: city("#a367bd", "#866a98", [
    box(-0.22, 0.24, 0, 0.14, 0.4, 0.14, "paper"),
    box(0, 0.31, 0, 0.14, 0.54, 0.14, "accent"),
    box(0.22, 0.19, 0, 0.14, 0.3, 0.14, "ink"),
    box(0.02, 0.09, 0.28, 0.46, 0.05, 0.12, "water"),
  ]),
  macau: city("#a066bc", "#bd915e", [
    box(-0.18, 0.17, 0, 0.16, 0.24, 0.16, "paper"),
    box(0.18, 0.17, 0, 0.16, 0.24, 0.16, "paper"),
    box(0, 0.34, 0, 0.44, 0.1, 0.14, "accent"),
  ]),
  shanghai: city("#9b64b7", "#b385b0", [
    cylinder(-0.18, 0.3, 0, 0.06, 0.11, 0.52, "paper"),
    box(0.04, 0.4, 0, 0.18, 0.68, 0.18, "accent"),
    cylinder(0.28, 0.24, 0, 0.04, 0.08, 0.4, "gold"),
    box(0.02, 0.08, 0.3, 0.58, 0.05, 0.12, "water"),
  ]),
  diaoyu: city("#9d62b7", "#80a1ba", [
    sphere(0, 0.12, 0, 0.25, "green"),
    cylinder(-0.06, 0.27, 0, 0.05, 0.08, 0.3, "paper"),
    cone(-0.06, 0.46, 0, 0.11, 0.12, "accent"),
  ]),
  nuclear: investment("#d0a43b", [
    cylinder(-0.2, 0.2, 0, 0.13, 0.2, 0.32, "paper"),
    cylinder(0.08, 0.2, 0, 0.13, 0.2, 0.32, "paper"),
    sphere(0.3, 0.16, 0, 0.1, "gold"),
    box(0.3, 0.08, 0, 0.18, 0.16, 0.18, "ink"),
  ], "pulse"),
  construction: investment("#d0a43b", [
    box(-0.2, 0.25, 0, 0.07, 0.48, 0.07, "accent"),
    box(0.02, 0.44, 0, 0.48, 0.06, 0.06, "accent"),
    box(0.19, 0.33, 0, 0.025, 0.26, 0.025, "paper"),
    box(-0.18, 0.1, 0.2, 0.38, 0.12, 0.18, "ink"),
  ], "spin"),
  "continental-transport": investment("#d0a43b", [
    box(0, 0.09, 0, 0.7, 0.05, 0.14, "ink"),
    box(-0.12, 0.19, 0, 0.46, 0.16, 0.2, "paper"),
    cylinder(-0.28, 0.12, 0.1, 0.06, 0.06, 0.05, "accent"),
    cylinder(0.05, 0.12, 0.1, 0.06, 0.06, 0.05, "accent"),
  ], "wave"),
  television: investment("#d0a43b", [
    box(0, 0.26, 0, 0.1, 0.48, 0.1, "ink"),
    cone(0, 0.52, 0, 0.13, 0.12, "accent"),
    cylinder(0, 0.34, 0, 0.25, 0.25, 0.025, "gold"),
  ], "pulse"),
  "aviation-transport": investment("#d0a43b", [
    box(0, 0.12, 0, 0.7, 0.05, 0.16, "ink"),
    box(0, 0.34, 0, 0.36, 0.07, 0.14, "paper"),
    box(0.06, 0.34, 0, 0.16, 0.04, 0.5, "accent"),
    box(-0.12, 0.42, 0, 0.1, 0.2, 0.08, "accent"),
  ], "wave"),
  wastewater: investment("#d0a43b", [
    cylinder(0, 0.14, 0, 0.29, 0.29, 0.12, "paper"),
    cylinder(0, 0.205, 0, 0.22, 0.22, 0.025, "water"),
    box(0.3, 0.16, 0.18, 0.13, 0.2, 0.13, "ink"),
  ], "spin"),
  "ocean-transport": investment("#d0a43b", [
    box(0, 0.11, 0, 0.58, 0.11, 0.24, "ink"),
    box(-0.12, 0.25, 0, 0.22, 0.2, 0.2, "paper"),
    box(0.13, 0.24, 0, 0.2, 0.18, 0.2, "accent"),
    sphere(0, 0.04, 0.25, 0.06, "water"),
  ], "wave"),
  start: investment("#d7bb54", [
    box(-0.25, 0.2, 0, 0.08, 0.35, 0.08, "gold"),
    box(0.25, 0.2, 0, 0.08, 0.35, 0.08, "gold"),
    box(0, 0.39, 0, 0.58, 0.08, 0.08, "accent"),
    cone(0.18, 0.3, 0, 0.1, 0.18, "paper"),
  ], "pulse"),
  "news-south": investment("#db4545", [
    box(0, 0.17, 0, 0.46, 0.25, 0.34, "paper"),
    box(0, 0.32, 0, 0.52, 0.07, 0.39, "accent"),
    box(0, 0.12, 0.2, 0.28, 0.12, 0.05, "ink"),
  ], "pulse"),
  "news-north": investment("#db4545", [
    cylinder(0, 0.2, 0, 0.06, 0.08, 0.35, "ink"),
    box(0.14, 0.31, 0, 0.32, 0.18, 0.07, "accent"),
    box(-0.12, 0.13, 0.16, 0.38, 0.1, 0.22, "paper"),
  ], "pulse"),
  "chance-west": investment("#d8ba31", [
    cylinder(0, 0.18, 0, 0.23, 0.23, 0.06, "accent"),
    cone(0, 0.35, 0, 0.19, 0.25, "gold"),
    sphere(0, 0.5, 0, 0.1, "paper"),
  ], "spin"),
  "chance-east": investment("#d8ba31", [
    box(0, 0.18, 0, 0.42, 0.3, 0.3, "gold"),
    sphere(0, 0.36, 0, 0.12, "paper"),
    cone(0.2, 0.34, 0.12, 0.1, 0.2, "accent"),
  ], "spin"),
  tax: investment("#caad3e", [
    box(0, 0.18, 0, 0.54, 0.28, 0.34, "paper"),
    cone(0, 0.38, 0, 0.36, 0.17, "ink"),
    cylinder(-0.18, 0.26, 0.19, 0.035, 0.035, 0.22, "paper"),
    cylinder(0.18, 0.26, 0.19, 0.035, 0.035, 0.22, "paper"),
  ], "pulse"),
  prison: investment("#bdae90", [
    ...[-0.24, -0.08, 0.08, 0.24].map((x) =>
      cylinder(x, 0.25, 0, 0.025, 0.025, 0.45, "ink")),
    box(0, 0.43, 0, 0.62, 0.05, 0.06, "ink"),
    box(0, 0.08, 0, 0.62, 0.06, 0.06, "ink"),
  ], "pulse"),
  "go-to-prison": investment("#bdae90", [
    box(0, 0.18, 0, 0.46, 0.28, 0.3, "ink"),
    sphere(-0.14, 0.35, 0, 0.05, "accent"),
    sphere(0.14, 0.35, 0, 0.05, "accent"),
    box(0, 0.12, 0.2, 0.3, 0.09, 0.05, "paper"),
  ], "pulse"),
  park: investment("#75a75e", [
    ...[-0.24, 0, 0.24].map((x) =>
      cylinder(x, 0.19, 0.08, 0.03, 0.045, 0.3, "ink")),
    ...[-0.24, 0, 0.24].map((x) =>
      sphere(x, 0.39, 0.08, 0.14, "green")),
    cylinder(0.12, 0.11, -0.23, 0.18, 0.2, 0.05, "water"),
  ], "wave"),
  "investment-reward": investment("#d7b943", [
    cylinder(0, 0.1, 0, 0.31, 0.34, 0.1, "ink"),
    cylinder(0, 0.2, 0, 0.24, 0.27, 0.1, "gold"),
    cylinder(0, 0.31, 0, 0.17, 0.2, 0.1, "paper"),
    sphere(0, 0.48, 0, 0.12, "gold"),
  ], "pulse"),
};

export const TILE_VISUALS = Object.fromEntries(
  BOARD.map((tile) => {
    const definition = visual[tile.id];
    if (!definition) throw new Error(`Missing 3D tile visual for ${tile.id}`);
    const assetAccent = tile.assetId ? ASSETS[tile.assetId]?.color : undefined;
    return [
      tile.id,
      {
        ...definition,
        accent: assetAccent ?? definition.accent,
      },
    ];
  }),
) as Record<string, TileVisualDefinition>;
