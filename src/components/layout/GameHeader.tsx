type GameHeaderProps = {
  day: number;
  chapterDays: number;
  money: number;
  currency: string;
};

export function GameHeader({ day, chapterDays, money, currency }: GameHeaderProps) {
  return (
    <header>
      <p className="eyebrow">APOCALYPSE MART · DEV-06</p>
      <h1>末日便利商店</h1>
      <p className="muted">世界已經崩壞，但生活仍要繼續。</p>
      <div className="status">
        <span>第 {day} / {chapterDays} 日</span>
        <span data-testid="money" className={money<0?'finance-negative':undefined}>{currency}{money}（暫定）</span>
      </div>
    </header>
  );
}
