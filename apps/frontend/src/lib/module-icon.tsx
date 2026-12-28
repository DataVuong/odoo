import React from 'react';
import {
  Blocks,
  Box,
  Calculator,
  Globe,
  Megaphone,
  MessageSquare,
  ShoppingBag,
  TrendingUp,
  Users,
  Warehouse,
} from 'lucide-react';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Blocks,
  Box,
  Calculator,
  Globe,
  Megaphone,
  MessageSquare,
  ShoppingBag,
  TrendingUp,
  Users,
  Warehouse,
};

export function ModuleIcon({
  name,
  className = 'h-6 w-6',
}: {
  name: string;
  className?: string;
}) {
  const Icon = ICON_MAP[name] || Box;
  return <Icon className={className} />;
}
