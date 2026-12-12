import React from 'react';
import {
  Utensils,
  ShoppingBag,
  Car,
  Home,
  Zap,
  Shirt,
  Film,
  HeartPulse,
  GraduationCap,
  Plane,
  Tag,
  Briefcase,
  Laptop,
  TrendingUp,
  Building,
  Gift,
  PlusCircle,
  HelpCircle,
  ShieldCheck,
} from 'lucide-react';
import { DEFAULT_CATEGORIES } from '../types';

interface CategoryIconProps {
  category: string;
  className?: string;
  size?: number;
  showBg?: boolean;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({
  category,
  className = '',
  size = 18,
  showBg = false,
}) => {
  const meta = DEFAULT_CATEGORIES.find(
    (c) => c.name.toLowerCase() === category.toLowerCase()
  ) || {
    name: category,
    color: '#64748B',
    bgLight: 'rgba(100, 116, 139, 0.15)',
    icon: 'Tag',
  };

  const getIcon = () => {
    switch (meta.icon) {
      case 'Utensils':
        return <Utensils size={size} />;
      case 'ShoppingBag':
        return <ShoppingBag size={size} />;
      case 'Car':
        return <Car size={size} />;
      case 'Home':
        return <Home size={size} />;
      case 'Zap':
        return <Zap size={size} />;
      case 'Shirt':
        return <Shirt size={size} />;
      case 'Film':
        return <Film size={size} />;
      case 'HeartPulse':
        return <HeartPulse size={size} />;
      case 'GraduationCap':
        return <GraduationCap size={size} />;
      case 'Plane':
        return <Plane size={size} />;
      case 'Briefcase':
        return <Briefcase size={size} />;
      case 'Laptop':
        return <Laptop size={size} />;
      case 'TrendingUp':
        return <TrendingUp size={size} />;
      case 'Building':
        return <Building size={size} />;
      case 'Gift':
        return <Gift size={size} />;
      case 'ShieldCheck':
        return <ShieldCheck size={size} />;
      case 'PlusCircle':
        return <PlusCircle size={size} />;
      default:
        return <Tag size={size} />;
    }
  };

  if (showBg) {
    return (
      <div
        className={`inline-flex items-center justify-center rounded-xl p-2.5 transition-transform ${className}`}
        style={{
          backgroundColor: meta.bgLight,
          color: meta.color,
        }}
      >
        {getIcon()}
      </div>
    );
  }

  return (
    <span className={`inline-flex items-center ${className}`} style={{ color: meta.color }}>
      {getIcon()}
    </span>
  );
};
