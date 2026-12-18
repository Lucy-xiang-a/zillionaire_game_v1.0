import { getChatGPTUser } from "@/app/chatgpt-auth";
import { getGameAccountStore } from "@/lib/server/game-account-session";
import { handleGameAccount } from "@/lib/server/game-credentials";
import { tunnelBrowserRequest } from "@/lib/server/tunnel-request";

export const dynamic = "force-dynamic";
async function serve(request: Request) {
  const user = await getChatGPTUser();
  return handleGameAccount(tunnelBrowserRequest(request),user?.userId??null,getGameAccountStore);
}
export async function GET(request: Request) { return serve(request); }
export async function POST(request: Request) { return serve(request); }
