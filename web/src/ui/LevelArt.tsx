/** Small spot illustrations printed on the assignment folders. */
export function LevelArt({ level }: { level: string }) {
  const ink = "var(--ink)";
  const paper = "var(--sheet)";
  const red = "var(--action)";
  return (
    <svg aria-hidden="true" className="level-art" viewBox="0 0 220 148" fill={paper}
      stroke={ink} strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round">
      <ellipse cx="114" cy="134" rx="83" ry="6" fill={ink} stroke="none" />
      <path d="M21 52l14 4m-9-19 14 10m157 31-12 6m17 7-13 2M155 16l4-10" fill="none" />
      {level === "1" && <>
        <g transform="rotate(-12 100 80)">
          <path d="M56 24h90v103H56z" fill={ink}/>
          <path d="M51 19h90v103H51z"/>
          <path d="M62 30h68v12H62zM62 54h68M62 64h68M62 76h29v32H62zM99 76h31m-31 10h31m-31 11h31m-31 11h21" fill={ink}/>
        </g>
        <path d="M146 87l44 29q7 8-4 18-5 5-13-1l-37-37z" fill={red}/>
        <path d="M155 102l26 20" stroke={paper} strokeWidth="2"/>
        <circle cx="123" cy="64" r="43" fill={ink}/>
        <circle cx="121" cy="60" r="41"/>
        <circle cx="121" cy="60" r="34" fill="#fff2bd"/>
        <path d="M97 48q6-12 20-14" stroke={paper} strokeWidth="5"/>
        <path d="M99 69h10v10H99zM116 59h10v20h-10zM133 43h10v36h-10z" fill={red}/>
        <path d="M178 19l4 12 11 3-11 4-4 12-4-12-11-4 11-3Z"/>
      </>}
      {level === "2" && <>
        <path d="M51 50h122v45H51z" fill={ink}/>
        <path d="M70 71V14h83v57zM38 51h13v16H38zm135 0h13v16h-13z"/>
        <path d="M82 26h55M82 36h31m-31 10h59"/>
        <path d="M50 72h124l17 48H33z" fill={red}/>
        <path d="M34 116h156v15H34zM61 62h101v15H61z" fill={ink}/>
        <path d="M71 68h80" stroke={paper}/>
        {[0,1].map(row => <g key={row} transform={`translate(${row * -5} ${row * 13})`}>
          {Array.from({length: 8}, (_, i) => <circle key={i} cx={64+i*15} cy="87" r="5"/>)}
        </g>)}
        <rect x="72" y="109" width="77" height="10" rx="3"/>
        <path d="M46 48V20H28M117 48l7 7 12-15" stroke={red} fill="none"/>
      </>}
      {level === "3" && <>
        {[2,1,0].map(i => <g key={i} transform={`translate(${i*17} ${i*-13})`}>
          <path d="M44 45h89l14 18v66H44z" fill={ink}/>
          <path d="M39 41h89l14 18v66H39z"/>
          <path d="M128 41v18h14M52 54h57" fill="none"/>
        </g>)}
        {[0,1,2].map(i => <g key={i} transform={`translate(52 ${65+i*18})`}>
          <rect width={27+i*16} height="10" fill={ink}/>
          <path d={`M${59+i*8} 0l6 6-6 6-6-6z`} fill={red}/>
        </g>)}
        <path d="M157 127l-13 4 1-15 39-57 14 10z" fill={red}/>
        <path d="M157 127l-13 4 1-15zM179 66l14 10"/>
      </>}
      {level === "4" && <g transform="rotate(-12 110 77)">
        <path d="M72 15h92v113H72z"/>
        <path d="M83 27h68v10H83zM83 47h68M83 58h68M83 68h68M83 79h68M83 90h68M83 101h68M83 112h68" fill={ink}/>
        <path d="M81 74l96-36-23 23-67 25zm0 9 96 27-23-22-67-19z"/>
        <g fill="none" stroke={red} strokeWidth="10">
          <ellipse cx="61" cy="57" rx="22" ry="15"/>
          <ellipse cx="61" cy="99" rx="22" ry="15"/>
          <path d="M77 68l14 11-14 10"/>
        </g>
        <circle cx="95" cy="79" r="5" fill={ink}/>
        <path d="M38 120L176 17" stroke={paper} strokeWidth="14"/>
        <path d="M38 120L176 17" stroke={red} strokeWidth="8"/>
      </g>}
      {level === "5" && <g transform="rotate(7 110 74)">
        <path d="M39 40h140v69q0 12-12 12H50q-11 0-11-12z" fill={red}/>
        <path d="M50 122q11 0 11-12V17h119v93q0 12-12 12z"/>
        <path d="M72 28h96v15H72zM72 51h96M72 60h48v39H72zm57 0h39m-39 9h39m-39 10h39m-39 10h39m-39 10h39m-96 11h96" fill={ink}/>
        <path d="M96 63l5 11 13 2-9 9 2 12-11-6-11 6 2-12-9-9 13-2z" fill="#ffd05a" stroke="none"/>
      </g>}
    </svg>
  );
}
