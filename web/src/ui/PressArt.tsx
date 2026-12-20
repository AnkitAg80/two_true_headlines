/** Two-colour illustration printed above the example. */
export function PressArt() {
  return (
    <svg className="engraving" viewBox="0 0 480 129" fill="none" stroke="currentColor" aria-hidden="true">
      <defs>
        <pattern id="screen" width="3" height="3" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="1.25" fill="#b3332c" stroke="none" />
        </pattern>
        <pattern id="hatch" width="3" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
          <path d="M1 0v4" strokeWidth="1.3" />
        </pattern>
        <g id="window">
          <path d="M0 0v-13a5 5 0 0 1 10 0V0z" fill="currentColor" />
          <path d="M5-18V0m-5-11h10M0-6h10" stroke="var(--sheet)" strokeWidth=".8" />
          <path d="M-2 2h14m-14-14a7 7 0 1 1 14 0" />
        </g>
        <g id="wing">
          <path d="M0 123V59l17-16h91v80Z" fill="var(--sheet)" />
          <path d="M0 59l17-16h91v16z" fill="url(#hatch)" />
          <path d="M0 59h108M2 62h106M1 90h107M1 118h107" strokeWidth="2.5" />
          <path d="M3 65h105M3 87h105M3 93h105M4 121h104M6 63v55M9 63v55" />
          {[15, 36, 57, 78].map(x => <g key={x}>
            <use href="#window" x={x} y="84" /><use href="#window" x={x} y="115" />
          </g>)}
        </g>
        <g id="grove">
          <path d="M-6 129V78q8-11 13-1 0-19 18-11 9-14 15 0 15-1 13 14 10-5 13 9 2-10 15-7-2-9 12-8 12-12 17 2 14-6 11 11 13 5 5 16 21-4 17 12 13-4 18 14Z" fill="var(--sheet)" />
          <path d="M-6 129V86l8-6 4 7 7-13 9 9 6-13 4 17 7-11 5 13 10-4 9 18 9-15 9 10 7-19 5 12 8-11 4 9 11-7-2 17 10-5-5 17 10-5 4 9 7-3 5 17Z" fill="url(#hatch)" />
          <path d="M0 129V95l11 6 8-10 10 17 4-29 1 22 12-11-11 17 12 11 5-20 10 16 18-12 12 12 7-22 2 20 9-13-6 17 13-4 4 10 15-3 16 10Z" fill="currentColor" />
          <path d="M-8 54h96M0 50h53m-40-5h59m-33-4H3q15-9 24-7 11-16 29-3 20-6 34 10h42M85 34h18m-96-6h14m15-9h49" opacity=".58" />
        </g>
      </defs>
      <circle cx="322" cy="60" r="52" stroke="none" fill="url(#screen)" />
      <path d="M100 17q5-1 10 5 2-7 9-7m8 14q4-3 9 3 2-6 9-6m17-18q4-2 9 3 3-6 8-6M385 18l7 3 8-5" strokeWidth="2" />
      <use href="#wing" x="96" /><use href="#wing" transform="translate(384) scale(-1 1)" />
      <path d="M221 58V22L240 7l19 15v36" fill="var(--sheet)" />
      <path d="M217 23l23-18 23 18ZM219 26h42M240 0v8" fill="currentColor" strokeWidth="2" />
      <circle cx="240" cy="38" r="9" strokeWidth="2" />
      <path d="M240 31v7l5 3m-21-13v23m32-23v23" strokeWidth="1.6" />
      <path d="M182 129V70l58-23 58 23v59" fill="var(--sheet)" />
      <path d="M179 70l61-24 61 24zm8 8h106v41H187z" fill="currentColor" />
      <path d="M195 67l45-17 45 17Z" fill="var(--sheet)" />
      <path d="M211 64l29-11 29 11Z" fill="url(#hatch)" />
      <path d="M180 74h120m-119 3h118m-118 42h118m-122 3h126m-132 3h138M0 128h480" strokeWidth="2" />
      {[189,207,225,247,265,283].map(x => (
        <path key={x} transform={`translate(${x} 77)`} d="M-2 0h12v4H8v34h2v4H-2v-4h2V4h-2ZM2 5v32M5 5v32" fill="var(--sheet)" />
      ))}
      <use href="#grove" /><use href="#grove" transform="translate(480) scale(-1 1)" />
    </svg>
  );
}
