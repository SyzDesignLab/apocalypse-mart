import {useCallback,useEffect,useLayoutEffect,useRef,useState,type RefObject,type PointerEvent} from 'react';
import {gameScale} from '../../../components/layout/gameViewport';
type Point={x:number;y:number};
const clamp=(value:number)=>Math.max(1,Math.min(2.5,value));
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
const midpoint=(a:Point,b:Point):Point=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
export function useNightCamera(enabled:boolean,stage:RefObject<HTMLDivElement|null>,cancelEquipmentDrag:()=>void){
 const [zoom,setZoom]=useState(1),[size,setSize]=useState({width:376,height:460});
 const current=useRef(1),points=useRef(new Map<number,Point>()),pan=useRef(false),candidate=useRef<Point|null>(null),pinch=useRef<{distance:number;startZoom:number;mid:Point}|null>(null);
 const pending=useRef<{left:number;top:number}|null>(null);
 useLayoutEffect(()=>{
  if(!enabled||!stage.current)return;
  const el=stage.current;
  const update=()=>{const width=el.clientWidth,height=el.clientHeight;if(width>0&&height>0)setSize(old=>old.width===width&&old.height===height?old:{width,height});};
  update();const observer=new ResizeObserver(update);observer.observe(el);return()=>observer.disconnect();
 },[enabled,stage]);
 function changeZoom(value:number,from:Point,to=from){
  const el=stage.current,next=clamp(value),old=current.current;if(!el)return;
  const rect=el.getBoundingClientRect(),scale=gameScale(),dx=(from.x-rect.left)/scale,dy=(from.y-rect.top)/scale;
  const left=((pending.current?.left??el.scrollLeft)+dx)*next/old-(to.x-rect.left)/scale;
  const top=((pending.current?.top??el.scrollTop)+dy)*next/old-(to.y-rect.top)/scale;
  if(next===old&&!pending.current){el.scrollLeft=left;el.scrollTop=top;return;}
  pending.current={left,top};current.current=next;setZoom(next);
 }
 useLayoutEffect(()=>{const el=stage.current;if(el&&pending.current){el.scrollLeft=pending.current.left;el.scrollTop=pending.current.top;pending.current=null;}},[zoom,stage]);
 useEffect(()=>{
  if(!enabled||!stage.current)return;
  const el=stage.current;
  const wheel=(e:WheelEvent)=>{
   e.preventDefault();if(!e.deltaY)return;
   const next=clamp(current.current*Math.pow(1.25,Math.max(-1,Math.min(1,-e.deltaY/100))));
   if(next===current.current)return;
   const rect=el.getBoundingClientRect(),scale=gameScale(),dx=(e.clientX-rect.left)/scale,dy=(e.clientY-rect.top)/scale;
   pending.current={left:((pending.current?.left??el.scrollLeft)+dx)*next/current.current-dx,top:((pending.current?.top??el.scrollTop)+dy)*next/current.current-dy};
   current.current=next;setZoom(next);
  };
  el.addEventListener('wheel',wheel,{passive:false});return()=>el.removeEventListener('wheel',wheel);
 },[enabled,stage]);
 function capture(el:HTMLDivElement,id:number){try{el.setPointerCapture(id);}catch{/* synthetic or ended pointer */}}
 function down(e:PointerEvent<HTMLDivElement>){
  if(!enabled||e.button!==0)return;
  const el=stage.current;if(!el)return;
  const point={x:e.clientX,y:e.clientY};points.current.set(e.pointerId,point);
  if(points.current.size===2){
   const [a,c]=[...points.current.values()];pinch.current={distance:Math.max(1,distance(a!,c!)),startZoom:current.current,mid:midpoint(a!,c!)};
   pan.current=false;candidate.current=null;cancelEquipmentDrag();
   for(const id of points.current.keys())capture(el,id);
   e.stopPropagation();e.preventDefault();
  }else if(points.current.size===1){
   pan.current=false;candidate.current=e.target instanceof Element&&e.target.closest('[data-camera-equipment-drag="true"]')?null:point;
  }
 }
 function move(e:PointerEvent<HTMLDivElement>){
  if(!enabled)return;
  const old=points.current.get(e.pointerId),el=stage.current;if(!old||!el)return;
  const next={x:e.clientX,y:e.clientY};points.current.set(e.pointerId,next);
  if(pinch.current&&points.current.size>=2){
   const [a,c]=[...points.current.values()],mid=midpoint(a!,c!),dist=Math.max(1,distance(a!,c!));
   changeZoom(pinch.current.startZoom*dist/pinch.current.distance,pinch.current.mid,mid);pinch.current.mid=mid;e.stopPropagation();e.preventDefault();
  }else if(points.current.size===1&&(pan.current||candidate.current&&distance(candidate.current,next)>=6*gameScale())){
   const origin=pan.current?old:candidate.current!;
   if(!pan.current){pan.current=true;cancelEquipmentDrag();capture(el,e.pointerId);}
   el.scrollLeft-=(next.x-origin.x)/gameScale();el.scrollTop-=(next.y-origin.y)/gameScale();e.stopPropagation();e.preventDefault();
  }
 }
 function end(e:PointerEvent<HTMLDivElement>){
  if(!enabled)return;
  const wasGesture=!!pinch.current||pan.current;points.current.delete(e.pointerId);
  if(points.current.size<2)pinch.current=null;
  if(!points.current.size){pan.current=false;candidate.current=null;}else if(wasGesture)pan.current=true;
  if(wasGesture)e.stopPropagation();
 }
 const reset=useCallback(()=>{const el=stage.current;current.current=1;pending.current=null;setZoom(1);if(el){el.scrollLeft=0;el.scrollTop=0;}},[stage]);
 return {zoom,size,reset,handlers:{onPointerDownCapture:down,onPointerMoveCapture:move,onPointerUpCapture:end,onPointerCancelCapture:end}};
}
