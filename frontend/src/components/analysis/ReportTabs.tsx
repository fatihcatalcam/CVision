import { useState, type ReactNode } from 'react';

export interface ReportTab {
  id: string;
  label: string;
  content: ReactNode;
}

/**
 * The report's detail, one section at a time, so the page stays short. The
 * first tab is open by default; only the open panel is rendered.
 */
export function ReportTabs({ tabs }: { tabs: ReportTab[] }) {
  const [active, setActive] = useState(tabs[0]?.id);
  const current = tabs.find((x) => x.id === active) ?? tabs[0];
  if (!current) return null;

  return (
    <section>
      <div role="tablist" className="flex gap-1 sm:gap-5 overflow-x-auto border-b border-[#EAEAEA] dark:border-white/[0.08]">
        {tabs.map((tab) => {
          const selected = tab.id === current.id;
          return (
            <button
              key={tab.id}
              id={`report-tab-${tab.id}`}
              role="tab"
              type="button"
              aria-selected={selected}
              aria-controls={`report-panel-${tab.id}`}
              onClick={() => setActive(tab.id)}
              className={`whitespace-nowrap px-2 sm:px-0 py-3 text-sm font-medium border-b-2 -mb-px transition-colors ${
                selected
                  ? 'border-[#111111] dark:border-[#e8e7e4] text-[#111111] dark:text-[#e8e7e4]'
                  : 'border-transparent text-[#6B6A65] dark:text-[#908d89] hover:text-[#111111] dark:hover:text-[#e8e7e4]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      <div id={`report-panel-${current.id}`} role="tabpanel" aria-labelledby={`report-tab-${current.id}`} className="pt-6">
        {current.content}
      </div>
    </section>
  );
}
