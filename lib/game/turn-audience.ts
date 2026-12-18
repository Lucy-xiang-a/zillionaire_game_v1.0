export type TurnAudience = "you" | "friend" | "ai" | "takeover";

export function turnAudience(
  player: { id: string; controller: "human" | "ai" },
  viewerId: string | undefined,
  delegated = false,
): TurnAudience {
  if (player.controller === "ai") return "ai";
  if (delegated) return "takeover";
  return player.id === viewerId ? "you" : "friend";
}
