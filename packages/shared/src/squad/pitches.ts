/** Membership and active-squad checks belong to the caller. Curated pitches have no squad. */
export function canRemoveSquadPitch(viewerId: string, role: 'owner' | 'manager' | 'member',
  squadCreatorId: string, addedBy: string | null): boolean {
  return role === 'owner' || role === 'manager' || viewerId === squadCreatorId || viewerId === addedBy;
}
