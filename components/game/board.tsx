"use client";

/* eslint-disable react-hooks/immutability -- Three.js camera and texture state are imperative objects. */
import {
  Component,
  Suspense,
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { isTileTap } from "@/lib/game/inspection";
import { loadBoardImage } from "@/lib/game/board-images";
import { ASSETS, BOARD } from "@/lib/game/data";
import { EVENT_DECKS } from "@/lib/game/event-cards";
import {
  TILE_VISUALS,
} from "@/lib/game/board-visuals";
import type { ArrivalEvent, GameState } from "@/lib/game/engine";
import { artworkUV, tileArtwork, tileOwnership, PAWN_BODY_SCALE, BUILDING_PARCEL, pawnSquash, DICE_POINTS, DICE_FACE_VALUES } from "@/lib/game/presentation";
import { boardHealthAt,boardPixelRatio,boardTexturePath,COMPACT_BOARD_WIDTH,GAME_BUILD,type BoardDiagnostics,type BoardPhase } from "@/lib/game/board-health";
import { pawnMotionPoint, diceRollPose, diceStageProgress, DICE_ANGLES, DICE_TIMINGS, type DiceMode, type DicePresentation } from "@/lib/game/motion";
import { ONLINE_HOP_MS, ONLINE_STEP_MS, onlineDiceHandoffMs, onlineDiceMode, onlinePawnStep, type RollPlayback } from "@/lib/multiplayer/timing";

type Props = {
  game: GameState;
  animatedPosition: number | null;
  rollPlayback?: RollPlayback;
  rollPending?: boolean;
  rollWaiting?: boolean;
  onSelect: (index: number) => void;
  inspectionIndex?: number | null;
  onInspectionAnchor?: (x: number, y: number) => void;
  overhead: boolean;
  zoom: number;
  lowPower: boolean;
  autoFocus: boolean;
  speed: 1 | 2;
  diceMode: DiceMode;
  diceValue: number;
  dicePresentation: DicePresentation | null;
  reducedMotion: boolean;
  renderAttempt?: number;
  onDiagnosticsChange?: (diagnostics:BoardDiagnostics)=>void;
};

const WIDTH = 14;
const DEPTH = 10.5;
const WHITE = new THREE.Color(0xffffff);
const PAWN_OFFSETS = [[-0.14, -0.12], [0.16, -0.12], [-0.14, 0.16], [0.16, 0.16]];
const location = (index: number): [number, number] => [
  (BOARD[index].x - 0.5) * WIDTH,
  (BOARD[index].y - 0.5) * DEPTH,
];

// Four edges share one draw call, leaving more GPU time for crisp mobile rendering.
const TILE_BORDER_GEOMETRY = (() => {
  const edges = [
    new THREE.BoxGeometry(1.05, 0.055, 0.06).translate(0, 0.06, 0.51),
    new THREE.BoxGeometry(1.05, 0.055, 0.06).translate(0, 0.06, -0.51),
    new THREE.BoxGeometry(0.06, 0.055, 1.05).translate(0.51, 0.06, 0),
    new THREE.BoxGeometry(0.06, 0.055, 1.05).translate(-0.51, 0.06, 0),
  ];
  const geometry = mergeGeometries(edges);
  edges.forEach((edge) => edge.dispose());
  return geometry;
})();

function makeTileLabel(tileIndex: number, border: string, status: string, owned: boolean, compact: boolean) {
  const tile = BOARD[tileIndex];
  const asset = tile.assetId ? ASSETS[tile.assetId] : undefined;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = compact ? 184 : 160;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff7dd";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = border;
  context.fillRect(0, 0, canvas.width, 10);
  context.textBaseline = "middle";
  context.textAlign = "center";
  context.fillStyle = "#262d36";
  const titleSize = Math.min(compact ? 154 : 106, Math.floor(475 / tile.name.length));
  context.font = `900 ${titleSize}px "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif`;
  context.fillText(tile.name, 256, compact ? 99 : 66, 475);
  if (!compact) {
    context.font = '700 36px "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif';
    context.fillStyle = owned ? "#293c36" : "#525c58";
    const detail = asset ? `${status}  ¥${asset.price}` : tile.type === "news" ? "抽取新闻卡" : tile.type === "chance" ? "抽取运气卡" : "";
    context.fillText(detail, 256, 133, 485);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

class BoardTextureLoader extends THREE.Loader<THREE.Texture> {
  load(path: string, onLoad: (texture: THREE.Texture) => void, _onProgress?: (event: ProgressEvent) => void, onError?: (error: unknown) => void) {
    void loadBoardImage(path).then(image => {
      const texture = new THREE.Texture(image);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.needsUpdate = true;
      onLoad(texture);
    }, onError);
  }
}

function useBoardTexture(path: string, attempt?: number) {
  const texture = useLoader(BoardTextureLoader, boardTexturePath(path, attempt));
  const renderer = useThree((state) => state.gl);
  useLayoutEffect(() => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
    texture.needsUpdate = true;
  }, [texture, renderer]);
  return texture;
}

function mergeParts(parts: THREE.BufferGeometry[]) {
  const geometry = mergeGeometries(parts);
  parts.forEach(part => part.dispose());
  return geometry;
}

function StaticTiles({ texture }: { texture: THREE.Texture }) {
  const artwork = useMemo(() => mergeParts(BOARD.map((_, index) => {
    const plane = new THREE.PlaneGeometry(0.98, 0.98);
    const uv = plane.getAttribute("uv");
    const region = tileArtwork(index);
    for (let i = 0; i < uv.count; i++) {
      const [u, v] = artworkUV(region, uv.getX(i), uv.getY(i));
      uv.setXY(i, u, v);
    }
    const [x, z] = location(index);
    return plane.rotateX(-Math.PI / 2).translate(x, 0.043, z);
  })), []);
  const bases = useMemo(() => mergeParts(BOARD.map((_, index) => {
    const [x, z] = location(index);
    return new THREE.BoxGeometry(1.08, 0.1, 1.08).translate(x, -0.02, z);
  })), []);
  useEffect(() => () => { artwork.dispose(); bases.dispose(); }, [artwork, bases]);
  return <>
    <mesh geometry={bases} receiveShadow><meshStandardMaterial color="#eee5d0" roughness={0.9} /></mesh>
    <mesh geometry={artwork}>
      <meshBasicMaterial map={texture} toneMapped={false} />
    </mesh>
  </>;
}

const FLOOR_WINDOWS = (() => {
  const panes: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) for (const offset of [-0.042, 0.042]) {
    panes.push(new THREE.BoxGeometry(0.031, 0.062, 0.004).translate(offset, 0.112, side * 0.082));
    panes.push(new THREE.BoxGeometry(0.004, 0.062, 0.031).translate(side * 0.082, 0.112, offset));
  }
  const geometry = mergeGeometries(panes);
  panes.forEach((pane) => pane.dispose());
  return geometry;
})();

function BuildingFloor({ index, color, mortgaged }: { index: number; color: string; mortgaged: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({gl, invalidate}, delta) => {
    if (!ref.current || ref.current.scale.y === 1) return;
    const y = THREE.MathUtils.damp(ref.current.scale.y, 1, 12, Math.min(delta, .05));
    ref.current.scale.y = y > .999 ? 1 : y;
    gl.shadowMap.needsUpdate = true;
    if (ref.current.scale.y !== 1) invalidate();
  });
  return (
    <group ref={ref} position={[0, 0.075 + index * 0.22, 0]} scale={[1, 0.001, 1]}>
      <mesh castShadow position={[0, 0.105, 0]}><boxGeometry args={[0.16, 0.21, 0.16]} /><meshStandardMaterial color={mortgaged ? "#a7aaa5" : "#fff3d2"} roughness={0.64} /></mesh>
      <mesh position={[0, 0.205, 0]}><boxGeometry args={[0.19, 0.025, 0.19]} /><meshStandardMaterial color={color} roughness={0.5} /></mesh>
      <mesh><primitive attach="geometry" object={FLOOR_WINDOWS} /><meshBasicMaterial color={mortgaged ? "#697b80" : "#4f849b"} /></mesh>
    </group>
  );
}

function PropertyBuilding({ level, color, mortgaged }: { level: number; color: string; mortgaged: boolean }) {
  const roof = useRef<THREE.Mesh>(null);
  useFrame(({gl, invalidate}, delta) => {
    const target = 0.11 + level * 0.22;
    if (!roof.current || roof.current.position.y === target) return;
    const y = THREE.MathUtils.damp(roof.current.position.y, target, 12, Math.min(delta, .05));
    roof.current.position.y = Math.abs(y - target) < .001 ? target : y;
    gl.shadowMap.needsUpdate = true;
    if (roof.current.position.y !== target) invalidate();
  });
  return (
    <group position={[BUILDING_PARCEL.x, 0.045, BUILDING_PARCEL.z]} scale={[1.15, 1.4, 1.15]}>
      <mesh receiveShadow position={[0, 0.025, 0]}><boxGeometry args={[0.22, 0.05, 0.22]} /><meshStandardMaterial color={color} roughness={0.65} /></mesh>
      {Array.from({ length: level }, (_, index) => <BuildingFloor key={index} index={index} color={color} mortgaged={mortgaged} />)}
      {level > 0 && <mesh ref={roof} castShadow position={[0, 0.11, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[0.14, 0.1, 4]} /><meshStandardMaterial color={mortgaged ? "#8b918a" : color} roughness={0.45} /></mesh>}
    </group>
  );
}

const TileBlock = memo(function TileBlock({ tileIndex, ownerId, ownerColor, border, status, level, mortgaged, onSelect, onHover, compactLabel }: {
  tileIndex: number; ownerId?: string; ownerColor?: string; border: string; status: string; level: number; mortgaged: boolean;
  onSelect: (index: number) => void; onHover: (index: number | null) => void; compactLabel: boolean;
}) {
  const tile = BOARD[tileIndex];
  const [x, z] = location(tileIndex);
  const owned = Boolean(ownerColor);
  const label = useMemo(() => makeTileLabel(tileIndex, border, status, owned, compactLabel), [tileIndex, border, status, owned, compactLabel]);
  useEffect(() => () => label.dispose(), [label]);
  const borderMaterial = useRef<THREE.MeshBasicMaterial>(null);
  const lastOwner = useRef(ownerId);
  const purchaseAt = useRef(-10_000);
  const baseColor = useMemo(() => new THREE.Color(border), [border]);
  const invalidate = useThree(state => state.invalidate);
  useLayoutEffect(() => {
    if (ownerId && lastOwner.current !== ownerId) {
      purchaseAt.current = performance.now();
      invalidate();
    }
    lastOwner.current = ownerId;
  }, [ownerId, invalidate]);
  useFrame(({invalidate}) => {
    if (!borderMaterial.current) return;
    const elapsed = (performance.now() - purchaseAt.current) / 1000;
    borderMaterial.current.color.copy(baseColor);
    if (elapsed < 0.7) {
      borderMaterial.current.color.lerp(WHITE, Math.sin(elapsed / 0.7 * Math.PI) * 0.5);
      invalidate();
    }
  });
  const press = useRef<{x:number;y:number}|null>(null);
  return (
    <group position={[x, 0, z]}
      onPointerDown={e=>{press.current={x:e.clientX,y:e.clientY};}}
      onPointerCancel={()=>{press.current=null;}}
      onClick={e=>{e.stopPropagation();const start=press.current;press.current=null;if(isTileTap(start,e.clientX,e.clientY))onSelect(tileIndex);}}
      onPointerOver={()=>{document.body.style.cursor="pointer";onHover(tileIndex);}}
      onPointerOut={()=>{document.body.style.cursor="";onHover(null);}}>
      <mesh><primitive object={TILE_BORDER_GEOMETRY} attach="geometry" /><meshBasicMaterial ref={borderMaterial} color={border} toneMapped={false} /></mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, compactLabel ? 0.32 : 0.355]}>
        <planeGeometry args={[0.94, compactLabel ? 0.34 : 0.28]} />
        <meshBasicMaterial map={label} toneMapped={false} />
      </mesh>
      {ownerColor && tile.assetId && ASSETS[tile.assetId].kind === "property" && <PropertyBuilding level={level} color={ownerColor} mortgaged={mortgaged} />}
      {mortgaged && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.055, -0.37]}><planeGeometry args={[0.55, 0.12]} /><meshBasicMaterial color="#a56a49" transparent opacity={0.75} /></mesh>}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.052, 0]}>
        <planeGeometry args={[1.08, 1.08]} /><meshBasicMaterial visible={false} />
      </mesh>
    </group>
  );
});

