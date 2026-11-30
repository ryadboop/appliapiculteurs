import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export const SLOTS = [
  { id: 'matin', label: 'Matin' },
  { id: 'apres_midi', label: 'Après-midi' },
]

/** Disponibilités d'animation : un enregistrement par (apiculteur, jour, demi-journée). */
export function useAvailabilities() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)

  const refetch = useCallback(async () => {
    const { data, error } = await supabase.from('availabilities').select('beekeeper_id, day, slot')
    if (!error) setRows(data.map((r) => ({ beekeeperId: r.beekeeper_id, day: r.day, slot: r.slot })))
    setLoading(false)
  }, [])

  useEffect(() => {
    refetch()
  }, [refetch])

  /** Coche ou décoche des créneaux (liste de { day, slot }) pour un apiculteur. */
  const setSlots = useCallback(
    async (beekeeperId, slots, on) => {
      // mise à jour immédiate de l'écran, puis synchronisation
      setRows((list) => {
        const key = (r) => `${r.beekeeperId}|${r.day}|${r.slot}`
        const map = new Map(list.map((r) => [key(r), r]))
        for (const s of slots) {
          const r = { beekeeperId, day: s.day, slot: s.slot }
          if (on) map.set(key(r), r)
          else map.delete(key(r))
        }
        return [...map.values()]
      })
      if (on) {
        const { error } = await supabase
          .from('availabilities')
          .upsert(slots.map((s) => ({ beekeeper_id: beekeeperId, day: s.day, slot: s.slot })), { onConflict: 'beekeeper_id,day,slot', ignoreDuplicates: true })
        if (error) {
          await refetch()
          throw error
        }
      } else {
        for (const s of slots) {
          const { error } = await supabase.from('availabilities').delete().eq('beekeeper_id', beekeeperId).eq('day', s.day).eq('slot', s.slot)
          if (error) {
            await refetch()
            throw error
          }
        }
      }
    },
    [refetch]
  )

  return { rows, loading, setSlots, refetch }
}
