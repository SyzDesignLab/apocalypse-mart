export function readAudioSettings(key:string):unknown{return JSON.parse(localStorage.getItem(key)??'null');}
export function writeAudioSettings(key:string,value:unknown){localStorage.setItem(key,JSON.stringify(value));}