function ArrivalLight({ game }: { game: GameState }) {
  const arrival = game.lastArrival;
  const tile = BOARD[arrival?.tileIndex ?? 0];
  const [x, z] = location(arrival?.tileIndex ?? 0);
  const holding = tile.assetId ? game.holdings[tile.assetId] : undefined;
  const owner = holding ? game.players.find((player) => player.id === holding.ownerId) : undefined;
  const active = arrival?.playerId === game.players[game.currentPlayerIndex]?.id;
  // Keep the light count constant so arrival never recompiles every lit material.
  return (
    <pointLight
      position={[x, 0.55, z]}
      color={owner?.color ?? TILE_VISUALS[tile.id].accent}
      intensity={active ? 1.6 : 0}
      distance={1.5}
    />
  );
}

function Roads() {
  const geometry = useMemo(() => mergeParts(BOARD.map((_, from) => {
    const [x1, z1] = location(from);
    const [x2, z2] = location((from + 1) % BOARD.length);
    const dx = x2 - x1, dz = z2 - z1;
    const length = Math.hypot(dx, dz);
    return new THREE.BoxGeometry(0.12, 0.035, Math.max(0.2, length - 0.82))
      .rotateY(Math.atan2(dx, dz)).translate((x1 + x2) / 2, -0.13, (z1 + z2) / 2);
  })), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <mesh geometry={geometry}><meshStandardMaterial color="#a99770" roughness={0.95} /></mesh>;
}

function BoardPaper({attempt}:{attempt:number}) {
  const texture = useBoardTexture("/game/board-paper.webp", attempt);
  return <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.012, 0]} receiveShadow><planeGeometry args={[13.95, 10.45]} /><meshBasicMaterial map={texture} toneMapped={false} /></mesh>;
}
function BoardFoundation({attempt}:{attempt:number}) {
  return <>
    <mesh position={[0, -0.22, 0]} receiveShadow><boxGeometry args={[14.3, 0.4, 10.8]} /><meshStandardMaterial color="#edc7a4" roughness={0.9} /></mesh>
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.018, 0]}><planeGeometry args={[13.95, 10.45]} /><meshBasicMaterial color="#f7f2e0" /></mesh>
    <SceneBoundary fallback={null}><Suspense fallback={null}><BoardPaper attempt={attempt} /></Suspense></SceneBoundary>
    <Roads />
  </>;
}

