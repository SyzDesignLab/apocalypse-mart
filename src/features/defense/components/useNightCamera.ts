import {useEffect,useLayoutEffect,useRef,useState,type RefObject,type PointerEvent} from 'react';
import {gameScale} from '../../../components/layout/gameViewport';
type Point={x:number;y:number};
const clamp=(value:number)=>Math.max(1,Math.min(2.5,value));
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
export function useNightCamera(enabled:boolean,stage:RefObject<HTMLDivElement|null>,cancelEquipmentDrag:()=>void){
 const [zoom,setZoom]=useState(1),[size,setSize]=useState({width:376,height:460});
 const current=useRef(1),points=useRef(new Map<number,Point>()),pan=useRef(false),pinch=useRef<{distance:number;zoom:number}|null>(null);
 const pending=useRef<{left:number;top:number}|null>(null);
 useLayoutEffect(()=>{
  if(!enabled||!stage.current)return;
  const el=stage.current;
  const update=()=>{const width=el.clientWidth,height=el.clientHeight;if(width>0&&height>0)setSize(old=>old.width===width&&old.height===height?old:{width,height});};
  update();const observer=new ResizeObserver(update);observer.observe(el);return()=>observer.disconnect();
 },[enabled,stage]);
 function changeZoom(value:number,x?:number,y?:number){
  const el=stage.current,next=clamp(value),old=current.current;
  if(!el||next===old)return;
  const rect=el.getBoundingClientRect(),scale=gameScale();
  const dx=x===undefined?el.clientWidth/2:(x-rect.left)/scale,dy=y===undefined?el.clientHeight/2:(y-rect.top)/scale;
  pending.current={left:(el.scrollLeft+dx)*next/old-dx,top:(el.scrollTop+dy)*next/old-dy};
  current.current=next;setZoom(next);
 }
 useLayoutEffect(()=>{const el=stage.current;if(el&&pending.current){el.scrollLeft=pending.current.left;el.scrollTop=pending.current.top;pending.current=null;}},[zoom,stage]);
 useEffect(()=>{
  if(!enabled||!stage.current)return;
  const el=stage.current;
  const wheel=(e:WheelEvent)=>{e.preventDefault();const next=clamp(current.current*(e.deltaY<0?1.12:1/1.12));if(next===current.current)return;const rect=el.getBoundingClientRect(),scale=gameScale(),dx=(e.clientX-rect.left)/scale,dy=(e.clientY-rect.top)/scale;pending.current={left:(el.scrollLeft+dx)*next/current.current-dx,top:(el.scrollTop+dy)*next/current.current-dy};current.current=next;setZoom(next);};
  el.addEventListener('wheel',wheel,{passive:false});return()=>el.removeEventListener('wheel',wheel);
 },[enabled,stage]);
 function down(e:PointerEvent<HTMLDivElement>){
  if(!enabled||e.button!==0)return;
  const el=stage.current;if(!el)return;
  points.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(points.current.size===2){
   const [a,b]=[...points.current.values()];pinch.current={distance:Math.max(1,distance(a!,b!)),zoom:current.current};pan.current=false;cancelEquipmentDrag();
   for(const id of points.current.keys())try{el.setPointerCapture(id);}catch{/* pointer already ended */}
   e.stopPropagation();e.preventDefault();
  }else if(points.current.size===1&&!(e.target instanceof Element&&e.target.closest('button'))){
   pan.current=true;try{el.setPointerCapture(e.pointerId);}catch{/* pointer is no longer active */}
  }
 }
 function move(e:PointerEvent<HTMLDivElement>){
  if(!enabled)return;
  const previous=points.current.get(e.pointerId),el=stage.current;if(!previous||!el)return;
  const next={x:e.clientX,y:e.clientY};points.current.set(e.pointerId,next);
  if(pinch.current&&points.current.size>=2){
   const [a,b]=[...points.current.values()];changeZoom(pinch.current.zoom*distance(a!,b!)/pinch.current.distance,(a!.x+b!.x)/2,(a!.y+b!.y)/2);e.stopPropagation();e.preventDefault();
  }else if(pan.current){
   el.scrollLeft-=(next.x-previous.x)/gameScale();el.scrollTop-=(next.y-previous.y)/gameScale();e.stopPropagation();e.preventDefault();
  }
 }
 function end(e:PointerEvent<HTMLDivElement>){
  if(!enabled)return;
  const wasGesture=!!pinch.current||pan.current;points.current.delete(e.pointerId);
  if(points.current.size<2)pinch.current=null;
  if(!points.current.size)pan.current=false;else if(wasGesture)pan.current=true;
  if(wasGesture)e.stopPropagation();
 }
 function reset(){const el=stage.current;current.current=1;pending.current={left:0,top:0};setZoom(1);if(el){el.scrollLeft=0;el.scrollTop=0;}}
 return {zoom,size,zoomIn:()=>changeZoom(current.current+.25),zoomOut:()=>changeZoom(current.current-.25),reset,handlers:{onPointerDownCapture:down,onPointerMoveCapture:move,onPointerUpCapture:end,onPointerCancelCapture:end}};
}
