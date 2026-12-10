import type { ElevationSample } from '../../domain/rides/elevation'
export function elevationChartHtml(segments:ElevationSample[][]):string{
 let lo=Infinity,hi=-Infinity,duration=1
 for(const group of segments)for(const p of group){lo=Math.min(lo,p.metres);hi=Math.max(hi,p.metres);duration=Math.max(duration,p.seconds)}
 if(!Number.isFinite(lo)){lo=0;hi=1}if(hi-lo<10){lo-=5;hi+=5}
 const x=(t:number)=>(52+t/duration*566).toFixed(2),y=(a:number)=>(185-(a-lo)/(hi-lo)*155).toFixed(2)
 const lines=segments.map(s=>`<polyline points="${s.map(p=>`${x(p.seconds)},${y(p.metres)}`).join(' ')}" fill="none" stroke="#b8ed9e" stroke-width="2"/>`).join('')
 const ticks=[lo,(lo+hi)/2,hi].map(a=>`<text x="45" y="${Number(y(a))+4}" text-anchor="end">${Math.round(a)}</text><line x1="52" x2="618" y1="${y(a)}" y2="${y(a)}" stroke="#34483e"/>`).join('')
 return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>body{margin:0;background:#17281f}svg{width:100%;height:100%}text{fill:#c9d8ce;font:12px Arial}</style></head><body><svg viewBox="0 0 640 230" role="img" aria-label="Estimated GPS altitude over elapsed minutes"><text x="8" y="14">metres</text>${ticks}${lines}<text x="52" y="208">0</text><text x="618" y="208" text-anchor="end">${(duration/60).toFixed(1)}</text><text x="320" y="228" text-anchor="middle">Elapsed minutes</text></svg></body></html>`
}
