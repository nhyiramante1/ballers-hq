import { containsObjectionableName } from "../moderation/name-filter";

export type ProfileIdentity = {
  id: string;
  email: string;
  name?: string | null;
};

export type ProfileSeed = {
  userId: string;
  displayName: string;
};

export function profileDisplayName(identity: Pick<ProfileIdentity, "email" | "name">): string {
  const name = identity.name?.trim();
  if (name && !containsObjectionableName(name)) return name;

  const localPart = identity.email.split("@", 1)[0]?.trim();
  return localPart && !containsObjectionableName(localPart) ? localPart : "Player";
}

export function profileSeed(identity: ProfileIdentity): ProfileSeed {
  return {
    userId: identity.id,
    displayName: profileDisplayName(identity),
  };
}
