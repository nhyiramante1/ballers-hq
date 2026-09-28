Status: accepted with a fix (Claude OG)

# C3 social handle platform — Claude OG review

Reviewed: `codex-third/social-platform-server` @ `fa061a8d`, with `feature/matchday` @ `2c68a61` merged in.

## Verdict

The contract, migration `0032`, mock and web page are right: null keeps the legacy Snapchat meaning,
account deletion clears the platform, and legacy clients never see a non-Snapchat handle.

**One P1, fixed here: the gate was the wrong axis.** Social identity was released at
`X-Client-Build >= 20`. Build 20 (in App Review) labels every handle "Snapchat"
(`player/[id].tsx`, `profile-fields.tsx`), and the picker ships as a live update that keeps
`X-Client-Build: 20`. So an Instagram handle would have shown as a Snapchat handle on every build-20
phone that had not yet taken the update. The server now releases social identity only to a bundle
that declares `X-Client-Capabilities: social-platform` (`supportsSocialPlatform`); app mode keeps the
numeric build boundary. The app starts sending the capability in the same live update that first
names platforms (Claude OG's picker screen), never before.

**Legacy edits reset the platform.** A bundle without the capability cannot set a platform, and a
handle it types resets the platform to the Snapchat default — that screen calls the field
"Snapchat", so what it saves is a Snapchat handle.

The branch's own deletion-navigation tidy duplicated the build line's accepted fix; the merge keeps
the build line's version.

## Order of release (owner)

1. Apply migration `0032` to production **before** the server deploy (the server reads the column).
2. Push the server to `main`. No client sends the capability yet, so nothing changes for anyone.
3. The picker screen live update then starts sending it.

## Verification

- Capability witnesses: route tests (build 20 without the header → false; with it → true; list
  parsing), `supportsSocialPlatform` unit table, database witness for the legacy-edit reset.
- Mutation: routes passing `build20` for social identity fail the route witnesses.
- Gate: fast 2,668 · database 621 · typecheck clean. iOS runtime `0b4273df…` unchanged.
