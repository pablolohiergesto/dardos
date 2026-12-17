const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]
const at = (r: number, deg: number) => {
  const a = ((deg - 90) * Math.PI) / 180
  return `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`
}
const ring = (i: number, r1: number, r2: number) => {
  const [a, b] = [i * 18 - 9, i * 18 + 9]
  return `M${at(r1, a)}L${at(r2, a)}A${r2} ${r2} 0 0 1 ${at(r2, b)}L${at(r1, b)}A${r1} ${r1} 0 0 0 ${at(r1, a)}Z`
}

/** Diana con las medidas reales (en mm). */
export function Board() {
  return (
    <svg className="board" viewBox="-226 -226 452 452" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      <circle r="225" className="b-edge" />
      {ORDER.map((n, i) => {
        const odd = i % 2
        return (
          <g key={n}>
            <path d={ring(i, 15.9, 170)} className={odd ? 'b-light' : 'b-dark'} />
            <path d={ring(i, 99, 107)} className={odd ? 'b-green' : 'b-red'} />
            <path d={ring(i, 162, 170)} className={odd ? 'b-green' : 'b-red'} />
            <text
              x={at(194, i * 18).split(' ')[0]}
              y={at(194, i * 18).split(' ')[1]}
              textAnchor="middle"
              dominantBaseline="central"
            >
              {n}
            </text>
          </g>
        )
      })}
      <circle r="15.9" className="b-green" />
      <circle r="6.35" className="b-red" />
    </svg>
  )
}
