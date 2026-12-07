import type { Metadata } from "next";
import Link from "next/link";
import { APP_NAME } from "@called/core";

type SP = { q?: string; side?: string; m?: string; p?: string };
function og(sp: SP) {
  const p = new URLSearchParams();
  if (sp.q) p.set("q", sp.q.slice(0, 200));
  p.set("side", sp.side === "NO" ? "NO" : "YES");
  if (sp.m) p.set("m", sp.m);
  if (sp.p) p.set("p", sp.p);
  return `/api/og?${p.toString()}`;
}

export function generateMetadata({ searchParams }: { searchParams: SP }): Metadata {
  const title = `I called it on ${APP_NAME}`;
  const description = searchParams.q ? `${searchParams.side === "NO" ? "NO" : "YES"} on “${searchParams.q}” — ${searchParams.m ?? "?"}×` : "Bet on what happens next.";
  const image = { url: og(searchParams), width: 1200, height: 630 };
  return { title, description, openGraph: { title, description, images: [image] }, twitter: { card: "summary_large_image", title, description, images: [image.url] } };
}

export default function SharePage({ searchParams }: { searchParams: SP }) {
  const side = searchParams.side === "NO" ? "NO" : "YES";
  return (
    <div className="mx-auto max-w-3xl py-2">
      <p className="caps text-mute">Verified win · {APP_NAME}</p>
      <h1 className="mt-2 border-b border-rule-strong pb-3 font-serif text-[56px] leading-[0.9] tracking-display md:text-[80px]">Called it.</h1>
      {searchParams.q && (
        <p className="mt-4 text-[15px] text-ink-2">
          <span className={side === "YES" ? "font-semibold text-yes" : "font-semibold text-no"}>{side}</span> on “{searchParams.q}”{searchParams.m && <> at <span className="num font-semibold text-ink">{searchParams.m}×</span></>}
        </p>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={og(searchParams)} alt="I called it share card" width={1200} height={630} className="mt-5 aspect-[1200/630] w-full border border-rule-strong shadow-hard" />
      <Link href="/app" className="mt-8 inline-flex h-12 items-center rounded-sm bg-signal px-6 font-semibold text-white shadow-hard transition-transform duration-150 hover:translate-x-px hover:translate-y-px hover:shadow-hard-sm">Make your own call</Link>
    </div>
  );
}
