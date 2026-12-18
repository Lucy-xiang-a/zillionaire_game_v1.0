import {
  currentPlayer,
  getMortgageOptions,
  getPurchaseOption,
  getRedeemOptions,
  getUpgradeCost,
  getUpgradeOption,
  type AIDifficulty,
  type GameAction,
  type GameState,
} from "./engine.ts";
import { ASSETS } from "./data.ts";
import { EVENT_CARDS_BY_ID } from "./event-cards.ts";

type DifficultyProfile = {
  purchaseReserve: number;
  upgradeReserve: number;
  purchaseChance: number;
  upgradeChance: number;
};

const DIFFICULTY: Record<AIDifficulty, DifficultyProfile> = {
  easy: {
    purchaseReserve: 2_000,
    upgradeReserve: 3_500,
    purchaseChance: 0.65,
    upgradeChance: 0.5,
  },
  standard: {
    purchaseReserve: 1_200,
    upgradeReserve: 2_500,
    purchaseChance: 1,
    upgradeChance: 1,
  },
  hard: {
    purchaseReserve: 500,
    upgradeReserve: 1_800,
    purchaseChance: 1,
    upgradeChance: 1,
  },
};

export type AIDecision = {
  action: GameAction;
  reason: string;
};

function rollDie(random: () => number): number {
  return Math.min(6, Math.max(1, Math.floor(random() * 6) + 1));
}

function endTurn(reason: string): AIDecision {
  return { action: { type: "end-turn" }, reason };
}

/**
 * Selects one legal next action for the current AI player.
 * The caller applies the action through reduceGame and owns animation timing.
 */
export function chooseAIAction(
  state: GameState,
  random: () => number = Math.random,
): AIDecision | null {
  const player = currentPlayer(state);
  if (player.controller !== "ai" || player.bankrupt) return null;
  const profile = DIFFICULTY[player.aiDifficulty ?? "standard"];

  if (state.phase === "roll") {
    const affordableRedemption = getRedeemOptions(state)
      .map((option) => ({
        ...option,
        cost: (option.asset.mortgage ?? 0) + Math.round(option.asset.price * 0.1),
      }))
      .filter((option) => player.cash - option.cost >= 3_000)
      .sort((left, right) =>
        (left.asset.rents[left.holding.level] / (left.asset.mortgage || 1)) -
        (right.asset.rents[right.holding.level] / (right.asset.mortgage || 1)));

    const redeem = affordableRedemption[0];
    if (redeem) {
      return {
        action: { type: "redeem", assetId: redeem.assetId },
        reason: `现金安全，赎回${redeem.asset.name}`,
      };
    }

    return {
      action: { type: "roll", value: rollDie(random) },
      reason: "掷骰子，准备移动",
    };
  }

  if (state.phase === "debt") {
    const candidates = getMortgageOptions(state).sort((left, right) => {
      const leftRatio = left.asset.rents[left.holding.level] / (left.asset.mortgage || 1);
      const rightRatio = right.asset.rents[right.holding.level] / (right.asset.mortgage || 1);
      return leftRatio - rightRatio;
    });
    const mortgage = candidates[0];
    if (mortgage) {
      return {
        action: { type: "mortgage", assetId: mortgage.assetId },
        reason: `为支付${state.debt?.reason ?? "债务"}抵押${mortgage.asset.name}`,
      };
    }
    return {
      action: { type: "bankrupt" },
      reason: "没有可抵押地产，只能宣告破产",
    };
  }

  if (state.phase === "event" && state.event) {
    if (state.event.stage === "draw") {
      const cardCount = state.decks[state.event.deck].drawPile.length ||
        state.decks[state.event.deck].discard.length;
      const slot = Math.min(cardCount - 1, Math.max(0, Math.floor(random() * cardCount)));
      return {
        action: { type: "draw-event", slot },
        reason: `抽取一张${state.event.deck === "news" ? "新闻" : "运气"}卡`,
      };
    }
    if (state.event.stage === "target") {
      const options = (state.event.targetAssetIds ?? [])
        .map((assetId) => ({ assetId, asset: ASSETS[assetId], holding: state.holdings[assetId] }))
        .filter((option) => option.asset && option.holding);
      const card = state.event.cardId ? EVENT_CARDS_BY_ID[state.event.cardId] : undefined;
      const target = options.sort((left, right) => {
        const leftRent = left.asset.rents[left.holding.level] ?? 0;
        const rightRent = right.asset.rents[right.holding.level] ?? 0;
        return card?.effect.kind === "targetLevel" && card.effect.delta > 0
          ? rightRent - leftRent
          : leftRent - rightRent;
      })[0];
      if (target) {
        return {
          action: { type: "choose-event-target", assetId: target.assetId },
          reason: `${card?.title ?? "事件"}：选择${target.asset.name}`,
        };
      }
    }
    if (state.event.stage === "revealed") {
      return {
        action: { type: "finish-event" },
        reason: "确认卡牌结果，继续回合",
      };
    }
  }

  if (state.phase === "decision") {
    const purchase = getPurchaseOption(state);
    if (purchase) {
      if (
        player.cash - purchase.price >= profile.purchaseReserve &&
        random() < profile.purchaseChance
      ) {
        return {
          action: { type: "buy" },
          reason: `现金安全，购买${purchase.name}`,
        };
      }
      return endTurn(`购买${purchase.name}会压缩现金储备，放弃购买`);
    }

    const upgrade = getUpgradeOption(state);
    if (upgrade) {
      const upgradeCost = getUpgradeCost(state, upgrade.assetId, player.id);
      const rentGain =
        (upgrade.asset.rents[upgrade.holding.level + 1] ?? 0) -
        upgrade.asset.rents[upgrade.holding.level];
      if (
        rentGain > 0 &&
        player.cash - upgradeCost >= profile.upgradeReserve &&
        random() < profile.upgradeChance
      ) {
        return {
          action: { type: "upgrade" },
          reason: upgradeCost === 0
            ? `建筑公司免去升级费，升级${upgrade.asset.name}`
            : `租金可增加${rentGain}，升级${upgrade.asset.name}`,
        };
      }
      return endTurn(`保留现金，暂缓升级${upgrade.asset.name}`);
    }
    return endTurn("当前落点没有可执行的购买或升级");
  }

  if (state.phase === "end") {
    return endTurn("完成结算，交出回合");
  }

  return null;
}
