import { cache } from "react";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { getDb } from "@campus-ball/db";

import { ClosedSquadLink, PublicSquadLink } from "@/components/squad/public-squad-link";
import { readAppStoreUrl } from "@/server/client-policy";
import { findPublicSquadByHandle } from "@/server/squad/membership";
import { inAppBrowserKind } from "@/view-models/public-match";

import { squadLinkMetadata } from "./squad-link-metadata";

type Props = { params: Promise<{ handle: string }> };

/** Metadata and body share this request-local lookup, so a link costs exactly one query. */
const getSquad = cache((handle: string) => findPublicSquadByHandle(getDb(), handle));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const squad = await getSquad((await params).handle);
  return squadLinkMetadata(squad);
}

export default async function SquadLinkPage({ params }: Props) {
  const squad = await getSquad((await params).handle);
  if (squad === null) return <ClosedSquadLink />;

  const userAgent = (await headers()).get("user-agent");
  return (
    <PublicSquadLink
      squad={squad}
      appStoreUrl={readAppStoreUrl(process.env.APP_STORE_URL)}
      inAppBrowser={inAppBrowserKind(userAgent)}
    />
  );
}
