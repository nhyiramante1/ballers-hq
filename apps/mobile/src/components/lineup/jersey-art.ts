import type { TeamColour } from '@campus-ball/shared/contract';
import black from '@/assets/images/jersey/black.webp';
import blue from '@/assets/images/jersey/blue.webp';
import green from '@/assets/images/jersey/green.webp';
import red from '@/assets/images/jersey/red.webp';
import white from '@/assets/images/jersey/white.webp';
import yellow from '@/assets/images/jersey/yellow.webp';

/** Exact formation-pitch shirts, shared without importing a native image runtime. */
export const JERSEY_ART: Record<TeamColour, unknown> = { black, blue, green, red, white, yellow };
