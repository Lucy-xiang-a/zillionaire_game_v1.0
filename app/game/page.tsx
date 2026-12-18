import { redirect } from "next/navigation";
import { hasGameSession } from "@/lib/server/game-account-session";
import GameScreen from "@/components/game/game-screen";
export const dynamic = "force-dynamic";
export default async function GamePage() {
  if (!(await hasGameSession())) redirect("/");
  return <GameScreen/>;
}
