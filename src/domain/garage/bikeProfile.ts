import type { Bike, BikeDraft } from '../../services/garage/garage'

export function isRetired(bike: Bike): boolean { return !!bike.retired_at }
export function bikeDraft(bike: Bike): BikeDraft {
  return { id: bike.id, name: bike.name, type: bike.type, brand: bike.brand ?? '', model: bike.model ?? '',
    notes: bike.notes ?? '', frameIdentifier: bike.frame_identifier ?? '', ownershipDate: bike.ownership_date ?? '' }
}
export function validOwnershipDate(value: string): boolean {
  if (!value) return true
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value &&
    value <= new Date().toISOString().slice(0, 10)
}