function BoardScenery() {
  const [lightWalls, darkWalls, roofs, windows] = useMemo(() => {
    const towers = [{x:-0.78,z:-3.35,h:0.65},{x:-0.24,z:-3.65,h:1},{x:0.3,z:-3.4,h:1.25},{x:0.82,z:-3.5,h:0.85}];
    const walls = towers.map(({x,z,h}) => new THREE.BoxGeometry(0.32,h,0.38).translate(x,h/2,z));
    return [mergeParts([walls[0],walls[2]]), mergeParts([walls[1],walls[3]]),
      mergeParts(towers.map(({x,z,h}) => new THREE.BoxGeometry(0.35,0.035,0.41).translate(x,h+0.015,z))),
      mergeParts(towers.flatMap(({x,z,h}) => Array.from({length:Math.round(h/0.15)}, (_,floor) =>
        new THREE.BoxGeometry(0.24,0.035,0.005).translate(x,0.09+floor*0.15,z+0.192))))];
  }, []);
  useEffect(() => () => [lightWalls, darkWalls, roofs, windows].forEach(geometry => geometry.dispose()), [lightWalls, darkWalls, roofs, windows]);
  return <group>
    <mesh geometry={lightWalls}><meshStandardMaterial color="#b4bdb8" roughness={0.72}/></mesh>
    <mesh geometry={darkWalls}><meshStandardMaterial color="#71838b" roughness={0.72}/></mesh>
    <mesh geometry={roofs}><meshStandardMaterial color="#c9af78" metalness={0.35} roughness={0.5}/></mesh>
    <mesh geometry={windows}><meshBasicMaterial color="#e8dab6"/></mesh>
    <group position={[0,0,3.75]}>
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,0.005,0]}><circleGeometry args={[0.67,40]}/><meshBasicMaterial color="#d6cab0"/></mesh>
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,0.014,0]}><ringGeometry args={[0.43,0.49,40]}/><meshBasicMaterial color="#bfa269"/></mesh>
      <mesh position={[0,0.06,0]}><cylinderGeometry args={[0.29,0.33,0.12,32]}/><meshStandardMaterial color="#b9c9ca" roughness={0.4}/></mesh>
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,0.125,0]}><circleGeometry args={[0.26,32]}/><meshBasicMaterial color="#84aeb4"/></mesh>
    </group>
  </group>;
}

function CardDeck({
  deck,
  texture,
  active,
}: {
  deck: keyof typeof EVENT_DECKS;
  texture: THREE.Texture;
  active: boolean;
}) {
  const definition = EVENT_DECKS[deck];
  const [x, z] = [(definition.x - 0.5) * WIDTH, (definition.y - 0.5) * DEPTH];
  const label = useMemo(() => { const canvas=document.createElement("canvas");canvas.width=512;canvas.height=96;const ctx=canvas.getContext("2d")!;ctx.fillStyle="#fff5dc";ctx.fillRect(0,0,512,96);ctx.fillStyle="#4a3d28";ctx.font='bold 60px "Microsoft YaHei", sans-serif';ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(`${definition.label}牌堆`,256,50);const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;return map;},[definition.label]);
  useEffect(()=>()=>label.dispose(),[label]);
  const group = useRef<THREE.Group>(null);
  const gl = useThree(state => state.gl);
  useLayoutEffect(() => { gl.shadowMap.needsUpdate = true; }, [gl]);
  useFrame((state) => {
    if (!group.current) return;
    const y = active
      ? 0.12 + Math.sin(state.clock.elapsedTime * 5) * 0.07
      : 0.12;
    if (y !== group.current.position.y) state.gl.shadowMap.needsUpdate = true;
    group.current.position.y = y;
    if (active) state.invalidate();
  });
  return (
    <group ref={group} position={[x, 0.12, z]} scale={1.5}>
      <mesh rotation={[-Math.PI/2,0,0]} position={[0,0.01,0.73]}><planeGeometry args={[1.03,0.2]}/><meshBasicMaterial map={label} toneMapped={false}/></mesh>
      {Array.from({ length: 12 }, (_, index) => (
        <mesh
          key={index}
          position={[
            Math.sin(index * 1.7) * 0.008,
            index * 0.008,
            Math.cos(index * 2.1) * 0.008,
          ]}
          rotation={[
            -Math.PI / 2,
            deck === "news" ? -0.07 : 0.07,
            Math.sin(index * 0.9) * 0.018,
          ]}
          castShadow={index === 11}
        >
          <planeGeometry args={[0.84, 1.08]} />
          <meshStandardMaterial map={texture} side={THREE.DoubleSide} roughness={0.7} />
        </mesh>
      ))}
      <mesh position={[0, 0.115, 0]}>
        <cylinderGeometry args={[0.13, 0.17, 0.04, 16]} />
        <meshStandardMaterial color={definition.accent} metalness={0.15} />
      </mesh>
    </group>
  );
}

