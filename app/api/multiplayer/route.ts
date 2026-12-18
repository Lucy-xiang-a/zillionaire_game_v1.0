import {multiplayerApi} from '@/lib/server/multiplayer';
import {tunnelBrowserRequest} from '@/lib/server/tunnel-request';
export const dynamic='force-dynamic';
export async function POST(req:Request){return multiplayerApi(tunnelBrowserRequest(req));}
