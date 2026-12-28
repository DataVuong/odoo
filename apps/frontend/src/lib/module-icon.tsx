import React from 'react';
import {
  Award,
  Blocks,
  Box,
  Briefcase,
  Calculator,
  Calendar,
  CalendarClock,
  Clock,
  CreditCard,
  Factory,
  FileText,
  FolderOpen,
  Globe,
  Headphones,
  LayoutGrid,
  Leaf,
  Mail,
  Megaphone,
  MessageSquare,
  Package,
  PenTool,
  PieChart,
  Receipt,
  Repeat,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Store,
  Table,
  Target,
  TrendingUp,
  UserCheck,
  Users,
  Warehouse,
  Wrench,
} from 'lucide-react';

type IconComponent = React.ComponentType<{ className?: string }>;

const ICON_MAP: Record<string, IconComponent> = {
  // Phase 1: Core & Master Data
  users: Users,
  contacts: Users,
  package: Package,
  products: Package,
  settings: Settings,

  // Phase 2: Sales & Revenue
  target: Target,
  crm: Target,
  'shopping-cart': ShoppingCart,
  shoppingcart: ShoppingCart,
  sales: ShoppingCart,
  store: Store,
  pos: Store,
  repeat: Repeat,
  subscriptions: Repeat,
  'calendar-clock': CalendarClock,
  calendarclock: CalendarClock,
  rental: CalendarClock,

  // Phase 3+: Finance, Inventory, Services, HR, Productivity
  calculator: Calculator,
  'file-text': FileText,
  receipt: Receipt,
  'credit-card': CreditCard,
  'folder-open': FolderOpen,
  'pen-tool': PenTool,
  table: Table,
  'pie-chart': PieChart,
  leaf: Leaf,
  warehouse: Warehouse,
  'shopping-bag': ShoppingBag,
  shoppingbag: ShoppingBag,
  factory: Factory,
  wrench: Wrench,
  'shield-check': ShieldCheck,
  globe: Globe,
  megaphone: Megaphone,
  mail: Mail,
  'message-square': MessageSquare,
  messagesquare: MessageSquare,
  briefcase: Briefcase,
  clock: Clock,
  headphones: Headphones,
  'user-check': UserCheck,
  calendar: Calendar,
  award: Award,
  blocks: Blocks,
  'trending-up': TrendingUp,
  trendingup: TrendingUp,
  sparkles: Sparkles,
  'layout-grid': LayoutGrid,
  box: Box,
};

export function ModuleIcon({
  name,
  className = 'h-6 w-6',
}: {
  name?: string | null;
  className?: string;
}) {
  const normalized = (name || '').trim().toLowerCase();
  const compact = normalized.replace(/[^a-z0-9]/g, '');
  const Icon = ICON_MAP[normalized] || ICON_MAP[compact] || Box;
  return <Icon className={className} />;
}
