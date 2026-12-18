/// <reference types="vite/client" />
import {readAudioSettings,writeAudioSettings} from '../storage/audioSettings';
import type {Phase} from '../../domain/session';
export type AudioPreferences={master:number;music:number;sfx:number;ambient:number;muted:boolean};
export const AUDIO_KEY='apocalypse-mart.audio.v1';
export const defaultAudio:AudioPreferences={master:80,music:35,sfx:70,ambient:40,muted:false};
export function normalizeAudio(input:unknown):AudioPreferences{
 const v=input&&typeof input==='object'?input as Partial<AudioPreferences>:{};
 const level=(n:unknown,d:number)=>typeof n==='number'&&Number.isFinite(n)?Math.round(Math.max(0,Math.min(100,n))):d;
 return {master:level(v.master,80),music:level(v.music,35),sfx:level(v.sfx,70),ambient:level(v.ambient,40),muted:v.muted===true};
}
const read=()=>{try{return normalizeAudio(readAudioSettings(AUDIO_KEY));}catch{return defaultAudio;}};
type Scene=Phase|'menu';
const music:Record<Scene,string>={menu:'music-menu-1.mp3',morning:'music-idle-2.mp3',day:'music-merge-1.mp3',dusk:'music-puzzle-2.mp3',night:'music-arcade-2.mp3',midnight:'music-idle-2.mp3'};
const ambience:Record<Scene,string>={menu:'wind.ogg',morning:'indoor.ogg',day:'indoor.ogg',dusk:'wind.ogg',night:'wind.ogg',midnight:'indoor.ogg'};
const effects={click:'sfx-click.mp3',place:'sfx-place.mp3',error:'sfx-error.mp3',purchase:'sfx-win.mp3',coin:'sfx-coin.mp3',repair:'sfx-merge.mp3',item:'sfx-place.mp3',paper:'sfx-ui-tap.mp3',terminal:'sfx-tutorial-step.mp3',upgrade:'sfx-combo.mp3',complete:'sfx-win.mp3',checkout:'sfx-win.mp3',clock:'music-jingle-steel.mp3',shutter:'sfx-merge.mp3',customer:'grass.ogg',water:'water.ogg',result:'sfx-error.mp3','combat-shot':'sfx-place.mp3','combat-mortar':'sfx-merge.mp3','combat-shock':'sfx-combo.mp3','combat-gate':'sfx-error.mp3','combat-kill':'sfx-ui-tap.mp3','combat-breach':'sfx-error.mp3'} as const;
export type Cue=keyof typeof effects;
type Bus='music'|'ambient'|'sfx';
type Loop={file:string;source:AudioBufferSourceNode;gain:GainNode};
class GameAudio{
 private preferences=read();private listeners=new Set<()=>void>();
 private context:AudioContext|null=null;private master:GainNode|null=null;private buses:Partial<Record<Bus,GainNode>>={};
 private scene:Scene='menu';private unlocked=false;private buffers=new Map<string,Promise<AudioBuffer>>();
 private loops:Partial<Record<'music'|'ambient',Loop>>={};private revision=0;private voices=0;private last=new Map<Cue,number>();
 private active=false;
 subscribe=(fn:()=>void)=>{this.listeners.add(fn);return()=>{this.listeners.delete(fn);};};
 snapshot=()=>this.preferences;
 set=(patch:Partial<AudioPreferences>)=>{this.preferences=normalizeAudio({...this.preferences,...patch});try{writeAudioSettings(AUDIO_KEY,this.preferences);}catch{/* settings must not block play */}this.levels();this.listeners.forEach(fn=>fn());};
 private levels(){const c=this.context;if(!c||!this.master)return;const p=this.preferences;this.master.gain.setTargetAtTime(p.muted?0:p.master/100,c.currentTime,.03);for(const k of ['music','ambient','sfx'] as const)this.buses[k]?.gain.setTargetAtTime(p[k]/100,c.currentTime,.03);}
 private load(file:string){let pending=this.buffers.get(file);if(!pending){const c=this.context!;pending=fetch(import.meta.env.BASE_URL+'assets/audio/'+file).then(r=>{if(!r.ok)throw Error('Audio unavailable');return r.arrayBuffer();}).then(b=>c.decodeAudioData(b));this.buffers.set(file,pending);pending.catch(()=>this.buffers.delete(file));}return pending;}
 private async unlock(){if(!this.active)return;try{
  if(!this.context){this.context=new AudioContext();const c=this.context;this.master=c.createGain();this.master.connect(c.destination);for(const k of ['music','ambient','sfx'] as const){const g=c.createGain();g.connect(this.master);this.buses[k]=g;}this.levels();}
  await this.context.resume();if(!this.active)return;if(!this.unlocked||!this.loops.music){this.unlocked=true;void this.refresh();}
 }catch{/* retry on next genuine gesture */}}
 private async refresh(){const ticket=++this.revision;if(!this.context||!this.unlocked||!this.active||document.hidden)return;const c=this.context;await Promise.all((['music','ambient'] as const).map(async k=>{const file=k==='music'?music[this.scene]:ambience[this.scene];if(this.loops[k]?.file===file)return;try{
  const buffer=await this.load(file);if(ticket!==this.revision||!this.active||document.hidden)return;const old=this.loops[k],source=c.createBufferSource(),gain=c.createGain();source.buffer=buffer;source.loop=true;source.connect(gain);gain.connect(this.buses[k]!);const now=c.currentTime;gain.gain.setValueAtTime(0,now);gain.gain.linearRampToValueAtTime(k==='ambient'?.28:1,now+.65);source.start();this.loops[k]={file,source,gain};
  if(old){old.gain.gain.cancelScheduledValues(now);old.gain.gain.setValueAtTime(old.gain.gain.value,now);old.gain.gain.linearRampToValueAtTime(0,now+.65);old.source.stop(now+.7);old.source.onended=()=>{old.source.disconnect();old.gain.disconnect();};}
  window.dispatchEvent(new CustomEvent('apocalypse:audio-play',{detail:{bus:k,file,scene:this.scene}}));
 }catch{/* no unlicensed fallback */}}));}
 setScene(scene:Scene){this.scene=scene;void this.refresh();}
 cue(cue:Cue){const c=this.context;if(!c||!this.active||document.hidden||this.preferences.muted||!this.preferences.master||!this.preferences.sfx)return;const now=performance.now();if(now-(this.last.get(cue)??-Infinity)<65||this.voices>=8)return;this.last.set(cue,now);if(cue==='clock'){if(c.state!=='running')return;const source=c.createOscillator(),gain=c.createGain(),t=c.currentTime;source.type='sine';source.frequency.value=1320;gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(.22,t+.008);gain.gain.exponentialRampToValueAtTime(.001,t+.095);source.connect(gain);gain.connect(this.buses.sfx!);this.voices++;source.onended=()=>{this.voices--;source.disconnect();gain.disconnect();};source.start(t);source.stop(t+.1);window.dispatchEvent(new CustomEvent('apocalypse:audio-play',{detail:{bus:'sfx',file:'synth-clock',cue}}));return;}if(cue.startsWith('combat-')){if(c.state!=='running')return;const source=c.createOscillator(),gain=c.createGain(),t=c.currentTime;const profile=cue==='combat-shot'?[180,70,.07]:cue==='combat-mortar'?[90,35,.25]:cue==='combat-shock'?[760,280,.16]:cue==='combat-gate'?[110,50,.13]:cue==='combat-breach'?[130,38,.65]:[350,120,.08];source.type=cue==='combat-shock'?'triangle':'sawtooth';source.frequency.setValueAtTime(profile[0]!,t);source.frequency.exponentialRampToValueAtTime(profile[1]!,t+profile[2]!);gain.gain.setValueAtTime(.10,t);gain.gain.exponentialRampToValueAtTime(.001,t+profile[2]!);source.connect(gain);gain.connect(this.buses.sfx!);this.voices++;source.onended=()=>{this.voices--;source.disconnect();gain.disconnect();};source.start(t);source.stop(t+profile[2]!);window.dispatchEvent(new CustomEvent('apocalypse:audio-play',{detail:{bus:'sfx',file:'synth-'+cue,cue}}));return;}const file=effects[cue];void this.load(file).then(buffer=>{if(!this.active||document.hidden||this.preferences.muted||this.voices>=8||c.state!=='running')return;const source=c.createBufferSource(),gain=c.createGain();source.buffer=buffer;gain.gain.value=cue==='click'?.35:cue==='water'?.35:.65;source.connect(gain);gain.connect(this.buses.sfx!);this.voices++;source.onended=()=>{this.voices--;source.disconnect();gain.disconnect();};source.start();if(cue==='water')source.stop(c.currentTime+1);window.dispatchEvent(new CustomEvent('apocalypse:audio-play',{detail:{bus:'sfx',file,cue}}));}).catch(()=>{});}
 bind(){this.active=true;
  const gesture=(event:Event)=>{if(!event.isTrusted)return;void this.unlock();};
  const click=(event:MouseEvent)=>{if(!event.isTrusted||!(event.target instanceof Element))return;const button=event.target.closest('button:not(:disabled)');if(button)this.cue('click');};
  const clock=()=>this.cue('clock');
  const visibility=()=>{if(!this.context)return;if(document.hidden){++this.revision;void this.context.suspend().catch(()=>{});}else if(this.unlocked){void this.context.resume().then(()=>this.refresh()).catch(()=>{});}};
  document.addEventListener('pointerdown',gesture,true);document.addEventListener('keydown',gesture,true);document.addEventListener('click',click,true);window.addEventListener('apocalypse:clock-chime',clock);document.addEventListener('visibilitychange',visibility);
  return()=>{this.active=false;++this.revision;document.removeEventListener('pointerdown',gesture,true);document.removeEventListener('keydown',gesture,true);document.removeEventListener('click',click,true);window.removeEventListener('apocalypse:clock-chime',clock);document.removeEventListener('visibilitychange',visibility);for(const l of Object.values(this.loops)){try{l.source.stop();}catch{/* already ended */}l.source.disconnect();l.gain.disconnect();}this.loops={};};
 }
}
export const gameAudio=new GameAudio();
