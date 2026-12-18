import { redirect } from "next/navigation";
import { hasGameSession } from "@/lib/server/game-account-session";
import LobbySetup from "@/components/entry/lobby-setup";
export const dynamic = "force-dynamic";
export default async function SetupPage() {
  if (!(await hasGameSession())) redirect("/");
  return <LobbySetup/>;
}
