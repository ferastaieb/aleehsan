type StampDiscProps = { className?: string };

const RINGS = [
  // The wooden stamp's pattern: three large spirals, small ones between them.
  { x: 128, y: 132, radii: [58, 43, 28, 13] },
  { x: 268, y: 126, radii: [62, 47, 31, 14] },
  { x: 204, y: 262, radii: [66, 50, 34, 16] },
  { x: 98, y: 236, radii: [30, 17] },
  { x: 312, y: 226, radii: [31, 18] },
  { x: 198, y: 58, radii: [24, 12] },
];
const NOTCHES = [
  "M128 300l24-22M112 284l24-22M144 316l22-22",
  "M284 316l-20-24M300 302l-20-24M314 286l-18-22",
  "M198 176l0 14M186 176l0 14M210 176l0 14",
];

/** The stamped disc the initiative bakes, drawn from its wooden mould. */
export default function StampDisc({ className }: StampDiscProps) {
  return (
    <svg viewBox="0 0 400 400" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="disc-crust" cx="38%" cy="30%" r="78%">
          <stop offset="0" stopColor="#f7d489" />
          <stop offset="0.55" stopColor="#e5a94c" />
          <stop offset="1" stopColor="#b06f26" />
        </radialGradient>
      </defs>
      <ellipse cx="206" cy="212" rx="186" ry="184" fill="#04130b" opacity="0.35" />
      <circle cx="200" cy="198" r="186" fill="#94591c" />
      <circle cx="200" cy="194" r="184" fill="url(#disc-crust)" />
      <circle cx="200" cy="194" r="172" fill="none" stroke="#fbe3a9" strokeWidth="3" opacity="0.6" />
      {[
        { color: "#8f5419", shift: 0, width: 7 },
        { color: "#fce6b2", shift: 3.5, width: 2.5 },
      ].map(({ color, shift, width }) => (
        <g
          key={color}
          fill="none"
          stroke={color}
          strokeWidth={width}
          strokeLinecap="round"
          opacity="0.75"
          transform={`translate(${shift} ${shift})`}
        >
          {RINGS.flatMap(({ x, y, radii }) =>
            radii.map((r) => <circle key={`${x}-${r}`} cx={x} cy={y} r={r} />),
          )}
          {NOTCHES.map((d) => (
            <path key={d} d={d} />
          ))}
        </g>
      ))}
    </svg>
  );
}