function DeckStacks({ game,attempt }: { game: GameState;attempt:number }) {
  const textures = useLoader(BoardTextureLoader, [
    boardTexturePath(EVENT_DECKS.news.backImage,attempt),
    boardTexturePath(EVENT_DECKS.chance.backImage,attempt),
  ]);
  useEffect(() => {
    textures.forEach((texture) => {
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.needsUpdate = true;
    });
  }, [textures]);
  return (
    <>
      <CardDeck deck="news" texture={textures[0]} active={game.event?.deck === "news"} />
      <CardDeck deck="chance" texture={textures[1]} active={game.event?.deck === "chance"} />
    </>
  );
}

function ArrivalFx({
  arrival,
  game,
  lowPower,
}: {
  arrival?: ArrivalEvent;
  game: GameState;
  lowPower: boolean;
}) {
  const group = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const particles = useRef<Array<THREE.Mesh | null>>([]);
  const start = useRef(0);
  const invalidate = useThree(state => state.invalidate);
  useLayoutEffect(() => {
    start.current = performance.now();
    if (arrival?.id) invalidate();
  }, [arrival?.id, invalidate]);

  const [x, z] = arrival ? location(arrival.tileIndex) : [0, 0];
  const tile = arrival ? BOARD[arrival.tileIndex] : undefined;
  const holding = tile?.assetId ? game.holdings[tile.assetId] : undefined;
  const owner = holding ? game.players.find((player) => player.id === holding.ownerId) : undefined;
  const visual = tile ? TILE_VISUALS[tile.id] : undefined;
  const color = owner?.color ?? visual?.accent ?? "#e3bd5b";
  const count = lowPower ? 6 : 14;

  useFrame(({invalidate}) => {
    if (!group.current || !arrival) return;
    const elapsed = (performance.now() - start.current) / 1_000;
    group.current.visible = elapsed < 1.45;
    if (!group.current.visible) return;
    invalidate();
    const progress = Math.min(1, elapsed / 1.25);
    if (ring.current) {
      const scale = 0.45 + progress * 2.1;
      ring.current.scale.setScalar(scale);
      const material = ring.current.material as THREE.MeshBasicMaterial;
      material.opacity = (1 - progress) * 0.8;
    }
    particles.current.forEach((mesh, index) => {
      if (!mesh) return;
      const angle = index * 2.39996;
      const radius = 0.22 + progress * (0.45 + (index % 4) * 0.08);
      mesh.position.x = Math.cos(angle) * radius;
      mesh.position.z = Math.sin(angle) * radius;
      switch (arrival.tileType) {
        case "reward":
        case "start":
          mesh.position.y = 0.16 + progress * (0.62 + (index % 3) * 0.08);
          break;
        case "tax":
          mesh.position.y = 0.68 - progress * (0.46 + (index % 2) * 0.08);
          break;
        case "park":
          mesh.position.y = 0.12 + Math.sin(progress * Math.PI) * (0.52 + (index % 3) * 0.06);
          break;
        case "prison":
        case "go-to-prison":
          mesh.position.y = 0.2 + Math.abs(Math.sin(progress * Math.PI * 3 + index)) * 0.24;
          break;
        case "news":
        case "chance":
          mesh.position.y = 0.18 + progress * 0.45;
          break;
        default:
          mesh.position.y = 0.22 + Math.sin(progress * Math.PI) * (0.28 + (index % 3) * 0.08);
      }
      const material = mesh.material as THREE.MeshBasicMaterial;
      material.opacity = 1 - progress;
      mesh.scale.setScalar(1 - progress * 0.65);
    });
  });

  if (!arrival) return null;
  return (
    <group ref={group} position={[x, 0.26, z]}>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.12, 0.18, 40]} />
        <meshBasicMaterial color={color} transparent opacity={0.8} depthWrite={false} />
      </mesh>
      {Array.from({ length: count }, (_, index) => (
        <mesh
          key={index}
          ref={(mesh) => { particles.current[index] = mesh; }}
        >
          <sphereGeometry args={[0.035, 8, 6]} />
          <meshBasicMaterial color={index % 3 === 0 ? "#ffe38c" : color} transparent />
        </mesh>
      ))}
    </group>
  );
}

