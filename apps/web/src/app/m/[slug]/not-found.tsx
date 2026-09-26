import Link from "next/link";
import { APP_NAME } from "@campus-ball/shared/config";
import { Button } from "@/components/ui/button";
import { BallMark } from "@/components/brand/ball-mark";

export default function MatchNotFound() {
  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-2xl flex-col justify-center gap-5 px-5 sm:px-8">
      <BallMark size={34} className="text-foreground-muted" />
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
        Match not found
      </h1>
      <p className="text-foreground-muted">
        This link may be old, or the match was cancelled.
      </p>
      <Link href="/" className="w-fit">
        <Button variant="secondary">Back to {APP_NAME}</Button>
      </Link>
    </main>
  );
}
