import {redirect} from 'next/navigation';
import {hasGameSession} from '@/lib/server/game-account-session';
import RecordsScreen from '@/components/entry/records-screen';
export const dynamic='force-dynamic';
export default async function Page(){if(!await hasGameSession())redirect('/');return <RecordsScreen/>;}