function Pawn({
  index,
  color,
  slot,
  active,
  movementDuration,
  reducedMotion,
  trackedPosition,
  playback,
}: {
  index: number;
  color: string;
  slot: number;
  active: boolean;
  movementDuration: number;
  reducedMotion: boolean;
  trackedPosition?: THREE.Vector3;
  playback?: RollPlayback;
}) {
  const ref = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const [x, z] = location(index);
  const target = useMemo(
    () => new THREE.Vector3(x + PAWN_OFFSETS[slot][0], 0.08, z + PAWN_OFFSETS[slot][1]),
    [x, z, slot],
  );
  const startPosition = useRef(target.clone());
  // Keep the declarative position fixed: changing it teleports the mesh before
  // the animation can capture its previous position.
  const [initialPosition] = useState(() => target.clone());
  const started = useRef(-Infinity);
  const hopping = useRef(false);
  const invalidate = useThree(state => state.invalidate);
  useLayoutEffect(() => { if (playback) invalidate(); }, [playback, invalidate]);
  useLayoutEffect(() => {
    if (!ref.current) return;
    if (ref.current.position.distanceToSquared(target) < 1e-8) return;
    startPosition.current.copy(ref.current.position);
    started.current = performance.now();
    invalidate();
  }, [target, invalidate]);
  useFrame(({gl, invalidate}, delta) => {
    if (!ref.current) return;
    const now = performance.now();
    const { x, y, z } = ref.current.position;
    let jumpProgress: number;
    let motion;
    if (playback && now >= playback.movingAt) {
      const step = onlinePawnStep(playback, now);
      const [fromX, fromZ] = location(step.from), [toX, toZ] = location(step.to);
      jumpProgress = step.progress;
      motion = pawnMotionPoint({ x: fromX, z: fromZ }, { x: toX, z: toZ }, jumpProgress, active);
      ref.current.position.set(motion.x + PAWN_OFFSETS[slot][0], motion.y, motion.z + PAWN_OFFSETS[slot][1]);
    } else {
      jumpProgress = Math.min(1, (now - started.current) / movementDuration);
      motion = pawnMotionPoint(startPosition.current, target, jumpProgress, active);
      ref.current.position.set(motion.x, motion.y, motion.z);
    }
    const goal = active && jumpProgress < .98 ? motion.rotation : 0;
    const rotation = ref.current.rotation.y;
    ref.current.rotation.y = Math.abs(goal - rotation) < .001 ? goal :
      THREE.MathUtils.lerp(rotation, goal, Math.min(1, delta * 12));
    const squash = pawnSquash(jumpProgress, active && !reducedMotion);
    body.current?.scale.set(PAWN_BODY_SCALE * squash.x, PAWN_BODY_SCALE * squash.y, PAWN_BODY_SCALE * squash.z);
    const moving = jumpProgress < 1;
    if (moving || hopping.current || rotation !== ref.current.rotation.y ||
        x !== ref.current.position.x || y !== ref.current.position.y || z !== ref.current.position.z) gl.shadowMap.needsUpdate = true;
    if (moving || ref.current.rotation.y !== goal || (playback && now < playback.movingAt +
        (playback.roll.path.length - 1) * ONLINE_STEP_MS + ONLINE_HOP_MS)) invalidate();
    hopping.current = moving;
    trackedPosition?.copy(ref.current.position);
  }, -2);
  return (
    <group ref={ref} position={initialPosition} scale={active ? 1.08 : 1}>
      <group ref={body} scale={PAWN_BODY_SCALE}>
      <mesh castShadow position={[0, 0.06, 0]}><cylinderGeometry args={[0.15, 0.19, 0.12, 24]} /><meshStandardMaterial color={color} roughness={0.3} /></mesh>
      <mesh castShadow position={[0, 0.25, 0]}><cylinderGeometry args={[0.085, 0.14, 0.3, 24]} /><meshStandardMaterial color={color} roughness={0.3} /></mesh>
      <mesh castShadow position={[0, 0.47, 0]}><sphereGeometry args={[0.14, 24, 16]} /><meshStandardMaterial color={color} roughness={0.25} /></mesh>
      </group>
    </group>
  );
}

function Dice({ value, mode: indicatedMode, presentation: localPresentation, reducedMotion, playback, pending, waiting }: {
  value: number;
  mode: DiceMode;
  presentation: DicePresentation | null;
  reducedMotion: boolean;
  playback?: RollPlayback;
  pending?: boolean;
  waiting?: boolean;
}) {
  const presentation = useMemo<DicePresentation | null>(
    () => playback ? { startedAt: playback.startedAt, speed: 1 } : localPresentation,
    [playback, localPresentation],
  );
  const ref = useRef<THREE.Group>(null);
  const startRotation = useRef(new THREE.Quaternion());
  const sampledRoll = useRef<string | undefined>(undefined);
  const handoff = useRef({ start: 0, duration: 0, pose: new THREE.Object3D() });
  const rollRotation = useMemo(() => new THREE.Quaternion(), []);
  const rollEuler = useMemo(() => new THREE.Euler(), []);
  const rounded = useMemo(() => new RoundedBoxGeometry(0.65, 0.65, 0.65, 4, 0.075), []);
  useEffect(() => () => rounded.dispose(), [rounded]);
  const targetPosition = useMemo(() => new THREE.Vector3(), []);
  const targetScale = useMemo(() => new THREE.Vector3(), []);
  const lastPose = useMemo(() => new THREE.Object3D(), []);
  const textures = useMemo(() => {
    return DICE_FACE_VALUES.map((face) => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 256;
      const context = canvas.getContext("2d")!;
      const faceColor = context.createLinearGradient(0, 0, 256, 256);
      faceColor.addColorStop(0, "#fffdf8"); faceColor.addColorStop(0.5, "#fff3df"); faceColor.addColorStop(1, "#f1cda2");
      context.fillStyle = faceColor;
      context.fillRect(0, 0, 256, 256);
      DICE_POINTS[face].forEach(([x, y]) => {
        const cx = 128 + x * 60, cy = 128 + y * 60;
        const rim = context.createRadialGradient(cx, cy, 12, cx, cy, 21);
        rim.addColorStop(0, "#b54f1f"); rim.addColorStop(0.78, "#d26c31"); rim.addColorStop(1, "rgba(210,108,49,0)");
        context.fillStyle = rim; context.beginPath(); context.arc(cx, cy, 21, 0, Math.PI * 2); context.fill();
        const pip = context.createLinearGradient(cx, cy - 16, cx, cy + 16);
        pip.addColorStop(0, "#e47935"); pip.addColorStop(0.3, "#f69346"); pip.addColorStop(1, "#ce5c26");
        context.fillStyle = pip; context.beginPath(); context.arc(cx, cy + 1.5, 15, 0, Math.PI * 2); context.fill();
      });
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      return texture;
    });
  }, []);
  useEffect(() => () => textures.forEach((texture) => texture.dispose()), [textures]);
  const target = useMemo(() => {
    return new THREE.Quaternion().setFromEuler(new THREE.Euler(...DICE_ANGLES[value]));
  }, [value]);
  const invalidate = useThree(state => state.invalidate);
  useLayoutEffect(() => {
    if (presentation && ref.current) startRotation.current.copy(ref.current.quaternion);
  }, [presentation]);
  useLayoutEffect(() => { invalidate(); }, [indicatedMode, pending, waiting, playback, target, reducedMotion, invalidate]);
  useFrame(({gl, invalidate}, delta) => {
    if (!ref.current) return;
    const die = ref.current;
    lastPose.position.copy(die.position);
    lastPose.scale.copy(die.scale);
    lastPose.quaternion.copy(die.quaternion);
    const now = performance.now();
    const mode = playback ? onlineDiceMode(playback, now) : indicatedMode;
    const preview = !reducedMotion && (playback ? now < playback.startedAt && Boolean(playback.previewId) : pending);
    const freeze = !playback && Boolean(waiting);
    const blendFrom = handoff.current;
    if (!playback) {
      sampledRoll.current = undefined;
      blendFrom.duration = 0;
    } else if (sampledRoll.current !== playback.roll.id && now >= playback.startedAt) {
      sampledRoll.current = playback.roll.id;
      blendFrom.start = now;
      blendFrom.duration = reducedMotion ? 0 : onlineDiceHandoffMs(playback, now);
      if (blendFrom.duration) {
        blendFrom.pose.position.copy(die.position);
        blendFrom.pose.scale.copy(die.scale);
        blendFrom.pose.quaternion.copy(die.quaternion);
        startRotation.current.copy(die.quaternion);
      }
    }
    const dt = Math.min(delta, 0.05);
    const elevated = preview || mode === "presented" || mode === "rolling" || mode === "result";
    targetPosition.set(0, elevated ? 1.18 : 0.58, elevated ? 0.45 : 0.8);
    targetScale.setScalar(elevated ? 2.45 : 1);
    ref.current.position.lerp(targetPosition, 1 - Math.exp(-dt * 10));
    ref.current.scale.lerp(
      targetScale,
      1 - Math.exp(-dt * 10),
    );
    if (mode === "retracting" && presentation) {
      const t = diceStageProgress(mode, presentation, now);
      const blend = t * t * (3 - 2 * t);
      ref.current.position.set(0, 1.18 + (.58 - 1.18) * blend, .45 + (.8 - .45) * blend);
      ref.current.scale.setScalar(2.45 + (1 - 2.45) * blend);
    } else if (mode === "idle") {
      ref.current.position.copy(targetPosition);
      ref.current.scale.copy(targetScale);
    }
    if (preview) {
      rollRotation.setFromEuler(rollEuler.set(dt * 9.2, dt * 5.8, dt * 4));
      ref.current.quaternion.multiply(rollRotation);
    } else if (mode === "rolling" && presentation && !reducedMotion) {
      const progress = diceStageProgress(mode, presentation, now);
      const pose = diceRollPose(progress);
      ref.current.quaternion.copy(startRotation.current).slerp(target, pose.align);
      rollRotation.setFromEuler(rollEuler.set(...pose.rotation));
      ref.current.quaternion.multiply(rollRotation);
      ref.current.position.x = pose.offsetX;
      ref.current.position.y = targetPosition.y + pose.lift;
      ref.current.scale.y = targetScale.y * pose.scaleY;
    } else if (mode === "result" || mode === "retracting" || (playback && mode === "idle") ||
        (!playback && mode === "rolling" && reducedMotion)) {
      ref.current.quaternion.copy(target);
    } else if (!freeze && !(playback && (mode === "presented" || (mode === "rolling" && reducedMotion)))) {
      ref.current.quaternion.slerp(target, 1 - Math.exp(-dt * 15));
    }
    const blendRemaining = blendFrom.duration > 0 && now < blendFrom.start + blendFrom.duration && (!playback || now < playback.movingAt);
    if (blendRemaining) {
      const t = (now - blendFrom.start) / blendFrom.duration;
      const weight = 1 - t * t * (3 - 2 * t);
      die.position.lerp(blendFrom.pose.position, weight);
      die.scale.lerp(blendFrom.pose.scale, weight);
      die.quaternion.slerp(blendFrom.pose.quaternion, weight);
    }
    const settling = die.position.distanceToSquared(targetPosition) > 1e-6 || die.scale.distanceToSquared(targetScale) > 1e-6 ||
      (!freeze && 1 - Math.abs(die.quaternion.dot(target)) > 1e-6);
    if (lastPose.position.distanceToSquared(die.position) > 1e-10 || lastPose.scale.distanceToSquared(die.scale) > 1e-10 ||
      1 - Math.abs(lastPose.quaternion.dot(die.quaternion)) > 1e-10) gl.shadowMap.needsUpdate = true;
    if (preview || (!freeze && mode === "rolling") || mode === "retracting" || blendRemaining || settling || (playback && now < playback.movingAt)) invalidate();
  });
  return (
    <group ref={ref} position={[0, 0.58, 0.8]}>
      <mesh castShadow>
        <primitive object={rounded} attach="geometry" />
        {textures.map((texture, index) => (
          <meshPhysicalMaterial key={index} attach={`material-${index}`} map={texture} roughness={0.22} metalness={0.03} clearcoat={0.72} clearcoatRoughness={0.18} />
        ))}
      </mesh>
    </group>
  );
}

