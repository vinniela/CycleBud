import type { Database } from '../supabase/database.types'
import { supabase } from '../supabase/client'

type PassportRow = Database['public']['Views']['county_passport_api']['Row']

export type PassportSummary = {
  rows: PassportRow[]
  visitedCount: number
  totalCount: number
  progressPercent: number
}

export async function getPassportSummary(): Promise<PassportSummary> {
  const { data, error } = await supabase
    .from('county_passport_api')
    .select('*')
    .order('county_code', { ascending: true })

  if (error) throw error
  const rows = data ?? []
  const visitedCount = rows.filter(row => row.visited === true).length
  const totalCount = rows.length

  return {
    rows,
    visitedCount,
    totalCount,
    progressPercent: totalCount === 0 ? 0 : Math.round((visitedCount / totalCount) * 100)
  }
}
