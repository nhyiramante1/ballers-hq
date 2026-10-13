import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { CREST_COLOUR_HEX } from "@campus-ball/shared";
import type { SquadCrestChoice } from "@campus-ball/shared/contract";
import sharp from "sharp";

import { resultPosterCrestKey, type ResultPosterCrestSources } from "./ResultPoster";

function webRoot(): string {
  return existsSync(join(process.cwd(), "assets", "result-card"))
    ? process.cwd()
    : join(process.cwd(), "apps", "web");
}

const assetRoot = join(webRoot(), "assets", "result-card");

export const resultPosterBoldFont = readFile(join(assetRoot, "Inter-Bold.ttf"));

async function dataUrl(path: string, mimeType: string): Promise<string> {
  return `data:${mimeType};base64,${(await readFile(path)).toString("base64")}`;
}

async function tintedMask(path: string, colour: string): Promise<string> {
  const source = sharp(path).ensureAlpha();
  const { width, height } = await source.metadata();
  if (!width || !height) throw new Error(`Crest mask has no dimensions: ${path}`);
  const alpha = await source.extractChannel(3).raw().toBuffer();
  const png = await sharp({ create: { width, height, channels: 3, background: colour } })
    .joinChannel(alpha, { raw: { width, height, channels: 1 } })
    .png()
    .toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}

export async function loadResultPosterCrestSources(
  crests: readonly (SquadCrestChoice | null | undefined)[],
): Promise<ResultPosterCrestSources> {
  const unique = new Map(crests.flatMap((crest) => crest ? [[resultPosterCrestKey(crest), crest] as const] : []));
  const entries = await Promise.all([...unique].map(async ([key, crest]) => [key, {
    primary: await tintedMask(
      join(assetRoot, "crest", `${crest.id}-primary.webp`),
      CREST_COLOUR_HEX[crest.primary],
    ),
    secondary: await tintedMask(
      join(assetRoot, "crest", `${crest.id}-secondary.webp`),
      CREST_COLOUR_HEX[crest.secondary],
    ),
  }] as const));
  return Object.fromEntries(entries);
}

export const resultPosterAppIcon = dataUrl(join(assetRoot, "app-icon.png"), "image/png");