function Camera({
  overhead,
  zoom,
  autoFocus,
  trackedPosition,
  phase,
  lowPower,
}: {
  overhead: boolean;
  zoom: number;
  autoFocus: boolean;
  trackedPosition: THREE.Vector3;
  phase: GameState["phase"];
  lowPower: boolean;
}) {
  const { camera, size, invalidate } = useThree();
  const focusWeight = useRef(0);
  const initialized = useRef(false);
  const target = useMemo(() => new THREE.Vector3(), []);
  const lookTarget = useMemo(() => new THREE.Vector3(), []);
  const desiredLookTarget = useMemo(() => new THREE.Vector3(), []);
  useLayoutEffect(() => { invalidate(); }, [overhead, zoom, autoFocus, phase, lowPower, invalidate]);
  useFrame(({invalidate}, delta) => {
    const cam = camera as THREE.OrthographicCamera;
    const { x: focusX, z: focusZ } = trackedPosition;
    const shouldFocus = autoFocus &&
      !["roll", "finished"].includes(phase);
    const targetWeight = shouldFocus ? 1 : 0;
    focusWeight.current = THREE.MathUtils.damp(focusWeight.current, targetWeight, 5.2, Math.min(delta, .05));
    const weight = focusWeight.current;
    const panFactor = lowPower ? 0.14 : 0.54;
    const baseY = overhead ? 19 : 15;
    const baseZ = overhead ? 0.01 : 10.5;
    target.set(
      focusX * panFactor * weight,
      baseY - 2.2 * weight,
      baseZ + focusZ * panFactor * weight,
    );
    // Translate both ends of the camera rig together instead of swivelling at
    // each tile; this also keeps edge tiles in view on narrow screens.
    desiredLookTarget.set(focusX * panFactor * weight, 0, focusZ * panFactor * weight);
    const desiredZoom = Math.min(size.width / 16.4, size.height / (overhead ? 12.6 : 11.8)) * zoom * (1 + weight * (lowPower ? 0.22 : 0.55));
    const blend = initialized.current ? 1 - Math.exp(-Math.min(delta, 0.05) * 7) : 1;
    cam.position.lerp(target, blend);
    lookTarget.lerp(desiredLookTarget, blend);
    cam.lookAt(lookTarget);
    const nextZoom = cam.zoom + (desiredZoom - cam.zoom) * blend;
    if (Math.abs(nextZoom - cam.zoom) > 0.0001) {
      cam.zoom = nextZoom;
      cam.updateProjectionMatrix();
    }
    initialized.current = true;
    if (Math.abs(weight - targetWeight) > .001 || Math.abs(cam.zoom - desiredZoom) > .001 ||
        cam.position.distanceToSquared(target) > 1e-6 || lookTarget.distanceToSquared(desiredLookTarget) > 1e-6) invalidate();
  }, -1);
  return null;
}

