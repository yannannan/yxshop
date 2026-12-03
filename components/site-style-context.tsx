'use client';
import { createContext, useContext } from 'react';
import type { SiteStyle } from '../lib/site-style';

export const SiteStyleContext = createContext<{ style: SiteStyle; preview?: SiteStyle; techToolLogos: Record<string, string> }>({ style: 'classic', techToolLogos: {} });
export const useSiteStyle = () => useContext(SiteStyleContext);
