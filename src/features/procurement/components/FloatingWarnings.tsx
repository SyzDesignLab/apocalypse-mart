import {gameRoot,localPoint} from '../../../components/layout/gameViewport';
import {gameAudio} from '../../../services/audio/gameAudio';
import {useRef,useState,type MouseEvent} from 'react';
import {createPortal} from 'react-dom';
import './floatingWarnings.css';
type Warning={id:number;message:string;x:number;y:number};
export function useFloatingWarnings(){
 const [warnings,setWarnings]=useState<Warning[]>([]);
 const sequence=useRef(0);
 const [portalTarget,setPortalTarget]=useState<HTMLElement|null>(null);
 function show(event:MouseEvent<HTMLButtonElement>,messages:string[]){
  if(!messages.length)return;
  // Native modal dialogs are above body portals. Render warnings inside the active dialog.
  const root=event.currentTarget.closest<HTMLDialogElement>('dialog[open]')??gameRoot();setPortalTarget(root);gameAudio.cue('error');
  const rect=event.currentTarget.getBoundingClientRect();
  const x=event.detail===0?rect.left+rect.width/2:event.clientX;
  const y=event.detail===0?rect.top+rect.height/2:event.clientY;
  const local=localPoint(x,y,root);const batch=messages.map((message,i)=>({id:++sequence.current,message,x:Math.max(64,Math.min(root.clientWidth-64,local.x)),y:Math.max(24,local.y-i*24)}));
  setWarnings(old=>[...old,...batch]);
 }
 const layer=createPortal(<div className="floating-warnings" aria-live="polite">{warnings.map(w=><span key={w.id} data-testid="floating-warning" className="floating-warning" style={{left:w.x,top:w.y}} onAnimationEnd={()=>setWarnings(old=>old.filter(item=>item.id!==w.id))}>{w.message}</span>)}</div>,portalTarget?.isConnected?portalTarget:gameRoot());
 return {show,layer};
}
