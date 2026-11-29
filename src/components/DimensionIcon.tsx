import React from 'react';
import {
  Activity,
  Briefcase,
  Compass,
  Heart,
  Home,
  Landmark,
  Shield,
  Sparkles,
  Users,
} from 'lucide-react';

export const DimensionIcon: React.FC<{ name: string; size?: number }> = ({
  name,
  size = 18,
}) => {
  switch (name) {
    case 'heart':
      return <Heart size={size} />;
    case 'home':
      return <Home size={size} />;
    case 'users':
      return <Users size={size} />;
    case 'briefcase':
      return <Briefcase size={size} />;
    case 'sparkles':
      return <Sparkles size={size} />;
    case 'activity':
      return <Activity size={size} />;
    case 'landmark':
      return <Landmark size={size} />;
    case 'shield':
      return <Shield size={size} />;
    default:
      return <Compass size={size} />;
  }
};
