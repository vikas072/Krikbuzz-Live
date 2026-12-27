import { useMemo, useState } from 'react';
import { Crosshair } from 'lucide-react';
import type { BallRecord, MatchSnapshot } from '../types/match.ts';

interface WagonWheelChartProps {
  balls: BallRecord[];
  snapshot: MatchSnapshot;
}

type ShotFilter = 'all' | 'four' | 'six' | 'running';

const ZONES = [
  { index: 0, name: 'Long-Off', short: 'L-Off', startDeg: 270, endDeg: 315 },
  { index: 1, name: 'Extra Cover', short: 'Cover', startDeg: 315, endDeg: 360 },
  { index: 2, name: 'Point', short: 'Point', startDeg: 0, endDeg: 45 },
  { index: 3, name: 'Third Man', short: '3rd Man', startDeg: 45, endDeg: 90 },
  { index: 4, name: 'Fine Leg', short: 'F-Leg', startDeg: 90, endDeg: 135 },
  { index: 5, name: 'Square Leg', short: 'Sq Leg', startDeg: 135, endDeg: 180 },
  { index: 6, name: 'Mid-Wicket', short: 'Mid-Wkt', startDeg: 180, endDeg: 225 },
  { index: 7, name: 'Long-On', short: 'L-On', startDeg: 225, endDeg: 270 },
] as const;

