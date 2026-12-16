import {AudioSettingsButton} from '../../../components/layout/AudioSettings';
import {useEffect,useRef,useState} from 'react';
export function DaySettings({pending,onAdvance,onMenu}:{pending:boolean;onAdvance:()=>void;onMenu:()=>void}){
 const [open,setOpen]=useState(false);const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=ref.current;if(!open||!d)return;d.showModal();return()=>{if(d.open)d.close();};},[open]);
 return <div className="day-toolbar" data-testid="day-toolbar"><button className="action gear-button" aria-label="設定" onClick={()=>setOpen(true)}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M10 2h4l.6 3 2 .9 2.7-1.5 2.8 2.8-1.5 2.7.9 2.1 3 .6v4l-3 .6-.9 2.1 1.5 2.7-2.8 2.8-2.7-1.5-2 .9-.6 3h-4l-.6-3-2-.9-2.7 1.5-2.8-2.8 1.5-2.7-.9-2.1-3-.6v-4l3-.6.9-2.1-1.5-2.7L4 4.4l2.7 1.5 2-.9z" transform="translate(2 0) scale(.8)"/><circle cx="12" cy="12" r="3"/></svg></button>
 {open&&<dialog ref={ref} className="day-dialog" aria-label="營業設定" onCancel={e=>{e.preventDefault();setOpen(false);}}><h2>設定</h2><AudioSettingsButton/><button className="action" disabled={pending} onClick={()=>{setOpen(false);onAdvance();}}>提前打烊</button><button className="action" onClick={onMenu}>返回主選單</button><button className="action" autoFocus onClick={()=>setOpen(false)}>關閉</button></dialog>}</div>;
}
