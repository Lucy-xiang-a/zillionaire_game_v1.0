import {redirect} from 'next/navigation';
import {hasGameSession} from '@/lib/server/game-account-session';
import OnlineScreen from '@/components/game/online-screen';
export const dynamic='force-dynamic';
export default async function Page(){if(!await hasGameSession())redirect('/');return <OnlineScreen/>;}
