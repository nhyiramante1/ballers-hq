import { createContext } from 'react';
import type { UpdateBannerState } from '@/lib/update-banner';

export const UpdateBannerContext = createContext<{
  state: UpdateBannerState;
  restart: () => void;
  dismiss: () => void;
} | null>(null);
