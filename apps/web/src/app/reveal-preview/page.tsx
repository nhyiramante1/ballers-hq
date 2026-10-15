import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { RevealPreview, type RevealAssets } from "@/components/reveal-preview/reveal-preview";

export const metadata: Metadata = {
  title: "Reveal design playground",
  robots: { index: false, follow: false },
};

export default async function RevealPreviewPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  const entries = await Promise.all(
    ["a-podium", "a-personal", "b-podium", "b-personal", "c-podium", "c-personal"].map(async key => {
      const bytes = await readFile(path.join(process.cwd(), "../../docs/product/assets/reveal-podium", `${key}.png`));
      return [key, `data:image/png;base64,${bytes.toString("base64")}`];
    }),
  );
  return <RevealPreview assets={Object.fromEntries(entries) as RevealAssets} />;
}
