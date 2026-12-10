export const ends = ['front','rear'] as const
export const sides = ['left','right'] as const
export type End = typeof ends[number]
export type Side = typeof sides[number]
export function positionLabel(part:{mountEnd?:End|null;mountSide?:Side|null}) {
 return [part.mountEnd,part.mountSide].filter(Boolean).join(' · ') || 'Position unspecified'
}
