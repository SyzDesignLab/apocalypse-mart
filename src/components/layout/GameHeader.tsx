import {Voucher} from './Voucher';
type GameHeaderProps = {
  day: number;
  money: number;
  currency: string;
  preparing?: boolean;
};

export function GameHeader({ day, money, preparing=false }: GameHeaderProps) {
  return (
    <header>
      <p className="eyebrow">APOCALYPSE MART · DEV-07</p>
      <h1>末日便利商店</h1>
      <p className="muted">世界已經崩壞，但生活仍要繼續。</p>
      <div className="status">
        <span>第 {day} 日{preparing?'・清晨':''}</span>
        <span data-testid={preparing?'morning-money':'money'} className={money<0?'finance-negative':undefined}><Voucher amount={money}/></span>
      </div>
    </header>
  );
}
