/** Screen-space placement only; never changes the board camera or game state. */
export function inspectionPlacement(x:number,y:number,width:number,height:number,vw:number,vh:number,ox=0,oy=0){
  const left=Math.max(ox+12,Math.min(x-width/2,ox+vw-width-12));
  const top=Math.max(oy+12,Math.min(y-height-26,oy+vh-height-12));
  return {left,top,dx:x-left-width/2,dy:y-top-height*.85};
}

export function isTileTap(start:{x:number;y:number}|null,x:number,y:number){return Boolean(start&&Math.hypot(x-start.x,y-start.y)<=8);}
