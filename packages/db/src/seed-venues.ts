import { pathToFileURL } from "node:url";
import postgres from "postgres";

// Run from the repository root with:
// node --experimental-strip-types packages/db/src/seed-venues.ts

type VenueSeed = {
  id: string;
  name: string;
  area: string;
  lat: number | null;
  lng: number | null;
  checkinRadiusM: number;
  notes: string;
};

/**
 * Stable ids make this seed safe to run repeatedly. Coordinates are deliberately
 * represented as nullable here even though the schema rejects null: future venues
 * can be drafted in this list, but the script must refuse to insert them until their
 * on-site pin is confirmed.
 */
export const venueSeeds = [
  {
    id: "30000000-0000-4000-8000-000000000001",
    name: "Phi Chi Field",
    area: "Calvin University",
    lat: 42.928627,
    lng: -85.58033,
    checkinRadiusM: 120,
    notes: "Main weekly pitch. Confirmed pin and radius; field acceptance check still required.",
  },
  {
    id: "30000000-0000-4000-8000-000000000002",
    name: "East Beltline Field (DeVos)",
    area: "Calvin University",
    lat: 42.930847,
    lng: -85.5826,
    checkinRadiusM: 120,
    notes: "Behind the DeVos business building. Radius avoids overlap with Phi Chi.",
  },
  {
    id: "30000000-0000-4000-8000-000000000003",
    name: "Grandville High School",
    area: "Grandville, MI",
    lat: 42.878647,
    lng: -85.767301,
    checkinRadiusM: 220,
    notes: "One venue covers the soccer and football fields; anchor is the soccer stadium centre.",
  },
] as const satisfies readonly VenueSeed[];

type InsertableVenue = Omit<VenueSeed, "lat" | "lng"> & {
  lat: number;
  lng: number;
};

export function requireConfirmedCoordinates(seed: VenueSeed): InsertableVenue {
  if (seed.lat === null || seed.lng === null) {
    throw new Error(`Refusing to seed ${seed.name}: coordinates are not confirmed`);
  }
  if (
    !Number.isFinite(seed.lat) ||
    !Number.isFinite(seed.lng) ||
    seed.lat < -90 ||
    seed.lat > 90 ||
    seed.lng < -180 ||
    seed.lng > 180
  ) {
    throw new Error(`Refusing to seed ${seed.name}: coordinates are invalid`);
  }
  if (!Number.isInteger(seed.checkinRadiusM) || seed.checkinRadiusM <= 0) {
    throw new Error(`Refusing to seed ${seed.name}: check-in radius is invalid`);
  }

  return { ...seed, lat: seed.lat, lng: seed.lng };
}

export async function seedVenues(): Promise<void> {
  // Validate every row before opening the transaction so an incomplete future venue
  // cannot leave a partially updated venue set behind.
  const confirmed = venueSeeds.map(requireConfirmedCoordinates);
  const databaseUrl = process.env["DATABASE_URL"];
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not set");
  }
  const sql = postgres(databaseUrl, { prepare: false, max: 1 });

  try {
    await sql.begin(async (tx) => {
      for (const seed of confirmed) {
        await tx`
          INSERT INTO venues (
            id, name, area, lat, lng, checkin_radius_m, notes, is_active
          ) VALUES (
            ${seed.id}, ${seed.name}, ${seed.area}, ${seed.lat}, ${seed.lng},
            ${seed.checkinRadiusM}, ${seed.notes}, TRUE
          )
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            area = EXCLUDED.area,
            lat = EXCLUDED.lat,
            lng = EXCLUDED.lng,
            checkin_radius_m = EXCLUDED.checkin_radius_m,
            notes = EXCLUDED.notes,
            is_active = TRUE
        `;
      }
    });
  } finally {
    await sql.end();
  }
}

const entryPath = process.argv[1];
if (entryPath && import.meta.url === pathToFileURL(entryPath).href) {
  seedVenues()
    .then(() => {
      process.stdout.write(`Seeded ${venueSeeds.length} venues.\n`);
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      process.stderr.write(`${message}\n`);
      process.exitCode = 1;
    });
}
