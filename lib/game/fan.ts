export function fanPose(index:number,count:number){
 const position=count<=1?0:(index-(count-1)/2)/Math.max(1,(count-1)/2);
 const angle=position*Math.min(23,Math.max(7,count*2.8));
 const radians=angle*Math.PI/180;
 return {angle,x:Math.sin(radians)*175,y:(1-Math.cos(radians))*175};
}
