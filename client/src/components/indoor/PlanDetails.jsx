import { useId } from "react";

// Furniture and planting are illustrative symbols drawn in local plan units.
export function RoomInterior({ room, residential }) {
  const { width, height, type } = room;
  if (!["hall", "staff", "club", "bay", "stairs"].includes(type)) return null;
  const vertical = height > width;
  const length = vertical ? height : width;
  const depth = vertical ? width : height;
  const count = Math.min(type === "staff" ? 4 : 6, Math.floor((length - 16) / 46));
  return <svg className="room-interior" aria-hidden="true" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
    <g transform={vertical ? `translate(${width} 0) rotate(90)` : undefined}>
      {type === "stairs" ? <g className="plan-flight">
        <rect x="8" y="8" width={length - 16} height={depth - 16} />
        {Array.from({ length: Math.floor((length - 20) / 8) }, (_, index) =>
          <path key={index} d={`M${16 + index * 8} 9v${depth - 18}`} />)}
      </g> : residential && type === "hall" ? <g stroke="#949582">
        <rect x="8" y="6" width="32" height="17" rx="2" fill="#c0ccc0" />
        <rect x="10" y="8" width="8" height="13" rx="2" fill="#f6f1e5" />
      </g> : Array.from({ length: count }, (_, index) =>
        <g key={index} transform={`translate(${12 + index * (length - 16) / count} 6)`}>
          <rect x="7" y="9" width="12" height="9" rx="3" fill="#8d9d91" />
          <rect width="27" height="12" rx="2" fill={type === "staff" ? "#cba477" : "#d6bb97"} />
        </g>)}
    </g>
  </svg>;
}

export function CourtyardGarden({ openWing }) {
  const canopy = useId().replace(/:/g, "");
  return <svg className={`plan-garden${openWing ? " open-wing-garden" : ""}`} aria-hidden="true" viewBox="0 0 480 210" preserveAspectRatio="none">
    <defs><radialGradient id={canopy} cx=".32" cy=".25" r=".85"><stop stopColor="#bdce98"/><stop offset=".55" stopColor="#8aa879"/><stop offset="1" stopColor="#648569"/></radialGradient></defs>
    <path fill="#e6dac1" d="M213 0h54v210h-54z" />
    {[[36,35,22],[79,26,14],[435,36,23],[451,74,14],[52,177,23],[419,171,24]].map(([x,y,r]) =>
      <g key={x} transform={`translate(${x} ${y})`}><ellipse cx="5" cy="6" rx={r} ry={r*.92} fill="#415c4338"/>
        <g transform={`scale(${r/24})`}>
          <path fill={`url(#${canopy})`} d="M-21-5Q-24-17-12-18Q-5-27 4-21Q16-24 19-14Q28-8 22 2Q26 13 15 16Q11 26 0 21Q-10 26-16 17Q-26 15-21 5Q-26 0-21-5Z"/>
          <path d="M-15-7q0-6 6-7m3-2q5-3 10 0m-14 7q3-4 7-3" fill="none" stroke="#e1e8ba" strokeOpacity=".52" strokeWidth="1.6" strokeLinecap="round"/>
        </g></g>)}
  </svg>;
}
