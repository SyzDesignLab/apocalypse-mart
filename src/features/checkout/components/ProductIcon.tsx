import {productById} from '../../../data/products';
const colors:Record<string,string>={water:'#69b6e8',tea:'#a7aa79',juice:'#ecb548',beans:'#bb8463',fish:'#79a9bd',crackers:'#d9bd7e',noodles:'#e8a66e',ration:'#ba8d64',bandage:'#e4d1a8',antiseptic:'#a9c9ba',soap:'#b7a7ce',tissue:'#e4e0d5'};
export function ProductIcon({id}:{id:string}){
 const category=productById(id)?.category;const color=colors[id]??'#b9c4b6';
 return <svg viewBox="0 0 40 44" className="product-icon" aria-hidden="true">
 {id==='water'?<><path d="M20 3C16 13 8 21 8 29a12 12 0 0024 0C32 21 24 13 20 3Z" fill={color}/><path d="M14 29q0 6 6 7" stroke="#d5f0ff" strokeWidth="2" fill="none" strokeLinecap="round"/></>:category==='飲品'?<><rect x="10" y="9" width="20" height="31" rx="3" fill={color}/><path d="M14 9V4h12v5" fill="#e5ddc7"/><rect x="10" y="18" width="20" height="12" fill="#f4e5bd"/><circle cx="20" cy="24" r="4" fill={color}/></>:category==='罐頭'?<><rect x="7" y="10" width="26" height="29" rx="5" fill={color}/><ellipse cx="20" cy="10" rx="13" ry="4" fill="#d6d9cf"/><rect x="7" y="19" width="26" height="12" fill="#efe5c9"/><path d="M13 25h14" stroke={color} strokeWidth="3"/></>:<><rect x="6" y="8" width="28" height="32" rx="4" fill={color}/><rect x="10" y="14" width="20" height="16" rx="2" fill="#f4ead5"/>{category==='醫療'?<path d="M20 17v10m-5-5h10" stroke="#b65b50" strokeWidth="3"/>:<path d="M14 22h12m-9 4h6" stroke="#8d8069" strokeWidth="2"/>}</>}
 </svg>;
}
