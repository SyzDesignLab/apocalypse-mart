type PhaseTimelineProps = {
  phases: readonly string[];
  activeIndex: number;
};

export function PhaseTimeline({ phases, activeIndex }: PhaseTimelineProps) {
  return (
    <ol className="phases" aria-label="每日階段">
      {phases.map((phase, index) => (
        <li key={phase} aria-current={index === activeIndex ? 'step' : undefined}>{phase}</li>
      ))}
    </ol>
  );
}
