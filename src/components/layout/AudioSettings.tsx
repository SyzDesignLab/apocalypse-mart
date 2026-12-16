import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {gameAudio} from '../../services/audio/gameAudio';
export function AudioSettingsButton(){
 const [open,setOpen]=useState(false),ref=useRef<HTMLDialogElement>(null);
 const p=useSyncExternalStore(gameAudio.subscribe,gameAudio.snapshot);
 useEffect(()=>{const d=ref.current;if(!open||!d)return;d.showModal();return()=>{if(d.open)d.close();};},[open]);
 return <><button type="button" className="action audio-settings-button" onClick={()=>setOpen(true)}>音量設定</button>{open&&<dialog ref={ref} className="audio-settings-dialog" aria-label="音量設定" onCancel={e=>{e.preventDefault();setOpen(false);}}><h2>音量設定</h2><div className="audio-settings">{([['master','主音量'],['music','背景音樂'],['sfx','遊戲音效'],['ambient','環境音效']] as const).map(([k,label])=><label key={k}><span>{label}<output>{p[k]}%</output></span><input type="range" min="0" max="100" value={p[k]} aria-label={label} onChange={e=>gameAudio.set({[k]:Number(e.target.value)})}/></label>)}<label className="audio-mute"><input type="checkbox" checked={p.muted} onChange={e=>gameAudio.set({muted:e.target.checked})}/>全部靜音</label><button className="action" onClick={()=>gameAudio.cue('checkout')}>試聽音效</button><button className="action" onClick={()=>setOpen(false)}>返回遊戲</button></div></dialog>}</>;
}
