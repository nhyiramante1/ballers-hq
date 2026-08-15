/**
 * Renders the app icon set from one vector definition.
 *
 * The scaffold `react-logo` assets were a hard App Store gate — a review sees the icon
 * before it sees anything else. This generates every raster the app config points at from
 * a single source, so the mark cannot drift between the store listing, the home screen, the
 * splash and the favicon the way five hand-exported PNGs would.
 *
 * **The icon is not the in-app `BallMark` scaled down.** That mark is drawn for 18–28px
 * beside text, where a hairline seam reads fine because the eye is already close. An app
 * icon has to survive 40px in a search result *and* 1024px in the listing, and the same
 * geometry does not do both: at 40px the original 7/46 seam ratio closes up and the
 * pentagon fills in as a blob. So the ball is smaller relative to the canvas, giving the
 * seams room, and the stroke ratio is raised from 0.15 to 0.19 of the radius.
 *
 * Run: `node apps/mobile/scripts/build-icons.mjs`
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = dirname(fileURLToPath(import.meta.url));
const images = join(here, '..', 'assets', 'images');

// Straight from `packages/shared/src/theme.ts`. Not imported: this is a build script run
// by node without the workspace TS pipeline, and a drifted hex here would be visible in
// the App Store rather than in a diff — so the values are repeated with their source named.
const INK = '#0f1612'; // theme.dark.background
const LIME = '#77d787'; // theme.dark.primary

/** Pentagon and seam geometry, scaled from `BallMark`'s r46 to the icon's smaller ball. */
const ball = ({ r = 36, stroke = 7, fill = LIME, seam = INK }) => {
  const s = r / 46;
  const p = (x, y) => `${(50 + (x - 50) * s).toFixed(2)},${(50 + (y - 50) * s).toFixed(2)}`;
  const pentagon = [[50, 28], [70.93, 43.2], [62.93, 67.8], [37.07, 67.8], [29.07, 43.2]];
  const spokes = [[[50, 28], [50, 4]], [[70.93, 43.2], [93.74, 35.79]], [[62.93, 67.8], [77.04, 87.22]], [[37.07, 67.8], [22.96, 87.22]], [[29.07, 43.2], [6.26, 35.79]]];
  return `
    <circle cx="50" cy="50" r="${r}" fill="${fill}" />
    <g fill="none" stroke="${seam}" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">
      <polygon points="${pentagon.map(([x, y]) => p(x, y)).join(' ')}" />
      ${spokes.map(([[x1, y1], [x2, y2]]) => `<line x1="${p(x1, y1).split(',')[0]}" y1="${p(x1, y1).split(',')[1]}" x2="${p(x2, y2).split(',')[0]}" y2="${p(x2, y2).split(',')[1]}" />`).join('\n      ')}
    </g>`;
};

const svg = (body, bg) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${bg ? `<rect width="100" height="100" fill="${bg}"/>` : ''}${body}</svg>`;

const targets = [
  // iOS and the store listing. Opaque and square by requirement — iOS applies its own mask,
  // and a transparent icon is rejected outright.
  { file: 'icon.png', size: 1024, svg: svg(ball({}), INK), opaque: true },
  // Android's adaptive icon splits into layers the launcher composites and masks. The
  // foreground must sit inside the 66% safe circle or the mask crops it, so the ball is
  // smaller here than on iOS — the same geometry would lose its seams to the crop.
  { file: 'android-icon-foreground.png', size: 1024, svg: svg(ball({ r: 26, stroke: 5 })) },
  { file: 'android-icon-background.png', size: 1024, svg: svg('', INK) },
  // Monochrome is themed by the launcher, so it is drawn as a silhouette in one colour and
  // the seams are cut *out* of it rather than drawn over it.
  { file: 'android-icon-monochrome.png', size: 1024, svg: svg(ball({ r: 26, stroke: 5, fill: '#ffffff', seam: '#000000' })) },
  { file: 'splash-icon.png', size: 512, svg: svg(ball({ r: 34, stroke: 6.5 })) },
  { file: 'favicon.png', size: 96, svg: svg(ball({ r: 40, stroke: 8 }), INK), opaque: true },
];

await mkdir(images, { recursive: true });
for (const target of targets) {
  // `opaque` flattens the alpha channel away. **iOS rejects an app icon that carries
  // transparency**, and a full-bleed background rect is not enough — sharp keeps the
  // channel even when nothing in the image uses it, so the rejection would have survived
  // an icon that looked completely correct. The Android layers and the splash keep their
  // alpha, because those are composited by the launcher and by expo-splash-screen.
  const pipeline = sharp(Buffer.from(target.svg)).resize(target.size, target.size);
  const rendered = target.opaque ? pipeline.flatten({ background: INK }) : pipeline;
  await rendered.png().toFile(join(images, target.file));
  const { hasAlpha } = await sharp(join(images, target.file)).metadata();
  console.log(`wrote ${target.file} at ${target.size}px, alpha=${hasAlpha}`);
}
