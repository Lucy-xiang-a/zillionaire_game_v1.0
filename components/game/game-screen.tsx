"use client";

import {beginLocalMatch,finishLocalMatch} from "@/lib/game/local-records";
import MatchResults from "./match-results";
import { createPortal } from "react-dom";
import { inspectionPlacement } from "@/lib/game/inspection";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { hasEnteredLobby } from "@/lib/entry-session";
import { useGameSessionWatch } from "@/hooks/use-game-session-watch";
import SetupForm from "@/components/entry/setup-form";
import { difficultyLabels, secureRandom, SAVE_KEY, SETTINGS_KEY, DEFAULT_SETUP, readSetupPreferences, setupFromSave, type SetupState } from "@/lib/game/setup-preferences";
import { useCallback, useEffect, useRef, useState, type FormEvent, type CSSProperties } from "react";
import { House, Pause, Play, Volume2, VolumeX, Menu, ScrollText, SlidersHorizontal, Settings2, Dice5, UserRound } from "lucide-react";
import EventDrawer from "@/components/game/event-drawer";
import AnimatedCash from "@/components/game/animated-cash";
import GameCard from "@/components/game/game-card";
import OwnedDeeds from "@/components/game/owned-deeds";
import BoardDiagnosticsPanel from "@/components/game/board-diagnostics";
import GameUtilityPanel, { type UtilityPanel } from "@/components/game/game-utility-panel";
import {boardPhaseLabels,type BoardDiagnostics} from "@/lib/game/board-health";
import { useGameAudio } from "@/hooks/use-game-audio";
import { useOnlineMotion } from "@/hooks/use-online-motion";
import type { RollPlayback } from "@/lib/multiplayer/timing";
import { useModalFocus } from "@/hooks/use-modal-focus";
import { tileOwnership } from "@/lib/game/presentation";
import { chooseAIAction } from "@/lib/game/ai";
import { ASSETS, BOARD } from "@/lib/game/data";
import {
  createGame,
  currentPlayer,
  getMortgageOptions,
  getPurchaseOption,
  getUpgradeCost,
  getUpgradeOption,
  reduceGame,

  type GameAction,
  type GameState,
} from "@/lib/game/engine";
import { dicePhaseAt, DICE_TIMINGS, type DiceMode, type DicePresentation } from "@/lib/game/motion";
import { normalizeGameState } from "@/lib/game/storage";
import { DEFAULT_GAME_SPEED } from "@/lib/game/ui-runtime";
import { turnAudience } from "@/lib/game/turn-audience";

import { usePageReady, usePageVisible } from "@/components/page-transition";

const Board = dynamic(() => import("@/components/game/board"), {
  ssr: false,
  loading: () => (
    <div className="board-loading">
      <span />
      <p>正在布置棋盘</p>
    </div>
  ),
});

const phaseLabels: Record<GameState["phase"], string> = {
  roll: "等待掷骰",
  moving: "棋子移动",
  decision: "处理落点",
  event: "事件结算",
  end: "结束回合",
  debt: "结算债务",
  finished: "本局结束",
};

const typeLabels = {
  property: "地产",
  investment: "投资项目",
  start: "起点",
  chance: "运气",
  news: "新闻",
  tax: "税务中心",
  prison: "监狱",
  "go-to-prison": "入狱",
  park: "公园",
  reward: "证券中心",
};

function currency(value: number) {
  return `¥${value.toLocaleString("zh-CN")}`;
}

function actionKey(game: GameState) {
  return [
    game.currentPlayerIndex,
    game.phase,
    game.logs.length,
    game.players[game.currentPlayerIndex]?.position,
    game.debt?.amount ?? 0,
  ].join(":");
}