function InspectionAnchor({index,onAnchor}:{index:number;onAnchor?:(x:number,y:number)=>void}) {
  const point=useMemo(()=>new THREE.Vector3(),[]);
  const invalidate = useThree(state => state.invalidate);
  useLayoutEffect(() => { invalidate(); }, [index, onAnchor, invalidate]);
  useEffect(() => {
    const refresh = () => invalidate();
    window.addEventListener('scroll', refresh, { capture: true, passive: true });
    window.visualViewport?.addEventListener('resize', refresh);
    return () => {
      window.removeEventListener('scroll', refresh, true);
      window.visualViewport?.removeEventListener('resize', refresh);
    };
  }, [invalidate]);
  useFrame(({camera,gl})=>{
    const [x,z]=location(index);point.set(x,.06,z).project(camera);
    const bounds=gl.domElement.getBoundingClientRect();
    onAnchor?.(bounds.left+(point.x+1)*bounds.width/2,bounds.top+(1-point.y)*bounds.height/2);
  });
  return null;
}

type ActivitySample = { fps: number; slowPercent: number };
function SceneMetrics({ onReady, onFault, onSample, active, playback, localDice, pendingRoll, pathIndex, hopMs }: {
  onReady: () => void; onFault: () => void; onSample: (sample: ActivitySample) => void;
  active: boolean; playback?: RollPlayback; localDice: DicePresentation | null; pendingRoll?: boolean;
  pathIndex: number | null; hopMs: number;
}) {
  const notified = useRef(false), pending = useRef<number | null>(null);
  const hopUntil = useRef(0);
  const sample = useRef({ last: 0, elapsed: 0, count: 0, slow: 0 });
  useLayoutEffect(() => {
    if (pathIndex !== null) hopUntil.current = performance.now() + hopMs;
  }, [pathIndex, hopMs]);
  useFrame(({gl,size}) => {
    if (gl.getContext().isContextLost()) { onFault(); return; }
    if (size.width <= 0 || size.height <= 0) return;
    if (!notified.current) {
      notified.current = true;
      pending.current = requestAnimationFrame(onReady);
    }
    const now = performance.now();
    const playing = !document.hidden && (pendingRoll || (playback
      ? now < playback.movingAt + (playback.roll.path.length - 1) * ONLINE_STEP_MS + ONLINE_HOP_MS
      : active && (now < hopUntil.current || Boolean(localDice && now < localDice.startedAt +
        (DICE_TIMINGS.rolling + DICE_TIMINGS.result + DICE_TIMINGS.retracting) / localDice.speed))));
    const values = sample.current;
    if (playing && values.last) {
      const interval = now - values.last;
      values.count++;
      values.elapsed += interval;
      if (interval > 1000 / 48) values.slow++;
    }
    values.last = playing ? now : 0;
    if ((values.elapsed >= 850 || !playing) && values.count >= 4) {
      onSample({ fps: Math.round(1000 * values.count / values.elapsed), slowPercent: Math.round(100 * values.slow / values.count) });
      values.elapsed = values.count = values.slow = 0;
    } else if (!playing) {
      values.elapsed = values.count = values.slow = 0;
    }
  });
  useEffect(() => () => { if (pending.current !== null) cancelAnimationFrame(pending.current); }, []);
  return null;
}

function Scene(props: Props & { onTextureReady: () => void; onAtlas: (atlas: string) => void; onSample: (sample: ActivitySample) => void; onFault:()=>void; onHover: (index: number | null) => void }) {
  const movementDuration = props.speed === 1 ? 560 : 280;
  const trackedPosition = useMemo(() => new THREE.Vector3(), []);
  const texture = useBoardTexture("/game/board-map.webp", props.renderAttempt);
  const compactLabels = useThree((state) => state.size.width <= COMPACT_BOARD_WIDTH);
  const gl = useThree((state) => state.gl);
  const { onAtlas } = props;
  const livePawns = props.game.players.filter(player => !player.bankrupt).map(player => player.id).join(':');
  const levels = Object.values(props.game.holdings).map(holding => `${holding.ownerId}:${holding.level}`).join(',');
  useLayoutEffect(() => {
    const image = texture.image as HTMLImageElement;
    onAtlas(`${image.naturalWidth} × ${image.naturalHeight}，已载入`);
  }, [texture, onAtlas]);
  useLayoutEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
  }, [gl, props.lowPower, props.game.currentPlayerIndex, livePawns, levels]);
  return (
    <>
      <Camera
        overhead={props.overhead}
        zoom={props.zoom}
        autoFocus={props.autoFocus}
        trackedPosition={trackedPosition}
        phase={props.game.phase}
        lowPower={props.lowPower}
      />
      <ambientLight intensity={1.45} />
      <hemisphereLight args={["#fff1c7", "#29342d", 0.8]} />
      <ArrivalLight game={props.game} />
      <directionalLight
        position={[-5, 12, 7]}
        intensity={2.1}
        castShadow={!props.lowPower}
        shadow-mapSize={props.lowPower ? [512, 512] : [2048, 2048]}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-normalBias={0.03}
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.48, 0]} receiveShadow>
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial color="#fff8f0" roughness={1} />
      </mesh>
      <BoardFoundation attempt={props.renderAttempt??0} />
      <BoardScenery />
      <StaticTiles texture={texture} />
      <SceneBoundary fallback={null}><Suspense fallback={null}><DeckStacks game={props.game} attempt={props.renderAttempt??0} /></Suspense></SceneBoundary>
      {BOARD.map((tile, index) => {
        const { holding, owner, border, label } = tileOwnership(props.game, index);
        return <TileBlock
          key={tile.id}
          tileIndex={index}
          ownerId={holding?.ownerId}
          ownerColor={owner?.color}
          border={border}
          status={label}
          level={holding?.level ?? 0}
          mortgaged={holding?.mortgaged ?? false}
          compactLabel={compactLabels}
          onSelect={props.onSelect}
          onHover={props.onHover}
        />;
      })}
      <ArrivalFx arrival={props.game.lastArrival} game={props.game} lowPower={props.lowPower} />
      {props.game.players.filter((player) => !player.bankrupt).map((player) => {
        const slot = props.game.players.findIndex((item) => item.id === player.id);
        const active = slot === props.game.currentPlayerIndex;
        return (
          <Pawn
            key={player.id}
            color={player.color}
            slot={slot}
            active={active}
            movementDuration={movementDuration}
            reducedMotion={props.reducedMotion}
            trackedPosition={active ? trackedPosition : undefined}
            playback={active ? props.rollPlayback : undefined}
            index={active && props.animatedPosition !== null ? props.animatedPosition : player.position}
          />
        );
      })}
      <Dice value={props.diceValue || props.game.dice || 1} mode={props.diceMode} presentation={props.dicePresentation} reducedMotion={props.reducedMotion} playback={props.rollPlayback} pending={props.rollPending} waiting={props.rollWaiting} />
      {props.inspectionIndex!=null&&<InspectionAnchor index={props.inspectionIndex} onAnchor={props.onInspectionAnchor}/>}
      <SceneMetrics onReady={props.onTextureReady} onSample={props.onSample} onFault={props.onFault}
        active={props.game.phase === 'moving' || props.diceMode !== 'idle'} playback={props.rollPlayback}
        localDice={props.dicePresentation} pendingRoll={props.rollPending} pathIndex={props.animatedPosition} hopMs={movementDuration} />
    </>
  );
}

