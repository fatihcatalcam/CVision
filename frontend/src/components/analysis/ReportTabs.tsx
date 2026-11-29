import { useState, type ComponentType, type ReactNode } from 'react';

export interface ReportTab {
  id: string;
  label: string;
  content: ReactNode;
  /** A lucide icon, so each category reads at a glance. */
  icon?: ComponentType<{ className?: string }>;
  /** A count shown beside the label (e.g. how many suggestions). */
  count?: number;
}

/**
 * The report's detail, one category at a time, so the page stays short.
 * Drawn as large pill buttons rather than a thin underline so it is clear
 * these are categories to choose from. The first is open by default; only the
 * open panel is rendered.
 */
export function ReportTabs({ tabs }: { tabs: ReportTab[] }) {
  const [active, setActive] = useState(tabs[0]?.id);
  const current = tabs.find((x) => x.id === active) ?? tabs[0];
  if (!current) return null;

  return (
    <section>
      <div
        role="tablist"
        className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 p-1.5 rounded-2xl bg-[#F1F1EF] dark:bg-white/[0.04] border border-[#EAEAEA] dark:border-white/[0.06]"
      >
        {tabs.map((tab) => {
          const selected = tab.id === current.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              id={`report-tab-${tab.id}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls={`report-panel-${tab.id}`}
              onClick={() => setActive(tab.id)}
              className={`flex items-center justify-center sm:justify-start gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-[background-color,color,box-shadow] duration-200 motion-reduce:transition-none ${
                selected
                  ? 'bg-white dark:bg-[#26261f] text-[#111111] dark:text-[#e8e7e4] shadow-[0_1px_3px_rgba(0,0,0,0.08)] dark:shadow-[0_1px_3px_rgba(0,0,0,0.4)]'
                  : 'text-[#6B6A65] dark:text-[#908d89] hover:text-[#111111] dark:hover:text-[#e8e7e4] hover:bg-white/60 dark:hover:bg-white/[0.05]'
              }`}
            >
              {Icon && <Icon className={`w-4 h-4 flex-shrink-0 ${selected ? 'text-[#16a34a] dark:text-[#22c55e]' : ''}`} />}
              <span className="truncate">{tab.label}</span>
              {tab.count !== undefined && (
                <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                  selected ? 'bg-[#dcfce7] text-[#15803d] dark:bg-[#14532d]/60 dark:text-[#86efac]' : 'bg-black/[0.06] dark:bg-white/[0.08]'
                }`}>
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div id={`report-panel-${current.id}`} role="tabpanel" aria-labelledby={`report-tab-${current.id}`} className="pt-5">
        {current.content}
      </div>
    </section>
  );
}
