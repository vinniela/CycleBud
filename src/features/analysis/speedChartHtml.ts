import type { SpeedSample } from '../../domain/rides/postRideAnalysis'
export function buildSpeedChartHtml(segments: readonly (readonly SpeedSample[])[], durationSec: number): string {
  const w=640,h=230,left=48,right=16,top=22,bottom=38
  const max=Math.max(5,...segments.map(s=>s.reduce((n,p)=>Math.max(n,p.kmh),0)))
  const peak = Math.max(0,...segments.map(s=>s.reduce((n,p)=>Math.max(n,p.kmh),0)))
  const ceil=Math.ceil(max/5)*5, duration=Math.max(1,durationSec)
  const x=(n:number)=>(left+n/duration*(w-left-right)).toFixed(2)
  const y=(n:number)=>(h-bottom-n/ceil*(h-top-bottom)).toFixed(2)
  const lines=segments.map(s=>s.length===1 ? `<circle cx="${x(s[0]!.seconds)}" cy="${y(s[0]!.kmh)}" r="2" fill="url(#speedHeat)"/>` : `<polyline points="${s.map(p=>`${x(p.seconds)},${y(p.kmh)}`).join(' ')}" fill="none" stroke="url(#speedHeat)" stroke-width="2" stroke-linejoin="round"/>`).join('')
  const grid=[0,ceil/2,ceil].map(n=>`<line x1="${left}" x2="${w-right}" y1="${y(n)}" y2="${y(n)}" stroke="#34483e"/><text x="${left-7}" y="${Number(y(n))+4}" text-anchor="end">${n.toFixed(0)}</text>`).join('')
  const ticks=[0,duration/2,duration].map(n=>`<text x="${x(n)}" y="${h-12}" text-anchor="middle">${(n/60).toFixed(1)}</text>`).join('')
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><style>html,body{height:100%;margin:0;background:#17281f;color:#c9d8ce;font-family:Arial}svg{display:block;width:100%;height:100%}text{fill:#c9d8ce;font-size:12px}</style></head><body><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="GPS speed in kilometres per hour over elapsed minutes"><defs><linearGradient id="speedHeat" gradientUnits="userSpaceOnUse" x1="0" y1="${y(0)}" x2="0" y2="${y(peak || 1)}"><stop offset="0%" stop-color="#59b8ff"/><stop offset="33.333%" stop-color="#6bdc8b"/><stop offset="66.667%" stop-color="#ffbd59"/><stop offset="100%" stop-color="#ff6868"/></linearGradient></defs><text x="8" y="14">km/h</text>${grid}${lines}${ticks}<text x="320" y="229" text-anchor="middle">Elapsed minutes</text></svg></body></html>`
}
