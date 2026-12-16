export const DESIGN_WIDTH=390;
export const DESIGN_HEIGHT=DESIGN_WIDTH*16/9;
export function fitGame(width:number,height:number){return Math.max(.001,Math.min(width/DESIGN_WIDTH,height/DESIGN_HEIGHT));}
export function gameScale(){return Number(document.documentElement.style.getPropertyValue('--game-scale'))||1;}
export function gameRoot(){return document.querySelector<HTMLElement>('.game-shell')??document.body;}
export function localPoint(x:number,y:number,root:HTMLElement=gameRoot()){const r=root.getBoundingClientRect(),s=gameScale();return {x:(x-r.left)/s,y:(y-r.top)/s};}
export function dockGeometry(dock:HTMLElement,target:HTMLElement){
 const d=dock.getBoundingClientRect(),root=gameRoot().getBoundingClientRect(),s=gameScale(),w=target.offsetWidth,h=target.offsetHeight;
 return {x:(d.left+d.width/2-root.left-root.width/2)/s,y:(d.top+d.height/2-root.top-root.height/2)/s,sx:d.width/s/w,sy:d.height/s/h};
}
