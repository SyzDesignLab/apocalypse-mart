import {gameScale} from '../../../components/layout/gameViewport';
import type {Category} from '../../../data/products';

const regions={screen:':scope',hud:'.day-hud',toolbar:'.day-toolbar',checkout:'.checkout-panel',window:'.customer-scene',register:'.register',feedback:'.customer-feedback',tabs:'.category-tabs',shelves:'.shelf-wall',stock:'.stock-footer',workbench:'.workbench-row'} as const;
type Region=keyof typeof regions;
export type StoreLayoutSnapshot={width:number;heights:Record<Region,number>;category:Category|'全部';shelfScroll:number};

// Transient UI geometry only. Never save it or alter the authoritative run.
export function captureStoreLayout(store:HTMLElement):StoreLayoutSnapshot|undefined{
 const heights={} as Record<Region,number>;
 for(const key of Object.keys(regions) as Region[]){
  const el=key==='screen'?store:store.querySelector<HTMLElement>(regions[key]);if(!el)return;
  heights[key]=el.getBoundingClientRect().height/gameScale();
 }
 const category=(store.querySelector<HTMLElement>('[data-category][aria-pressed=true]')?.dataset.category??'全部') as Category|'全部';
 return {width:(store.getBoundingClientRect().width/gameScale()),heights,category,shelfScroll:store.querySelector<HTMLElement>('.shelf-wall')?.scrollTop??0};
}
export function lockStoreLayout(store:HTMLElement,snapshot:StoreLayoutSnapshot){
 // Design coordinates do not change across viewport resizes; the same width must be retained.
 if(Math.abs((store.getBoundingClientRect().width/gameScale())-snapshot.width)>1){
  if(store.dataset.layoutLocked)delete store.dataset.layoutLocked;
  return;
 }
 for(const key of Object.keys(regions) as Region[])store.style.setProperty('--dusk-'+key,snapshot.heights[key]+'px');
 store.dataset.layoutLocked='true';
}
