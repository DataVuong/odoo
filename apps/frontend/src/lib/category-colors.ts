export const CATEGORY_BADGE_STYLES: Record<
  string,
  { badge: string; dot: string }
> = {
  'Core & Master Data': {
    badge: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/70',
    dot: 'bg-indigo-500',
  },
  'Sales & Revenue': {
    badge: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70',
    dot: 'bg-emerald-500',
  },
  'Finance & Accounting': {
    badge: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/70',
    dot: 'bg-amber-500',
  },
  'Inventory & Manufacturing': {
    badge: 'bg-orange-50 text-orange-700 ring-1 ring-orange-200/70',
    dot: 'bg-orange-500',
  },
  'Website & Digital': {
    badge: 'bg-cyan-50 text-cyan-700 ring-1 ring-cyan-200/70',
    dot: 'bg-cyan-500',
  },
  Marketing: {
    badge: 'bg-pink-50 text-pink-700 ring-1 ring-pink-200/70',
    dot: 'bg-pink-500',
  },
  Services: {
    badge: 'bg-teal-50 text-teal-700 ring-1 ring-teal-200/70',
    dot: 'bg-teal-500',
  },
  'Human Resources': {
    badge: 'bg-violet-50 text-violet-700 ring-1 ring-violet-200/70',
    dot: 'bg-violet-500',
  },
  'Productivity & Studio': {
    badge: 'bg-fuchsia-50 text-fuchsia-700 ring-1 ring-fuchsia-200/70',
    dot: 'bg-fuchsia-500',
  },
};

export function getCategoryBadgeStyle(category: string) {
  return (
    CATEGORY_BADGE_STYLES[category] || {
      badge: 'bg-slate-100 text-slate-700 ring-1 ring-slate-200/70',
      dot: 'bg-slate-400',
    }
  );
}