export type RemoteGame={game:GameState;viewerSeatId:string;canAct:boolean;activeTurnDelegated:boolean;send:(action:GameAction)=>void;playback?:RollPlayback;rollRequest?:{id:string;syncing:boolean};purchasePending?:'sending'|'syncing';syncRttMs?:number;eventDraw?:{slot:number;start:number;arrival:number};audioActive?:boolean;serverOffset:number;eliminated:string[]};
export default function GamePage({remote}:{remote?:RemoteGame}={}) {
  useGameSessionWatch();
  const router = useRouter();
  const [localGame, setGame] = useState(() => remote?.game ?? createGame(DEFAULT_SETUP));
  const game = remote?.game ?? localGame;
  const [selected, setSelected] = useState(0);
  const [localEliminated,setLocalEliminated]=useState<string[]>([]);
  const [animatedPosition, setAnimatedPosition] = useState<number | null>(null);
  const [overhead, setOverhead] = useState(false);
  const [autoFocus, setAutoFocus] = useState(true);
  const [zoom, setZoom] = useState(1.2);
  const [setup, setSetup] = useState<SetupState>(DEFAULT_SETUP);
  const [setupOpen, setSetupOpen] = useState(!remote);
  const [canCancelSetup, setCanCancelSetup] = useState(false);
  const [ready, setReady] = useState(Boolean(remote));
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [inspection, setInspection] = useState<number|null>(null);
  const [cardClosing, setCardClosing] = useState(false);
  const cardRef = useRef<HTMLElement>(null);
  const cardTimer = useRef<ReturnType<typeof setTimeout>|null>(null);
  const closeInspection = useCallback(()=>{
    setCardClosing(true);setDetailsOpen(false);
    if(cardTimer.current)clearTimeout(cardTimer.current);
    cardTimer.current=setTimeout(()=>{setInspection(null);setCardClosing(false);},240);
  },[]);
  const anchorInspection = useCallback((x:number,y:number)=>{
    const node=cardRef.current;if(!node)return;
    const viewport=window.visualViewport;
    const placement=inspectionPlacement(x,y,node.offsetWidth,node.offsetHeight,viewport?.width??innerWidth,viewport?.height??innerHeight,viewport?.offsetLeft??0,viewport?.offsetTop??0);
    node.style.visibility="visible";
    node.style.left=`${placement.left}px`;node.style.top=`${placement.top}px`;
    node.style.setProperty('--card-from-x',`${placement.dx}px`);node.style.setProperty('--card-from-y',`${placement.dy}px`);
  },[]);
  useEffect(()=>()=>{if(cardTimer.current)clearTimeout(cardTimer.current);},[]);
  const [deedsOpen, setDeedsOpen] = useState(false);
  const [boardAttempt,setBoardAttempt]=useState(0);
  const [boardDiagnostics,setBoardDiagnostics]=useState<BoardDiagnostics|null>(null);
  const pageVisible = usePageVisible(remote?"/online":"/game");
  usePageReady(remote?"/online":"/game", ready && (Boolean(remote) || setupOpen || Boolean(boardDiagnostics && boardDiagnostics.phase !== "loading")), ready);
  const [showMortgage, setShowMortgage] = useState(false);
  const [eventAnimating, setEventAnimating] = useState(false);
  const [drawRequest, setDrawRequest] = useState<{id:number;slot:number}|null>(null);
  const drawSequence = useRef(0);
  const closeDeeds = useCallback(() => setDeedsOpen(false), []);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<1 | 2>(DEFAULT_GAME_SPEED);
  const [lowPower, setLowPower] = useState(false);
  const [isCompact, setIsCompact] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [utilityPanel, setUtilityPanel] = useState<UtilityPanel | null>(null);
  const [aiReason, setAiReason] = useState("");
  const [localDiceMode, setDiceMode] = useState<DiceMode>("idle");
  const [localDiceValue, setDiceValue] = useState(1);
  const [dicePresentation, setDicePresentation] = useState<DicePresentation | null>(null);
  const diceLocked = useRef(false);
  const speedRef = useRef<1 | 2>(DEFAULT_GAME_SPEED);
  const scheduledAction = useRef<string | null>(null);
  const previousPhase = useRef<GameState["phase"] | null>(null);
  const diceTimers = useRef<number[]>([]);
  const setupRef = useRef<HTMLFormElement>(null);

  useModalFocus(setupRef, setupOpen && ready && pageVisible);

  const dispatchLocal = useCallback((action: GameAction) => {
    setGame((current) => reduceGame(current, action));
  }, []);
  const dispatch = remote?.send ?? dispatchLocal;

  const onlineMotion = useOnlineMotion(remote?.playback, game.phase);
  const rollFeedback = remote?.playback ? undefined : remote?.rollRequest;
  const diceMode = remote ? rollFeedback ? "rolling" : onlineMotion.mode : localDiceMode;
  const diceCueId = remote?.playback?.previewId ?? remote?.playback?.roll.id ?? rollFeedback?.id;
  const diceValue = remote ? remote.playback?.roll.dice ?? game.dice ?? 1 : localDiceValue;
  const audio = useGameAudio({ game, diceMode, diceCueId, animatedPosition: remote ? onlineMotion.position : animatedPosition, speed, active: ready && !setupOpen && pageVisible && remote?.audioActive!==false });
  const selectedOwnership = tileOwnership(game, selected);
  const selectTile = useCallback((index:number)=>{
    if(inspection===index&&!cardClosing){closeInspection();return;}
    if(cardTimer.current)clearTimeout(cardTimer.current);
    setCardClosing(false);setSelected(index);setInspection(index);setShowMortgage(false);setDetailsOpen(true);
  },[inspection,cardClosing,closeInspection]);
  useEffect(()=>{
    let live=true;
    if(setupOpen||deedsOpen||utilityPanel||game.event)queueMicrotask(()=>{if(live){setInspection(null);setDetailsOpen(false);}});
    return()=>{live=false;};
  },[setupOpen,deedsOpen,utilityPanel,game.event]);
  const closeUtility = useCallback(() => setUtilityPanel(null), [setUtilityPanel]);

  useEffect(()=>{
    if(inspection===null)return;
    const previous=document.activeElement as HTMLElement|null;
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape')closeInspection();};
    document.addEventListener('keydown',key);
    return()=>{document.removeEventListener('keydown',key);previous?.focus({preventScroll:true});};
  },[inspection,closeInspection]);

  const player = currentPlayer(game);
  const viewerId=remote?.viewerSeatId??game.players.find(p=>p.controller==="human")?.id;
  const audience = turnAudience(player, viewerId, remote?.activeTurnDelegated);
  const isAITurn = audience === "ai" || audience === "takeover";
  const isViewerTurn = player.id === viewerId;
  const canControlTurn = audience === "you" && (remote?.canAct ?? true);
  const waitingForPlayer = audience === "friend" ? `等待好友 ${player.name} 操作。` : "正在同步你的回合…";
  const rollLabel = isAITurn ? "电脑准备投掷" : canControlTurn
    ? "点击骰子投掷" : audience === "friend" ? `等待 ${player.name} 掷骰` : "等待回合同步";
  const canHumanAct =
    pageVisible &&
    !setupOpen &&
    game.phase !== "event" &&
    (game.phase === "finished" || canControlTurn);
  const activeAIDifficulty =
    game.players.find((entry) => entry.controller === "ai")?.aiDifficulty ?? setup.aiDifficulty;
  const selectedTile = BOARD[inspection ?? selected];
  const selectedAsset = selectedTile.assetId ? ASSETS[selectedTile.assetId] : null;
  const selectedHolding = selectedTile.assetId
    ? game.holdings[selectedTile.assetId]
    : undefined;
  const selectedUpgradeCost =
    selectedAsset?.kind === "property" && selectedHolding
      ? getUpgradeCost(game, selectedAsset.id, selectedHolding.ownerId)
      : selectedAsset?.upgradeCost ?? 0;
  const purchaseOption = getPurchaseOption(game);
  const upgradeOption = getUpgradeOption(game);
  const upgradeCost = upgradeOption
    ? getUpgradeCost(game, upgradeOption.assetId, player.id)
    : 0;
  const canBuy = canHumanAct && game.phase === "decision" && Boolean(purchaseOption);
  const purchasePending = (isViewerTurn && game.phase === 'decision' && purchaseOption) ? remote?.purchasePending : undefined;
  const canUpgrade =
    canHumanAct &&
    game.phase === "decision" &&
    Boolean(upgradeOption) &&
    player.cash >= upgradeCost;
  const mortgageOptions = getMortgageOptions(game);
  const aiDelay = speed === 1 ? 1_200 : 600;

  const clearDiceTimers = useCallback(() => {
    diceTimers.current.forEach((timer) => window.clearTimeout(timer));
    diceTimers.current = [];
    diceLocked.current = false;
  }, []);

  const beginDiceRoll = useCallback((value: number) => {
    if (diceMode !== "presented" || diceLocked.current) return;
    clearDiceTimers();
    diceLocked.current = true;
    const clock: DicePresentation = { startedAt: performance.now(), speed };
    setDicePresentation(clock);
    setDiceValue(value);
    setDiceMode("rolling");
    const advance = () => {
      const elapsed = performance.now() - clock.startedAt;
      const mode = dicePhaseAt(elapsed, clock.speed);
      setDiceMode(mode);
      if (mode === "idle") {
        diceTimers.current = [];
        diceLocked.current = false;
        dispatch({ type: "roll", value });
        return;
      }
      const boundary = mode === "rolling" ? DICE_TIMINGS.rolling
        : mode === "result" ? DICE_TIMINGS.rolling + DICE_TIMINGS.result
        : DICE_TIMINGS.rolling + DICE_TIMINGS.result + DICE_TIMINGS.retracting;
      diceTimers.current = [window.setTimeout(advance, Math.max(1, boundary / clock.speed - elapsed))];
    };
    diceTimers.current = [window.setTimeout(advance, DICE_TIMINGS.rolling / speed)];
  }, [clearDiceTimers, diceMode, speed, dispatch]);

  useEffect(() => {
    if(remote)return;
    if (!hasEnteredLobby()) { router.replace("/"); return; }
    let saved: string | null = null;
    try { saved = window.localStorage.getItem(SAVE_KEY); } catch { /* The existing setup remains usable without a save. */ }

    let restored: GameState | null = null;
    if (saved) {
      try {
        restored = normalizeGameState(JSON.parse(saved), secureRandom);
      } catch {
        restored = null;
      }
      if (!restored) { try { window.localStorage.removeItem(SAVE_KEY); } catch { /* Optional cleanup. */ } }
    }

    const nextSetup = readSetupPreferences();

    let live = true;
    queueMicrotask(() => {
      if (!live) return;
      setSetup(nextSetup);
      setReady(true);
      if (restored) {
        setGame(restored);
        setSelected(currentPlayer(restored).position);
        setSetupOpen(false);
        if (restored.phase === "roll") setDiceMode("presented");
        setCanCancelSetup(true);
        setSetup(setupFromSave(restored));
      }
    });
    return () => { live = false; };
  }, [router,remote]);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    if (remote || !ready || setupOpen) return;
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(game));
    const prior=JSON.parse(localStorage.getItem('zillionaire:single-eliminated')??'[]') as string[];
    const eliminated=[...prior,...game.players.filter(p=>p.bankrupt&&!prior.includes(p.id)).map(p=>p.id)];
    localStorage.setItem('zillionaire:single-eliminated',JSON.stringify(eliminated));
    queueMicrotask(()=>setLocalEliminated(eliminated));finishLocalMatch(game);
  }, [game, ready, setupOpen,remote]);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 620px)");
    const update = () => setLowPower(query.matches);
    const frame = window.requestAnimationFrame(update);
    query.addEventListener("change", update);
    return () => {
      window.cancelAnimationFrame(frame);
      query.removeEventListener("change", update);
    };
  }, []);

  useEffect(() => {
    const compact = window.matchMedia("(max-width: 767px)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => { setIsCompact(compact.matches); setReducedMotion(reduced.matches); };
    const frame = requestAnimationFrame(update);
    compact.addEventListener("change", update);
    reduced.addEventListener("change", update);
    return () => { cancelAnimationFrame(frame); compact.removeEventListener("change", update); reduced.removeEventListener("change", update); };
  }, []);

  useEffect(() => {
    if (!remote && ready && !setupOpen && game.phase === "roll" && previousPhase.current !== "roll") {
      const frame = window.requestAnimationFrame(() => setDiceMode("presented"));
      previousPhase.current = game.phase;
      return () => window.cancelAnimationFrame(frame);
    }
    previousPhase.current = game.phase;
  }, [game.currentPlayerIndex, game.phase, ready, setupOpen,remote]);

  useEffect(() => () => clearDiceTimers(), [clearDiceTimers]);

  useEffect(() => {
    const path = game.movementPath;
    if (remote || !pageVisible || game.phase !== "moving" || path.length === 0) return;
    let cursor = -1;
    const timers: number[] = [];
    const advance = () => {
      cursor += 1;
      if (cursor >= path.length) {
        setSelected(path.at(-1) ?? currentPlayer(game).position);
        timers.push(window.setTimeout(() => {
          dispatch({ type: "arrive" });
          setAnimatedPosition(null);
        }, 160));
        return;
      }
      setAnimatedPosition(path[cursor]);
      timers.push(window.setTimeout(advance, speedRef.current === 1 ? 600 : 300));
    };
    timers.push(window.setTimeout(advance, 0));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [dispatch, game, game.movementPath, game.phase, pageVisible,remote]);

  useEffect(() => {
    if (remote || !pageVisible || !ready || setupOpen || paused || !isAITurn || eventAnimating) return;
    if (game.phase === "moving" || game.phase === "finished") return;
    if (game.phase === "roll" && diceMode !== "presented") return;
    const key = actionKey(game);
    if (scheduledAction.current === key) return;
    scheduledAction.current = key;
    const decision = chooseAIAction(game);
    if (!decision) {
      scheduledAction.current = null;
      return;
    }
    const timer = window.setTimeout(() => {
      scheduledAction.current = null;
      setAiReason(decision.reason);
      if (decision.action.type === "roll") {
        beginDiceRoll(decision.action.value);
      } else if (decision.action.type === "draw-event") {
        setDrawRequest({id:++drawSequence.current,slot:decision.action.slot});
      } else {
        dispatch(decision.action);
      }
    }, aiDelay);
    return () => {
      window.clearTimeout(timer);
      if (scheduledAction.current === key) scheduledAction.current = null;
    };
  }, [aiDelay, beginDiceRoll, diceMode, dispatch, game, isAITurn, paused, ready, setupOpen, eventAnimating, pageVisible,remote]);

  const rollHumanDice = () => {
    if(remote){if(remote.canAct)remote.send({type:"roll",value:0});return;}
    if (diceMode !== "presented" || !canHumanAct || game.phase !== "roll") return;
    const random = new Uint32Array(1);
    crypto.getRandomValues(random);
    beginDiceRoll((random[0] % 6) + 1);
  };

  const openSetup = () => {
    if(remote){router.push("/modes");return;}
    setUtilityPanel(null);
    setDetailsOpen(false);
    setDeedsOpen(false);
    clearDiceTimers();
    setDiceMode("idle");
    setPaused(true);
    setSetupOpen(true);
    setCanCancelSetup(true);
  };

  const startGame = (event: FormEvent) => {
    event.preventDefault();
    const nextSetup = {
      ...setup,
      humanName: setup.humanName.trim().slice(0, 12) || "玩家",
    };
    const next = createGame(nextSetup, secureRandom);beginLocalMatch();
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(nextSetup));
    setSetup(nextSetup);
    setGame(next);
    setEventAnimating(false);
    setDrawRequest(null);
    setSelected(0);
    setAnimatedPosition(null);
    setAiReason("");
    setSpeed(DEFAULT_GAME_SPEED);
    speedRef.current = DEFAULT_GAME_SPEED;
    clearDiceTimers();
    setDiceValue(1);
    setDiceMode("presented");
    setPaused(false);
    setSetupOpen(false);
    setCanCancelSetup(true);
  };

  const actionButtons = <>
                {game.phase === "roll" && <button className="primary-button mobile-roll-button" disabled={diceMode !== "presented"} onClick={rollHumanDice}><Dice5 size={23}/>{diceMode === "presented" ? "掷骰子" : "骰子投掷中"}</button>}
                {(canBuy || purchasePending) && (
                  <button className="primary-button" disabled={Boolean(purchasePending)} aria-busy={Boolean(purchasePending)} onClick={() => dispatch({ type: "buy" })}>
                    {purchasePending === 'syncing' ? '核对购买结果…' : purchasePending ? '购买中…' : `购买 · ${currency(purchaseOption!.price)}`}
                  </button>
                )}
                {game.phase === "decision" && canUpgrade && (
                  <button className="primary-button" onClick={() => dispatch({ type: "upgrade" })}>
                    升至 {upgradeOption!.holding.level + 1} 级 · {upgradeCost === 0 ? "免费" : currency(upgradeCost)}
                  </button>
                )}
                {game.phase === "debt" && (
                  <button
                    className="danger-button"
                    disabled={mortgageOptions.length > 0}
                    onClick={() => dispatch({ type: "bankrupt" })}
                  >
                    宣告破产
                  </button>
                )}
                {game.phase === "finished" ? (
                  <button className="primary-button" onClick={openSetup}>再来一局</button>
                ) : (
                  (game.phase === "decision" || game.phase === "end") && (
                    <button className="secondary-button" disabled={!canHumanAct} onClick={() => dispatch({ type: "end-turn" })}>
                      结束回合
                    </button>
                  )
                )}

  </>;

  if (!ready) {
    return (
      <main className="game-shell" aria-label="正在准备对局">
        <div className="game-loading-screen" role="status">
          <span />
          <p>正在读取本局</p>
        </div>
      </main>
    );
  }

  return (
    <main className="game-shell">
      {game.phase==="finished"&&<><MatchResults game={game} eliminated={remote?.eliminated??localEliminated}/>{!remote&&<button onClick={()=>router.push("/modes")}>返回大厅 · 再来一局</button>}</> }
      <header className="game-header">
        <div className="brand-lockup">
          <span className="brand-mark" aria-hidden="true"><House/></span>
          <div>
            <h1>超级地产大亨</h1>
            <p>一场属于你的城市冒险</p>
          </div>
        </div>
        <div className="header-actions">
          <div className="header-action-group">
            <button className="header-button" onClick={() => router.push("/modes")}>模式大厅</button>
            <div className="speed-control" aria-label="对局速度">
              <button className={speed === 1 ? "is-active" : ""} disabled={Boolean(remote)||game.phase === "moving" || diceMode !== "idle"} onClick={() => setSpeed(1)}>1x</button>
              <button className={speed === 2 ? "is-active" : ""} disabled={Boolean(remote)||game.phase === "moving" || diceMode !== "idle"} onClick={() => setSpeed(2)}>2x</button>
            </div>
            <button
              className="header-button"
              aria-label={paused ? "继续电脑玩家" : "暂停电脑玩家"}
              disabled={
                Boolean(remote) || !isAITurn ||
                game.phase === "finished" ||
                ["rolling", "result", "retracting"].includes(diceMode)
              }
              onClick={() => setPaused((value) => !value)}
            >
              {paused ? <Play size={17}/> : <Pause size={17}/>}
              <span className="desktop-label">{paused ? "继续 AI" : "暂停 AI"}</span>
              <span className="mobile-label">{paused ? "继续" : "暂停"}</span>
            </button>
          </div>
          <div className="header-action-group">
            <button className="header-button sound-button" aria-label={audio.settings.muted ? "开启声音" : "静音"} aria-pressed={!audio.settings.muted} onClick={audio.toggleMute} title="总声音开关">
              {audio.settings.muted ? <VolumeX size={21}/> : <Volume2 size={21}/>}
            </button>
            <button className="header-button new-game-button" aria-label="新对局" onClick={openSetup}>新对局</button>
            <button className="header-button compact-menu-button" aria-label="打开游戏菜单" onClick={() => setUtilityPanel("menu")}><Menu size={20}/></button>
          </div>
        </div>
      </header>

      <section className="game-layout" aria-hidden={setupOpen}>
          <div className="seat-strip" role="group" aria-label="玩家资金" style={{ "--seat-count": game.players.length } as CSSProperties}>
            {game.players.map((seat, index) => (
              <div
                className={`seat ${index === game.currentPlayerIndex ? "is-current" : ""} ${seat.bankrupt ? "is-bankrupt" : ""}`}
                key={seat.id}
                style={{ "--seat-color": seat.color } as CSSProperties}
              >
                <span className="seat-swatch" style={{ background: seat.color }} />
                <span className="seat-name">
                  <span className="seat-label" title={seat.name}>{seat.name}</span>
                  <small>{seat.id===viewerId?"你":seat.controller==="ai"?"电脑":"好友"}</small>
                </span>
                <AnimatedCash player={seat} transactions={game.cashTransactions} speed={speed} paused={setupOpen||Boolean(game.event)||deedsOpen||(isCompact&&detailsOpen)} />
                <span className="seat-state">
                  {seat.bankrupt
                    ? "破产"
                    : game.phase === "finished"
                      ? "结束"
                    : index === game.currentPlayerIndex
                      ? isAITurn
                        ? paused ? "已暂停" : audience === "takeover" ? "AI 托管" : "思考中"
                        : "行动中"
                      : "等待"}
                </span>
              </div>
            ))}
          </div>

        <div className="board-column">
          <div className="board-stage">
            <Board
              game={game}
              animatedPosition={animatedPosition}
              rollPlayback={remote?.playback}
              rollPending={Boolean(rollFeedback && !rollFeedback.syncing)}
              rollWaiting={Boolean(rollFeedback?.syncing)}
              onSelect={selectTile}
              inspectionIndex={inspection}
              onInspectionAnchor={anchorInspection}
              overhead={overhead}
              zoom={zoom}
              lowPower={lowPower}
              autoFocus={autoFocus}
              speed={speed}
              diceMode={diceMode}
              diceValue={diceValue}
              dicePresentation={dicePresentation}
              reducedMotion={reducedMotion}
              renderAttempt={boardAttempt}
              onDiagnosticsChange={setBoardDiagnostics}
            />
            {game.phase === "roll" && diceMode !== "idle" && (
              <div className="dice-action-layer">
                <button
                  className={`dice-action-button is-${diceMode}`}
                  disabled={diceMode !== "presented" || !canControlTurn}
                  aria-label={canControlTurn ? "掷骰子" : undefined}
                  onClick={rollHumanDice}
                >
                  <span>
                    {diceMode === "presented" && rollLabel}
                    {diceMode === "rolling" && (rollFeedback?.syncing ? "正在同步掷骰结果…" : "骰子滚动中")}
                    {diceMode === "result" && `点数 ${diceValue}`}
                    {diceMode === "retracting" && "骰子返回棋盘"}
                  </span>
                </button>
              </div>
            )}
            {pageVisible && <EventDrawer onlineDraw={remote?.eventDraw} serverOffset={remote?.serverOffset} canAct={remote ? canControlTurn : undefined} turn={audience}
              speed={speed}
              game={game}
              drawRequest={drawRequest}
              onBusyChange={setEventAnimating}
              onMortgage={(assetId) => dispatch({type:"mortgage",assetId})}
              onBankrupt={() => dispatch({type:"bankrupt"})}
              onDraw={(slot) => dispatch({ type: "draw-event", slot })}
              onChooseTarget={(assetId) => dispatch({ type: "choose-event-target", assetId })}
              onFinish={() => dispatch({ type: "finish-event" })}
            />}
            <div className="board-tools" aria-label="棋盘视角">
              <button onClick={() => setOverhead((value) => !value)}>
                {overhead ? "斜俯视" : "俯视"}
              </button>
              <button onClick={() => setAutoFocus((value) => !value)}>
                {autoFocus ? "关闭聚焦" : "自动聚焦"}
              </button>
              <button aria-label="缩小棋盘" onClick={() => setZoom((value) => Math.max(0.82, value - 0.08))}>−</button>
              <output aria-label="当前缩放">{Math.round(zoom * 100)}%</output>
              <button aria-label="放大棋盘" onClick={() => setZoom((value) => Math.min(1.45, value + 0.08))}>＋</button>
            </div>
            <div className="board-caption">
              <span>点击格位查看详情</span>
              <span>起点箭头为前进方向</span>
            </div>
          </div>
          <div className="board-selection" aria-live="polite">
            <div><span className="selection-swatch" style={{ background: selectedOwnership.border }} /><strong>{selectedTile.name}</strong><span>{selectedOwnership.label || typeLabels[selectedTile.type]}</span>{selectedAsset && <b>{currency(selectedAsset.price)}</b>}</div>
            <button onClick={() => selectTile(selected)} aria-label={`查看${selectedTile.name}卡面详情`}>查看卡面 <span aria-hidden="true">↗</span></button>
          </div>
          <div className="board-mode-controls" aria-label="立体地图状态">
            {boardDiagnostics&&!['ready','loading'].includes(boardDiagnostics.phase)&&<button className="board-retry" onClick={()=>setBoardAttempt(n=>n+1)}>重试立体</button>}
            <span role="status">{boardDiagnostics?boardPhaseLabels[boardDiagnostics.phase]:'等待棋盘启动'}</span>
          </div>
        </div>

        <aside className="control-rail">
          <section className="turn-card">
            <div className="turn-card-kicker">当前回合</div>
            <div className="turn-meta">
              <span className="turn-swatch" style={{ background: player.color }} />
              <span>{phaseLabels[game.phase]}</span>
              <span className="turn-index">{game.currentPlayerIndex + 1}/{game.players.length}</span>
            </div>
            <h2>{game.phase === "finished" ? "本局结束" : isViewerTurn ? "你的回合" : `${player.name}的回合`}</h2>
            <p className="turn-copy">
              {game.phase === "finished" ? "本局胜负已决。" : diceMode === "presented"
                ? isAITurn
                  ? paused ? "AI 已暂停，继续后会自动投掷。" : "电脑的骰子已放大，即将自动投掷。"
                  : canControlTurn ? "点击地图中央放大的骰子，确定本次点数。" : rollLabel
                : diceMode === "rolling"
                  ? rollFeedback?.syncing ? "正在同步掷骰结果…" : "骰子正在旋转，游戏将在收回骰子后才开始移动。"
                  : diceMode === "result"
                    ? `本次掷出 ${diceValue} 点。`
                    : diceMode === "retracting"
                      ? "点数已确定，棋子即将出发。"
                      : game.phase === "moving"
                ? `骰子为 ${game.dice}，正在逐格移动。`
                : game.phase === "event"
                ? isAITurn
                  ? aiReason || "电脑正在处理事件卡。"
                  : canControlTurn ? "从牌背中选择一张，查看本次事件。" : waitingForPlayer
                : isAITurn
                ? aiReason || (paused ? "AI 已暂停，点击继续执行。" : "电脑正在读取局面并选择下一步。")
                : !canControlTurn
                ? waitingForPlayer
                : game.phase === "roll"
                  ? "掷出骰子，沿原版路线前进。"
                  : game.phase === "decision"
                      ? `你停在${BOARD[player.position].name}，选择本次行动。`
                      : game.phase === "end"
                        ? "完成结算后，将回合交给下一位玩家。"
                        : game.phase === "debt"
                          ? `需要支付 ${currency(game.debt?.amount ?? 0)}。`
                          : "本局胜负已决。"}
            </p>

            {isAITurn && game.phase !== "finished" && (
              <div className={`ai-progress ${paused ? "is-paused" : ""}`}>
                <span />
                <strong>{paused ? "自动操作已暂停" : audience === "takeover" ? "AI 托管中" : "AI 自动操作中"}</strong>
                <small>{speed}x 速度</small>
              </div>
            )}

            {(canHumanAct || purchasePending)&&<div className="primary-actions desktop-turn-actions">{actionButtons}</div>}

            {canHumanAct && game.phase === "debt" && mortgageOptions.length > 0 && (
              <div className="debt-block">
                <span>抵押地产筹集资金</span>
                {mortgageOptions.map(({ assetId, asset }) => (
                  <button key={assetId} onClick={() => dispatch({ type: "mortgage", assetId })}>
                    {asset.name} · {currency(asset.mortgage ?? 0)}
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="portfolio-card">
            <button className="owned-deeds-trigger" onClick={() => setDeedsOpen(true)}><span>我的地契</span><strong>{Object.values(game.holdings).filter(h=>h.ownerId===viewerId).length} 张 <i>↗</i></strong></button>
            <button className="portfolio-preview" onClick={() => setDeedsOpen(true)} aria-label="展开我的地契">
              {Object.keys(game.holdings).filter(id=>game.holdings[id].ownerId===viewerId).slice(0,4).map((id,i)=><span key={id} style={{"--card-index":i} as CSSProperties}><GameCard assetId={id} preview/></span>)}
              {!Object.values(game.holdings).some(h=>h.ownerId===viewerId)&&<span className="portfolio-empty"><House size={28}/><span>第一份地契，等你收入囊中</span></span>}
            </button>
          </section>
          {inspection!==null&&createPortal(<section key={inspection} ref={cardRef} id="tile-details" className={`tile-card property-popover ${cardClosing?'is-closing':''}`} role="dialog" aria-label={`${selectedTile.name}卡面详情`} onClick={e=>{if(!(e.target as HTMLElement).closest('button,a,input'))closeInspection();}}>
            <button className="property-close" onClick={closeInspection} aria-label="收起卡面详情">收起 ×</button>
            <div className="tile-title-row">
              <div>
                <span>{typeLabels[selectedTile.type]}</span>
                <h2 id="tile-details-title">{selectedTile.name}</h2>
              </div>
              <span className="tile-number">{String((inspection ?? selected) + 1).padStart(2, "0")}</span>
            </div>
            {selectedAsset ? (
              <>
                <GameCard assetId={selectedAsset.id} mortgage={showMortgage}/>
                {selectedAsset.mortgage !== null && <button className="card-face-toggle" onClick={() => setShowMortgage(v=>!v)}>{showMortgage?'查看地契正面':'查看抵押卡面'}</button>}
                <div className="asset-numbers">
                  <div><span>售价</span><strong>{currency(selectedAsset.price)}</strong></div>
                  {selectedAsset.kind === "property" && (
                    <>
                      <div><span>当前租金</span><strong>{currency(selectedAsset.rents[selectedHolding?.level ?? 0])}</strong></div>
                      <div><span>升级费用</span><strong>{(selectedHolding?.level??0)>=3?"已满级":selectedUpgradeCost===0?"免费":currency(selectedUpgradeCost)}</strong></div>
                      <div><span>下级租金</span><strong>{(selectedHolding?.level??0)>=3?"已满级":currency(selectedAsset.rents[(selectedHolding?.level??0)+1])}</strong></div>
                      <div><span>抵押额</span><strong>{selectedAsset.mortgage === null ? "资料待补" : currency(selectedAsset.mortgage)}</strong></div>
                    </>
                  )}
                </div>
                {selectedHolding && (
                  <div className="holding-line">
                    <span style={{ background: game.players.find((candidate) => candidate.id === selectedHolding.ownerId)?.color }} />
                    {game.players.find((candidate) => candidate.id === selectedHolding.ownerId)?.name}
                    {selectedAsset.kind === "property" && ` · ${selectedHolding.level === 0 ? "空地" : `${selectedHolding.level}级`}`}
                    {selectedHolding.mortgaged && " · 已抵押"}
                  </div>
                )}
                {canHumanAct &&
                  selectedHolding?.ownerId === player.id &&
                  ["roll", "decision", "end"].includes(game.phase) && (
                  <div className="asset-actions">
                    {selectedAsset.kind === "property" && !selectedHolding.mortgaged && selectedAsset.mortgage !== null && (
                      <button onClick={() => dispatch({ type: "mortgage", assetId: selectedAsset.id })}>
                        抵押 · {currency(selectedAsset.mortgage)}
                      </button>
                    )}
                    {selectedHolding.mortgaged && selectedAsset.mortgage !== null && (
                      <button
                        disabled={player.cash < selectedAsset.mortgage + selectedAsset.price * 0.1}
                        onClick={() => dispatch({ type: "redeem", assetId: selectedAsset.id })}
                      >
                        赎回 · {currency(selectedAsset.mortgage + Math.round(selectedAsset.price * 0.1))}
                      </button>
                    )}
                  </div>
                )}
                {selectedAsset.description && <p className="asset-description">{selectedAsset.description}</p>}
              </>
            ) : (
              <div className="special-explainer">
                <p>
                  {selectedTile.type === "start" && "向前经过或正好停在起点时，领取 3000 元。"}
                  {selectedTile.type === "go-to-prison" && "立即进入监狱，并在下一次轮到时停留一轮。"}
                  {selectedTile.type === "prison" && "路过或直接掷骰到达时正常收租和领取奖励；只有被送入监狱时才受限制，并跳过一轮行动。"}
                  {selectedTile.type === "tax" && "每块地产缴税 300 元；拥有至少两项投资时，额外缴纳 1000 元。"}
                  {selectedTile.type === "reward" && "获得投资项目数量 × 500 元。地图上与缴税的税务中心是不同地点。"}
                  {selectedTile.type === "park" && "拾到 300 元。"}
                  {selectedTile.type === "news" && "到达后从新闻牌堆抽取 1 张卡；电视台所有者同时获得 200 元。"}
                  {selectedTile.type === "chance" && "到达后从运气牌堆抽取 1 张卡，并立即按卡面效果结算。"}
                </p>
              </div>
            )}
          </section>,document.body)}

        </aside>

      </section>

      <nav className="utility-dock" aria-label="对局工具"><button onClick={()=>setUtilityPanel("logs")}><ScrollText size={17}/>本局记录<span>{game.logs.length}</span></button><button onClick={()=>setUtilityPanel("sound")}><SlidersHorizontal size={17}/>声音设置</button><button onClick={()=>setUtilityPanel("settings")}><Settings2 size={17}/>对局设置</button><button onClick={()=>setUtilityPanel("account")}><UserRound size={17}/>账号设置</button></nav>
      {utilityPanel&&<GameUtilityPanel panel={utilityPanel} onPanelChange={setUtilityPanel} onClose={closeUtility} game={game} audio={audio} lowPower={lowPower} onLowPowerChange={setLowPower} onNewGame={openSetup} diagnostics={<BoardDiagnosticsPanel diagnostics={boardDiagnostics} syncRttMs={remote?.syncRttMs}/>} difficulty={difficultyLabels[activeAIDifficulty]}/>}
      {(canHumanAct || purchasePending)&&!setupOpen&&!deedsOpen&&!detailsOpen&&!utilityPanel&&['roll','decision','end','debt','finished'].includes(game.phase)&&<div className="mobile-turn-actions" role="group" aria-label="本回合操作"><div className="mobile-action-context">{player.name} · {BOARD[player.position].name}</div><div className="primary-actions">{actionButtons}</div></div>}
      {deedsOpen && <OwnedDeeds viewerId={viewerId} game={game} onClose={closeDeeds}/>}
      {setupOpen && (
        <div className="setup-backdrop" role="presentation">
          <SetupForm setup={setup} setSetup={setSetup} formRef={setupRef} onSubmit={startGame}
            onResume={canCancelSetup ? () => {
              setSetupOpen(false);
              setPaused(false);
              if (game.phase === "roll") setDiceMode("presented");
            } : undefined} />
        </div>
      )}
    </main>
  );
}
