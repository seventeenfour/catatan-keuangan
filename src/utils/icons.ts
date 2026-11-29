import {
  Bike,
  Briefcase,
  Car,
  Coffee,
  Gamepad2,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  PiggyBank,
  Plane,
  Receipt,
  ShoppingBag,
  Smartphone,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  Wallet,
  Briefcase,
  TrendingUp,
  PiggyBank,
  Gift,
  Utensils,
  Coffee,
  Bike,
  Car,
  Receipt,
  ShoppingBag,
  Home,
  HeartPulse,
  GraduationCap,
  Gamepad2,
  Smartphone,
  Plane,
  Tag,
};

export const CATEGORY_ICON_NAMES = Object.keys(CATEGORY_ICONS);

export const CATEGORY_COLORS: string[] = [
  '#10B981', // Emerald
  '#6366F1', // Indigo
  '#3B82F6', // Blue
  '#0EA5E9', // Sky
  '#14B8A6', // Teal
  '#F97316', // Orange
  '#EF4444', // Rose/Red
  '#A855F7', // Purple
  '#EC4899', // Pink
  '#EAB308', // Amber/Yellow
  '#64748B', // Slate
];

export function getCategoryIcon(iconName: string): LucideIcon {
  return CATEGORY_ICONS[iconName] ?? Tag;
}