class SceneBoundary extends Component<{ children:ReactNode;fallback:ReactNode;onFault?:(error:Error)=>void },{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  componentDidCatch(error:Error){this.props.onFault?.(error);}
  render(){return this.state.failed?this.props.fallback:this.props.children;}
}

export default memo(function Board(props:Props){
  return <BoardSession key={props.renderAttempt??0} {...props}/>;
});
function BoardSession(props:Props){
  const surface = useRef<HTMLDivElement>(null);
  const [dpr, setDpr] = useState(1);
  const { lowPower, onDiagnosticsChange, renderAttempt } = props;
  useLayoutEffect(() => {
    const board = surface.current;
    if (!board) return;
    const measure = () => {
      const { clientWidth, clientHeight } = board;
      if (clientWidth && clientHeight) {
        setDpr(boardPixelRatio(clientWidth, clientHeight, window.devicePixelRatio || 1, lowPower));
      }
    };
    measure();
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    observer?.observe(board);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [lowPower]);
  const [phase,setPhase]=useState<BoardPhase>('loading');
  const [canvasCreated,setCanvasCreated]=useState(false),[atlas,setAtlas]=useState(''),[context,setContext]=useState('');
  const [error,setError]=useState(''),[elapsedMs,setElapsedMs]=useState(0);
  const [activity,setActivity]=useState<ActivitySample>();
  const [hovered,setHovered]=useState<number|null>(null);
  const phaseRef=useRef(phase);
  useLayoutEffect(()=>{phaseRef.current=phase;},[phase]);
  const startedAt=useRef(0),contextCleanup=useRef<()=>void>(()=>{});
  const failed=useCallback((kind:'error'|'context-lost',message:string)=>{
    contextCleanup.current();contextCleanup.current=()=>{};
    setError(message.split('\n')[0].slice(0,220));setElapsedMs(performance.now()-startedAt.current);setPhase(kind);
  },[]);
  const handleReady=useCallback(()=>{
    if(['error','context-lost'].includes(phaseRef.current))return;
    setElapsedMs(performance.now()-startedAt.current);setPhase('ready');
  },[]);
  const handleLost=useCallback(()=>failed('context-lost','WebGL 画布连接中断，可重试立体棋盘。'),[failed]);
  useLayoutEffect(()=>{
    startedAt.current=performance.now();
    const timer=setInterval(()=>{
      if(!['loading','slow'].includes(phaseRef.current)||document.visibilityState!=='visible')return;
      const health=boardHealthAt(startedAt.current,null,performance.now(),true);
      if(health==='slow'&&phaseRef.current==='loading')setPhase('slow');
      setElapsedMs(performance.now()-startedAt.current);
    },1000);
    return()=>clearInterval(timer);
  },[]);
  useEffect(()=>()=>contextCleanup.current(),[]);
  const stage=phase==='ready'?'ready':['error','context-lost'].includes(phase)?'failed':!canvasCreated?'canvas':!atlas?'assets':'drawing';
  useEffect(()=>{
    onDiagnosticsChange?.({build:GAME_BUILD,phase,stage,attempt:renderAttempt??0,elapsedMs,error,context,atlas,activeFps:activity?.fps,slowFramePercent:activity?.slowPercent,browser:navigator.userAgent,viewport:`${innerWidth} × ${innerHeight} · DPR ${devicePixelRatio}`});
  },[onDiagnosticsChange,renderAttempt,phase,stage,elapsedMs,error,context,atlas,activity]);
  const visible3D=phase==='ready';
  const keepCanvas=!['error','context-lost'].includes(phase);
  const hoveredTile=hovered===null||props.lowPower?null:BOARD[hovered];
  const hoveredAsset=hoveredTile?.assetId?ASSETS[hoveredTile.assetId]:null;
  const progress=phase==='slow'?'立体地图仍在加载，请稍候':phase==='stalled'?'立体显示中断，正在恢复':phase==='error'||phase==='context-lost'?'立体显示暂不可用，可点击下方重试':stage==='canvas'?'正在创建立体画布…':stage==='assets'?'正在加载地图纹理…':'正在绘制立体棋盘…';
  return <div ref={surface} className="board-canvas-wrapper">
    {keepCanvas&&<div className={`board-three-layer ${visible3D?'is-ready':''}`} aria-hidden={!visible3D}>
      <SceneBoundary fallback={null} onFault={cause=>failed('error',cause.message||'立体画布启动失败。')}>
        <Canvas frameloop="demand" orthographic shadows={!props.lowPower} dpr={dpr} camera={{near:.1,far:100,position:[0,15,10.5]}} fallback={null} gl={{antialias:true}}
          onCreated={({gl})=>{
            setCanvasCreated(true);const raw=gl.getContext();setContext(String(raw.getParameter(raw.VERSION)));
            const canvas=gl.domElement;const lost=(event:Event)=>{event.preventDefault();handleLost();};
            canvas.addEventListener('webglcontextlost',lost);contextCleanup.current=()=>canvas.removeEventListener('webglcontextlost',lost);
          }}>
          <Suspense fallback={null}><Scene {...props} onTextureReady={handleReady} onAtlas={setAtlas} onSample={setActivity} onFault={handleLost} onHover={setHovered}/></Suspense>
        </Canvas>
      </SceneBoundary>
    </div>}
    {!visible3D&&<div className="board-progress-note" role="status">{progress}</div>}
    {hoveredTile&&<div className="board-hover-label" aria-live="polite"><strong>{hoveredTile.name}</strong>{hoveredAsset&&<span>售价 ¥{hoveredAsset.price}</span>}</div>}
  </div>;
}
