type Pulse={label:string;amount:number};
export function CounterFixtures({incomePulse,open,disabled,onOpen}:{incomePulse?:Pulse|null;open:boolean;disabled?:boolean;onOpen?:()=>void}){
 return <>
  <div className="tip-jar" data-testid="tip-jar" aria-label="小費罐"><svg viewBox="0 0 48 54" aria-hidden="true"><rect x="10" y="13" width="28" height="37" rx="7" fill="#cfccad" fillOpacity=".65" stroke="#e3d9b7" strokeWidth="2"/><rect x="10" y="7" width="28" height="10" rx="3" fill="#78806b"/><ellipse cx="24" cy="7" rx="14" ry="4" fill="#c4c1a5"/><g fill="#d5b66d"><rect x="15" y="37" width="17" height="5" rx="2"/><rect x="19" y="31" width="15" height="5" rx="2"/><rect x="14" y="43" width="19" height="4" rx="2"/></g></svg>{incomePulse&&<span key={incomePulse.label} className="tip-float" data-testid={incomePulse.label==='小費'?'tip-float':'processing-float'} aria-live="polite">{incomePulse.label}+{incomePulse.amount}</span>}</div>
  <button type="button" className="terminal-dock" data-terminal-dock="" data-testid="terminal-dock" data-lifted={open} aria-label="開啟末日終端" disabled={disabled||open} onClick={onOpen}>
   <svg viewBox="0 0 48 68" aria-hidden="true"><path d="M23 43h7l13 24H10Z" fill="#59665a"/><rect x="4" y="2" width="40" height="59" rx="5" fill="#48574d" stroke="#b9b8a1" strokeWidth="2"/><rect x="9" y="7" width="30" height="47" rx="2" fill="#293832"/><circle cx="24" cy="57" r="1.6" fill="#b7c4ab"/></svg>
  </button>
 </>;
}
