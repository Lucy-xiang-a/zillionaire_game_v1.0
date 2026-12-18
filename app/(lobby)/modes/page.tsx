import {redirect} from 'next/navigation';
import {hasGameSession} from '@/lib/server/game-account-session';
import ModeLobby from '@/components/entry/mode-lobby';
export const dynamic='force-dynamic';
export default async function Page(){if(!await hasGameSession())redirect('/');return <ModeLobby/>;}
