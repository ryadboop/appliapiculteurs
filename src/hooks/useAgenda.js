import { useMemo, useState } from 'react'
import { useAuth } from './useAuth'
import { useHives } from './useHives'
import { useHiveVisits } from './useHiveVisits'
import { useVisitPlans } from './useVisitPlans'
import { visitState, VISIT_KIND_ORDER } from '../lib/hives'

/** Données + actions communes aux pages "Mes ruches" et "Passages". */
export function useAgenda({ onlyMine }) {
  const { myBeekeeperId, isAdmin } = useAuth()
  const { hives, loading: hivesLoading, refetch: refetchHives } = useHives()
  const { visits, lastVisitByHive, addVisit, updateVisit } = useHiveVisits()
  const { planByHive, setPlan, clearPlan, refetch: refetchPlans } = useVisitPlans()
  const [modal, setModal] = useState(null) // { type: 'log'|'plan'|'edit', hive, visit }

  const rows = useMemo(() => {
    const active = hives.filter((h) => h.status !== 'ended')
    const base = onlyMine || !isAdmin ? active.filter((h) => h.beekeeperId === myBeekeeperId) : active
    return base
      .map((h) => {
        const lastVisit = lastVisitByHive[h.id]
        const state = visitState(h, lastVisit, planByHive[h.id])
        return { hive: h, lastVisit, state }
      })
      .sort((a, b) => VISIT_KIND_ORDER[a.state.kind] - VISIT_KIND_ORDER[b.state.kind] || a.state.daysUntilDue - b.state.daysUntilDue)
  }, [hives, onlyMine, isAdmin, myBeekeeperId, lastVisitByHive, planByHive])

  const counts = useMemo(() => {
    const c = { overdue: 0, soon: 0, planned: 0, ok: 0, pending: 0 }
    rows.forEach((r) => (c[r.state.kind] += 1))
    return c
  }, [rows])

  const validate = async (payload) => {
    await addVisit(payload)
    await refetchPlans()
  }

  return {
    rows,
    counts,
    visits,
    hives,
    loading: hivesLoading,
    modal,
    setModal,
    validate,
    updateVisit,
    setPlan,
    clearPlan,
    refetchHives,
    isAdmin,
    myBeekeeperId,
  }
}
