import type { LeaderRow } from "@called/core";
import { EnterAppButton } from "./EnterAppButton";
import { usd } from "./format";
import { PaperBadge } from "./PaperBadge";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";

export function Leaderboard({ rows, paper }: { rows: LeaderRow[]; paper: boolean }) {
  return (
    <section id="leaderboard" className="mx-auto max-w-[1400px] px-5 py-24 sm:px-8 sm:py-36">
      <SectionHeading
        index="05"
        eyebrow="Leaderboard"
        title={
          <>
            Top
            <br />
            callers.
          </>
        }
        sub={
          <span className="flex flex-col items-start gap-3">
            Ranked by realized P&L. Private bettors appear as Anonymous. Follow any of them and copy their next call.
            {paper && <PaperBadge label="Paper demo values" />}
          </span>
        }
      />
      <Reveal className="mt-14 overflow-hidden rounded-3xl border border-line">
        <table className="w-full text-left">
          <thead className="bg-night text-[11px] uppercase tracking-[0.14em] text-mute">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium sm:px-6">#</th>
              <th scope="col" className="px-2 py-3 font-medium">Caller</th>
              <th scope="col" className="hidden px-2 py-3 font-medium sm:table-cell">Win rate</th>
              <th scope="col" className="hidden px-2 py-3 font-medium md:table-cell">Streak</th>
              <th scope="col" className="px-4 py-3 text-right font-medium sm:px-6">P&L</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.rank} className="border-t border-line transition-colors hover:bg-night">
                <td className="num px-4 py-5 text-2xl font-semibold text-mute sm:px-6 sm:text-3xl">{String(r.rank).padStart(2, "0")}</td>
                <td className="px-2 py-5">
                  {r.user ? (
                    <div>
                      <div className="font-semibold">{r.user.displayName}</div>
                      <div className="num text-xs text-mute">{r.user.address}</div>
                    </div>
                  ) : (
                    <div>
                      <div className="font-semibold">Anonymous</div>
                      <div className="num text-xs text-mute">private bettor</div>
                    </div>
                  )}
                </td>
                <td className="num hidden px-2 py-5 sm:table-cell">
                  {(r.winRate * 100).toFixed(1)}% <span className="text-mute">· {r.wins}/{r.bets}</span>
                </td>
                <td className="num hidden px-2 py-5 md:table-cell">{r.user?.streak ? `${r.user.streak} straight` : "—"}</td>
                <td className={`num px-4 py-5 text-right text-lg font-semibold sm:px-6 sm:text-xl ${r.pnl >= 0 ? "text-lime" : "text-white"}`}>
                  {r.pnl >= 0 ? "+" : "−"}
                  {usd(Math.abs(r.pnl))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Reveal>
      <div className="mt-6 flex justify-end">
        <EnterAppButton variant="bare" magnetic={false} className="text-sm text-mute underline-offset-4 transition-colors hover:text-white hover:underline">
          Full leaderboard →
        </EnterAppButton>
      </div>
    </section>
  );
}
