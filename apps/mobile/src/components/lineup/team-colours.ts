import { TEAM_COLOUR, type TeamColour } from '@campus-ball/shared/contract';

export type TeamColourStyle = {
  label: string;
  jersey: string;
  card: string;
  border: string;
  text: string;
  muted: string;
  number: string;
};

export const TEAM_COLOUR_STYLE: Record<TeamColour, TeamColourStyle> = {
  green: { label: 'Green', jersey: '#77e68f', card: '#1d6f36', border: '#58df7a', text: '#ffffff', muted: '#d2f4da', number: '#12331e' },
  white: { label: 'White', jersey: '#f0eee5', card: '#f2f0e8', border: '#8f8b7c', text: '#102019', muted: '#5d675f', number: '#12331e' },
  blue: { label: 'Blue', jersey: '#62a9ff', card: '#174f8f', border: '#7bb8ff', text: '#ffffff', muted: '#d7eaff', number: '#0b2748' },
  red: { label: 'Red', jersey: '#ff756f', card: '#962f2b', border: '#ff918c', text: '#ffffff', muted: '#ffe0de', number: '#451310' },
  yellow: { label: 'Yellow', jersey: '#f7dd42', card: '#b39408', border: '#f7dd42', text: '#171b18', muted: '#3f3b16', number: '#3f3300' },
  black: { label: 'Black', jersey: '#272b29', card: '#202422', border: '#777d79', text: '#ffffff', muted: '#c9cecb', number: '#ffffff' },
};

export const TEAM_COLOUR_OPTIONS = TEAM_COLOUR.map((value) => ({ value, ...TEAM_COLOUR_STYLE[value] }));
