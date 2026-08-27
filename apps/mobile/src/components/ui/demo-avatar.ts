import { demoAvatarFromUrl, type DemoAvatar } from '@campus-ball/shared/avatar';

import andreBoone from '@/assets/images/avatar/andre-boone.webp';
import calebNwosu from '@/assets/images/avatar/caleb-nwosu.webp';
import dannyOkafor from '@/assets/images/avatar/danny-okafor.webp';
import ellisPark from '@/assets/images/avatar/ellis-park.webp';
import gabeVandermolen from '@/assets/images/avatar/gabe-vandermolen.webp';
import isaacLindqvist from '@/assets/images/avatar/isaac-lindqvist.webp';
import jonahReyes from '@/assets/images/avatar/jonah-reyes.webp';
import marcusHale from '@/assets/images/avatar/marcus-hale.webp';
import milesFerreira from '@/assets/images/avatar/miles-ferreira.webp';
import owenDelgado from '@/assets/images/avatar/owen-delgado.webp';
import rileyChen from '@/assets/images/avatar/riley-chen.webp';
import samWhitaker from '@/assets/images/avatar/sam-whitaker.webp';
import theoBrandt from '@/assets/images/avatar/theo-brandt.webp';
import tobiasMeyer from '@/assets/images/avatar/tobias-meyer.webp';

/** Metro-owned asset ids for the fictional roster; no server or web bundle imports these files. */
const DEMO_AVATAR_ART: Record<DemoAvatar, unknown> = {
  'marcus-hale': marcusHale,
  'danny-okafor': dannyOkafor,
  'theo-brandt': theoBrandt,
  'sam-whitaker': samWhitaker,
  'ellis-park': ellisPark,
  'jonah-reyes': jonahReyes,
  'caleb-nwosu': calebNwosu,
  'isaac-lindqvist': isaacLindqvist,
  'owen-delgado': owenDelgado,
  'tobias-meyer': tobiasMeyer,
  'riley-chen': rileyChen,
  'andre-boone': andreBoone,
  'miles-ferreira': milesFerreira,
  'gabe-vandermolen': gabeVandermolen,
};

export function demoAvatarSource(avatarUrl: string | null): unknown | null {
  const avatar = demoAvatarFromUrl(avatarUrl);
  return avatar === null ? null : DEMO_AVATAR_ART[avatar];
}