const CENTER = 180;
const OUTER_RADIUS = 152;
const INNER_CIRCLE_RADIUS = 72;

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function sectorPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const s = degToRad(startDeg);
  const e = degToRad(endDeg);
  const x1 = cx + r * Math.cos(s);
  const y1 = cy + r * Math.sin(s);
  const x2 = cx + r * Math.cos(e);
  const y2 = cy + r * Math.sin(e);
  return `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
}

interface MappedShot {
  seq: number;
  batter: string;
  bowler: string;
  displayOver: string;
  runsOffBat: number;
  eventType: 'six' | 'four' | 'running';
  zoneIndex: number;
  angleDeg: number;
  radius: number;
  color: string;
}

export function WagonWheelChart({ balls, snapshot }: WagonWheelChartProps) {
  const [shotFilter, setShotFilter] = useState<ShotFilter>('all');
  const [selectedBatter, setSelectedBatter] = useState<string>('ALL');
  const [activeZone, setActiveZone] = useState<number | null>(null);
  const [hoveredZone, setHoveredZone] = useState<number | null>(null);

  const scoringBalls = useMemo(
    () => balls.filter((b) => b.runsOffBat > 0),
    [balls],
  );

  const batters = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of scoringBalls) {
      counts.set(b.batter, (counts.get(b.batter) ?? 0) + b.runsOffBat);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, runs]) => ({ name, runs }));
  }, [scoringBalls]);

  const effectiveBatter =
    selectedBatter !== 'ALL' && batters.some((b) => b.name === selectedBatter)
      ? selectedBatter
      : 'ALL';

  const mappedShots = useMemo<MappedShot[]>(() => {
    return scoringBalls
      .filter((b) => {
        if (effectiveBatter !== 'ALL' && b.batter !== effectiveBatter) return false;
        if (shotFilter === 'four') return b.runsOffBat === 4;
        if (shotFilter === 'six') return b.runsOffBat >= 6;
        if (shotFilter === 'running') return b.runsOffBat > 0 && b.runsOffBat < 4;
        return true;
      })
      .map((b) => {
        const seed = hashString(`${b.batter}:${b.seq}`);
        const zoneIndex = seed % 8;
        const zone = ZONES[zoneIndex]!;
        const subOffset = ((seed >> 4) % 36) + 4.5; // keep rays clearly inside the 45° sector
        const angleDeg = zone.startDeg + subOffset;

        let eventType: 'six' | 'four' | 'running' = 'running';
        let color = '#94A3B8';
        let radius = 48 + ((seed >> 9) % 44); // singles/twos/threes inside outfield
        if (b.runsOffBat >= 6) {
          eventType = 'six';
          color = '#38BDF8';
          radius = OUTER_RADIUS - 2;
        } else if (b.runsOffBat === 4) {
          eventType = 'four';
          color = '#A3E635';
          radius = OUTER_RADIUS - 10;
        }

        return {
          seq: b.seq,
          batter: b.batter,
          bowler: b.bowler,
          displayOver: b.displayOver,
          runsOffBat: b.runsOffBat,
          eventType,
          zoneIndex,
          angleDeg,
          radius,
          color,
        };
      });
  }, [scoringBalls, effectiveBatter, shotFilter]);

  const zoneStats = useMemo(() => {
    const stats = ZONES.map((z) => ({
      index: z.index,
      name: z.name,
      short: z.short,
      runs: 0,
      shots: 0,
      fours: 0,
      sixes: 0,
    }));
    for (const shot of mappedShots) {
      const target = stats[shot.zoneIndex]!;
      target.runs += shot.runsOffBat;
      target.shots += 1;
      if (shot.eventType === 'four') target.fours += 1;
      if (shot.eventType === 'six') target.sixes += 1;
    }
    return stats;
  }, [mappedShots]);

  const totalRuns = useMemo(
    () => mappedShots.reduce((sum, s) => sum + s.runsOffBat, 0),
    [mappedShots],
  );
  const totalFours = useMemo(
    () => mappedShots.filter((s) => s.eventType === 'four').length,
    [mappedShots],
  );
  const totalSixes = useMemo(
    () => mappedShots.filter((s) => s.eventType === 'six').length,
    [mappedShots],
  );

  const selectedZoneInfo = activeZone !== null ? zoneStats[activeZone] ?? null : null;

  return (
    <section
      aria-label="Wagon wheel shot distribution"
      className="rounded-2xl border border-white/10 bg-[#0F1624] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-display text-xl font-bold tracking-wide text-white">
            <Crosshair className="h-4 w-4 text-lime-400" aria-hidden="true" />
            Wagon Wheel Shot Distribution
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            {snapshot.match.teamAShort} vs {snapshot.match.teamBShort} · Click a zone to isolate
            scoring rays
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter shots by batter"
            value={effectiveBatter}
            onChange={(e) => {
              setSelectedBatter(e.target.value);
              setActiveZone(null);
            }}
            className="min-h-[34px] rounded-lg border border-white/10 bg-[#070B14] px-2.5 py-1 text-xs font-medium text-slate-200 focus:border-lime-400/60 focus:outline-none"
          >
            <option value="ALL">All Batters ({scoringBalls.length})</option>
            {batters.map((b) => (
              <option key={b.name} value={b.name}>
                {b.name} ({b.runs})
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#070B14] p-1">
            {(
              [
                { key: 'all', label: 'All' },
                { key: 'four', label: 'Fours' },
                { key: 'six', label: 'Sixes' },
                { key: 'running', label: '1s–3s' },
              ] as const
            ).map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setShotFilter(f.key)}
                className={`min-h-[26px] rounded-md px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  shotFilter === f.key
                    ? 'bg-lime-400 text-[#070B14]'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {scoringBalls.length === 0 ? (
        <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-[#070B14]/60 px-6 py-14 text-center">
          <Crosshair className="h-8 w-8 text-slate-600" aria-hidden="true" />
          <p className="mt-3 text-sm font-medium text-slate-300">No scoring shots yet</p>
          <p className="mt-1 max-w-xs text-xs text-slate-500">
            Once deliveries are bowled and runs are scored off the bat, scoring rays will populate
            across the eight fielding zones.
          </p>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-12 md:items-center">
          {/* Interactive SVG Cricket Ground */}
          <div className="flex flex-col items-center md:col-span-7">
            <svg
              viewBox="0 0 360 360"
              role="img"
              aria-label="Cricket ground wagon wheel showing shot directions"
              className="h-auto w-full max-w-[340px] select-none"
            >
              {/* Outfield turf gradient */}
              <defs>
                <radialGradient id="ww-turf" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#12261E" />
                  <stop offset="72%" stopColor="#0D1C17" />
                  <stop offset="100%" stopColor="#0A1412" />
                </radialGradient>
              </defs>

              <circle
                cx={CENTER}
                cy={CENTER}
                r={OUTER_RADIUS + 4}
                fill="url(#ww-turf)"
                stroke="rgba(255,255,255,0.14)"
                strokeWidth="1.5"
              />

              {/* Clickable 8 fielding sectors */}
              {ZONES.map((z) => {
                const isSelected = activeZone === z.index;
                const isHovered = hoveredZone === z.index;
                const stat = zoneStats[z.index]!;
                const fillOpacity = isSelected
                  ? 0.24
                  : isHovered
                    ? 0.16
                    : activeZone === null && stat.runs > 0
                      ? Math.min(0.11, 0.02 + (stat.runs / Math.max(totalRuns, 1)) * 0.28)
                      : 0;
                return (
                  <path
                    key={z.index}
                    d={sectorPath(CENTER, CENTER, OUTER_RADIUS, z.startDeg, z.endDeg)}
                    fill={isSelected ? '#A3E635' : '#38BDF8'}
                    fillOpacity={fillOpacity}
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="1"
                    className="cursor-pointer transition-opacity"
                    onMouseEnter={() => setHoveredZone(z.index)}
                    onMouseLeave={() => setHoveredZone((prev) => (prev === z.index ? null : prev))}
                    onClick={() => setActiveZone((prev) => (prev === z.index ? null : z.index))}
                  >
                    <title>
                      {z.name}: {stat.runs} runs ({stat.shots} shots)
                    </title>
                  </path>
                );
              })}

              {/* 30-yard inner circle */}
              <circle
                cx={CENTER}
                cy={CENTER}
                r={INNER_CIRCLE_RADIUS}
                fill="none"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1"
                strokeDasharray="4 4"
                className="pointer-events-none"
              />

              {/* Pitch strip */}
              <rect
                x={CENTER - 6}
                y={CENTER - 18}
                width={12}
                height={36}
                rx={2}
                fill="#C2A878"
                fillOpacity="0.45"
                stroke="rgba(255,255,255,0.25)"
                strokeWidth="0.75"
                className="pointer-events-none"
              />

              {/* Shot rays */}
              <g className="pointer-events-none">
                {mappedShots.map((shot) => {
                  const rad = degToRad(shot.angleDeg);
                  const tx = CENTER + shot.radius * Math.cos(rad);
                  const ty = CENTER + shot.radius * Math.sin(rad);
                  const dimmed = activeZone !== null && activeZone !== shot.zoneIndex;
                  return (
                    <g key={shot.seq} opacity={dimmed ? 0.14 : 0.92}>
                      <line
                        x1={CENTER}
                        y1={CENTER}
                        x2={tx}
                        y2={ty}
                        stroke={shot.color}
                        strokeWidth={shot.eventType === 'six' ? 2.2 : shot.eventType === 'four' ? 1.9 : 1.3}
                        strokeLinecap="round"
                      />
                      <circle
                        cx={tx}
                        cy={ty}
                        r={shot.eventType === 'six' ? 3.2 : shot.eventType === 'four' ? 2.6 : 1.9}
                        fill={shot.color}
                      />
                    </g>
                  );
                })}
              </g>

              {/* Zone perimeter labels */}
              {ZONES.map((z) => {
                const midRad = degToRad((z.startDeg + z.endDeg) / 2);
                const lx = CENTER + (OUTER_RADIUS + 18) * Math.cos(midRad);
                const ly = CENTER + (OUTER_RADIUS + 18) * Math.sin(midRad);
                const isSelected = activeZone === z.index;
                return (
                  <text
                    key={`lbl-${z.index}`}
                    x={lx}
                    y={ly}
                    textAnchor="middle"
                    dominantBaseline="central"
                    onClick={() => setActiveZone((prev) => (prev === z.index ? null : z.index))}
                    className={`cursor-pointer text-[9.5px] font-semibold tracking-tight ${
                      isSelected ? 'fill-lime-300' : 'fill-slate-400 hover:fill-white'
                    }`}
                  >
                    {z.short}
                  </text>
                );
              })}

              {/* Center marker */}
              <circle cx={CENTER} cy={CENTER} r="3" fill="#FFFFFF" className="pointer-events-none" />
            </svg>

            {/* Legend */}
            <div className="mt-2 flex flex-wrap items-center justify-center gap-4 text-[11px] text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-400" aria-hidden="true" />
                Sixes ({totalSixes})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-lime-400" aria-hidden="true" />
                Fours ({totalFours})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-400" aria-hidden="true" />
                1s–3s ({mappedShots.length - totalFours - totalSixes})
              </span>
            </div>
          </div>

          {/* Zone breakdown sidebar */}
          <div className="space-y-2.5 md:col-span-5">
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#070B14] px-3.5 py-2.5">
              <div>
                <p className="text-[11px] font-medium text-slate-400">
                  {selectedZoneInfo ? selectedZoneInfo.name : 'All Fielding Zones'}
                </p>
                <p className="font-mono text-lg font-bold tabular-nums text-white">
                  {selectedZoneInfo ? selectedZoneInfo.runs : totalRuns}{' '}
                  <span className="text-xs font-normal text-slate-400">runs</span>
                </p>
              </div>
              {activeZone !== null ? (
                <button
                  type="button"
                  onClick={() => setActiveZone(null)}
                  className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:text-white"
                >
                  Clear Zone
                </button>
              ) : (
                <span className="font-mono text-xs tabular-nums text-lime-300">
                  {mappedShots.length} shots
                </span>
              )}
            </div>

            <div className="divide-y divide-white/[0.06] overflow-hidden rounded-xl border border-white/10 bg-[#070B14]">
              {zoneStats.map((z) => {
                const isSelected = activeZone === z.index;
                const pct = totalRuns > 0 ? Math.round((z.runs / totalRuns) * 100) : 0;
                return (
                  <button
                    key={z.index}
                    type="button"
                    onClick={() => setActiveZone((prev) => (prev === z.index ? null : z.index))}
                    className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? 'bg-lime-400/10 text-white'
                        : 'text-slate-300 hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium truncate">{z.name}</span>
                        <span className="font-mono text-xs font-semibold tabular-nums text-white">
                          {z.runs}
                          <span className="ml-1 text-[10px] font-normal text-slate-400">
                            ({pct}%)
                          </span>
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                        <div
                          className={`h-full rounded-full transition-all ${
                            isSelected ? 'bg-lime-400' : 'bg-sky-400/75'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] tabular-nums text-slate-500">
                      {z.fours}×4 · {z.sixes}×6
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
