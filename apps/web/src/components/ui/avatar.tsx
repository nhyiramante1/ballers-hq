import { avatarAccessibility, demoAvatarFromUrl, initialsFor } from "@campus-ball/shared/avatar";

export type AvatarSize = "sm" | "md" | "lg";

const sizes: Record<AvatarSize, string> = {
  sm: "size-7 text-[0.6875rem]",
  md: "size-10 text-sm",
  lg: "size-18 text-xl",
};

/**
 * A person, beside their name. Mirrors the mobile primitive — same initials rule from
 * `@campus-ball/shared/avatar`, same neutral treatment.
 *
 * **Monochrome on purpose.** `DESIGN_DIRECTION.md` locks the palette, and colour already
 * carries status everywhere else in this product. Identity-hashed avatar colours would
 * read as a judgement about the person rather than as decoration.
 *
 * On the public match page the audience is strangers opening a shared link, so the
 * placeholder must not look like a broken image on first impression — it is the state
 * almost every row will be in.
 */
export function Avatar({
  displayName,
  avatarUrl,
  size = "md",
  nameIsVisible = true,
  className = "",
}: {
  displayName: string;
  avatarUrl: string | null;
  size?: AvatarSize;
  nameIsVisible?: boolean;
  className?: string;
}) {
  const a11y = avatarAccessibility(displayName, nameIsVisible);
  const shell = [
    "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full",
    "border border-border bg-panel-raised font-bold text-foreground-muted",
    sizes[size],
    className,
  ].join(" ");

  if (avatarUrl !== null && demoAvatarFromUrl(avatarUrl) === null) {
    return (
      // Not next/image: these are arbitrary provider URLs (Google, and later Apple), and
      // remote-pattern config would have to be widened for each one. A 40px avatar is not
      // where image optimisation pays for that.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatarUrl}
        alt={a11y.hidden ? "" : a11y.label}
        aria-hidden={a11y.hidden || undefined}
        className={shell}
      />
    );
  }

  return (
    <span
      className={shell}
      aria-hidden={a11y.hidden || undefined}
      {...(a11y.hidden ? {} : { role: "img", "aria-label": a11y.label })}
    >
      {initialsFor(displayName)}
    </span>
  );
}
