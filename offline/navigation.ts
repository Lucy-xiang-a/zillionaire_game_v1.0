import { PageTransitionController } from '../lib/page-transition';
import {routeTo} from './router';
export const pageTransition=new PageTransitionController();
export const navigatePage=(destination:string,navigate:()=>void|Promise<void>,onFailure?:()=>void)=>pageTransition.begin(destination,navigate,onFailure);
export const replaceWithLogin=(onFailure?:()=>void)=>pageTransition.redirect('/',()=>routeTo('/'),onFailure);
export const clearPageHandoff=()=>{};
