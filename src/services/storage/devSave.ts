import type {GameSave} from '../../domain/session';
import {validDevSave} from './gameSave';
export const DEV_SAVE_KEY='apocalypse-mart:dev-toolbox';
export type DevState={version:1;initial:GameSave;previous?:GameSave;current:GameSave};
export type DevRead={ok:true;raw:string|null;state:DevState|null}|{ok:false;reason:string;raw?:string};
export function readDevSave():DevRead{
 let raw:string|null;
 try{raw=window.localStorage.getItem(DEV_SAVE_KEY);}catch{return {ok:false,reason:'無法讀取測試存檔'};}
 if(raw===null)return {ok:true,raw,state:null};
 try{
  const state=JSON.parse(raw);
  if(state?.version===1&&validDevSave(state.current)&&validDevSave(state.initial)&&(state.previous===undefined||validDevSave(state.previous)))return {ok:true,raw,state};
 }catch{/* Keep original test data. */}
 return {ok:false,raw,reason:'測試存檔無法驗證，原始資料未變更'};
}
export function writeDevSave(state:DevState,expected:string|null):{ok:true;raw:string}|{ok:false;reason:string}{
 try{
  if(window.localStorage.getItem(DEV_SAVE_KEY)!==expected)return {ok:false,reason:'其他分頁已變更測試存檔，請重新整理'};
  if(!validDevSave(state.current)||!validDevSave(state.initial)||state.previous&&!validDevSave(state.previous))return {ok:false,reason:'操作後測試資料不合法，未寫入'};
  const raw=JSON.stringify(state);window.localStorage.setItem(DEV_SAVE_KEY,raw);return {ok:true,raw};
 }catch{return {ok:false,reason:'測試存檔寫入失敗，未修改進度'};}
}
