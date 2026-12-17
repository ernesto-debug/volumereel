import { cache, Suspense } from "react";
import Link from "next/link";
import { getCurrentLicense } from "@/lib/billing/license";
import { callOffer, getCallSignup } from "@/lib/call";
import { CALL_PLAN, callAddonOpen, callVisible } from "@/lib/call-plan";
import { CallAddonButton } from "../call/CallAddonButton";
import { CallCountdown } from "../call/CallCountdown";
import { Dismissible } from "../Dismissible";
import { signOutAction } from "@/app/(site)/signin/actions";
import { CheckoutButton } from "../CheckoutButton";
import { Logo } from "../Header";
import { SideNav, TopNav, type OwnerItem } from "./SideNav";
import { flagCounts } from "@/lib/flags";
import { isOwnerRequest } from "@/lib/security/owner-session";

/** Dashboard chrome: a full-height glass sidebar docked to the left on desktop, a glass top pill on phones. */
export function Sidebar() {
  return (
    <>
      <aside className="glass-dock fixed top-(--sale-h) bottom-0 left-0 z-40 hidden w-[252px] flex-col p-3 md:flex">
        <Link href="/" className="px-2.5 pt-2.5 pb-5">
          <Logo />
        </Link>
        {/* The active row comes from the URL, which only exists at request time. */}
        <Suspense fallback={null}>
          <DeskNav />
        </Suspense>
        <div className="mt-auto">
          <Suspense fallback={null}>
            <SideCall />
          </Suspense>
          <Suspense
            fallback={
              <div className="h-[112px] animate-pulse rounded-2xl bg-white/5" />
            }
          >
            <Plan />
          </Suspense>
        </div>
      </aside>

      <header className="fixed inset-x-0 top-[calc(12px+var(--sale-h))] z-40 px-3 md:hidden">
        <div className="glass flex h-14 items-center gap-3 rounded-full pr-2 pl-5">
          <Link href="/" className="shrink-0">
            <Logo />
          </Link>
          <Suspense fallback={null}>
            <PhoneNav />
          </Suspense>
        </div>
      </header>
    </>
  );
}

/**
 * The owner's row (Flags, with the number of clips that have open flags), only for the owner's browser: a signed
 * license cookie on the owner list (OWNER_LICENSE_SHA256) whose license is active. Everyone else gets the normal rows
 * and never the path. Once per request for both navs.
 */
const ownerItem = cache(async (): Promise<OwnerItem | null> => {
  if (!(await isOwnerRequest().catch(() => false))) return null;
  const count = await flagCounts()
    .then((c) => c.open)
    .catch(() => null);
  return { href: "/owner/flags", label: "Flags", count };
});

async function DeskNav() {
  return <SideNav owner={await ownerItem()} />;
}

async function PhoneNav() {
  return <TopNav owner={await ownerItem()} />;
}

/**
 * The live call, for a buyer, above the plan card. Server component: who sees what is decided here.
 *   - lifetime member with no seat, while the add-on is on and seats are left: the offer, a countdown to the
 *     start of the call (a real moment), the real seats left, and the $50 button (the same server-priced checkout
 *     as the account page)
 *   - lifetime member with a seat: a short "You have a seat" line with the countdown, linking to the account page
 *   - anyone else, or when the call is off, full or over: nothing
 */
async function SideCall() {
  // The license (a cookie) is read first: the clock may only be read once the request is known.
  const lic = await getCurrentLicense().catch(() => null);
  if (!lic?.lifetime) return null;
  if (!callVisible()) return null;
  let seat = false;
  try {
    seat = Boolean(await getCallSignup(lic.key));
  } catch {
    return null;
  }
  if (seat) {
    return (
      <Link
        href="/account"
        className="mb-2 block rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/6 hover:bg-white/8"
      >
        <div className="flex items-center gap-2 text-[13px] font-medium">
          <span className="size-1.5 rounded-full bg-brand-ink" />
          You have a seat on the live call
        </div>
        <div className="mt-1 text-[12.5px] text-ink-3">
          {CALL_PLAN.dateLabel}, {CALL_PLAN.timeLabel}
        </div>
        <CallCountdown
          startsAt={CALL_PLAN.startsAt}
          className="mt-1.5 text-[12.5px]"
        />
      </Link>
    );
  }
  if (!callAddonOpen()) return null;
  const offer = await callOffer("addon");
  if (!offer.open || offer.seatsLeft == null) return null;
  return (
    <Dismissible
      storageKey="vr_call_offer_closed"
      label="Close the live call offer"
      className="mb-2"
    >
      <section
        aria-label="Live call"
        className="rounded-2xl p-3.5 ring-1 ring-brand/50"
      >
        <div className="pr-6 text-[13.5px] leading-snug font-semibold">
          Live call with Ernesto
        </div>
        <div className="mt-1 text-[12.5px] leading-snug text-ink-2">
          {CALL_PLAN.dateLabel}, {CALL_PLAN.timeLabel}. How we scaled Prayer
          Lock, the workflow, live Q&amp;A.
        </div>
        <div className="mt-2.5 text-[11.5px] text-ink-3">Starts in</div>
        <CallCountdown startsAt={CALL_PLAN.startsAt} className="text-[15px]" />
        <div className="num mt-2 text-[12.5px] text-brand-ink">
          {offer.seatsLeft} of {CALL_PLAN.seats} seats left
        </div>
        <div className="mt-3">
          <CallAddonButton
            label={`Add the call for $${Math.round(CALL_PLAN.addonCents / 100)}`}
            compact
          />
        </div>
      </section>
    </Dismissible>
  );
}

/** Bottom of the sidebar: what this browser has unlocked. */
async function Plan() {
  const lic = await getCurrentLicense().catch(() => null);
  if (lic) {
    return (
      <>
        <Link
          href="/account"
          className="block rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/6 hover:bg-white/8"
        >
          <div className="flex items-center gap-2 text-[13px] font-medium">
            <span className="size-1.5 rounded-full bg-brand-ink" />
            {lic.lifetime ? "Lifetime access" : "Unlocked"}
          </div>
          <div className="mt-1 truncate text-[12.5px] text-ink-3">
            {lic.email ?? "Downloads and API keys are on."}
          </div>
        </Link>
        <form action={signOutAction}>
          <button
            type="submit"
            className="mt-1 w-full rounded-xl px-3.5 py-2 text-left text-[12.5px] text-ink-3 hover:bg-white/5 hover:text-ink"
          >
            Sign out
          </button>
        </form>
      </>
    );
  }
  return (
    <div className="rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/6">
      <div className="text-[13px] font-medium">Free preview</div>
      <p className="mt-0.5 text-[12.5px] leading-snug text-ink-3">
        100 free previews. No downloads.
      </p>
      <CheckoutButton className="btn-shine mt-3 flex h-9 w-full items-center justify-center rounded-full text-[13px] font-medium">
        Get VolumeReel
      </CheckoutButton>
      <Link
        href="/signin"
        className="mt-2.5 block text-center text-[12.5px] text-ink-3 hover:text-ink"
      >
        Already bought? Sign in
      </Link>
    </div>
  );
}
