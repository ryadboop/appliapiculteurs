import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

/** Date de passage prévue par rucher (une seule à la fois). */
export function useVisitPlans() {
  const [plans, setPlans] = useState([])
  const [loading, setLoading] = useState(true)

  const refetch = useCallback(async () => {
    const { data, error } = await supabase.from('visit_plans').select('*')
    if (!error) setPlans(data.map((p) => ({ hiveId: p.hive_id, plannedDate: p.planned_date })))
    setLoading(false)
  }, [])

  useEffect(() => {
    refetch()
  }, [refetch])

  const planByHive = Object.fromEntries(plans.map((p) => [p.hiveId, p]))

  const setPlan = useCallback(
    async (hiveId, plannedDate) => {
      const { data: userData } = await supabase.auth.getUser()
      const { error } = await supabase
        .from('visit_plans')
        .upsert({ hive_id: hiveId, planned_date: plannedDate, planned_by: userData?.user?.id, updated_at: new Date().toISOString() })
      if (error) throw error
      await refetch()
    },
    [refetch]
  )

  const clearPlan = useCallback(
    async (hiveId) => {
      const { error } = await supabase.from('visit_plans').delete().eq('hive_id', hiveId)
      if (error) throw error
      await refetch()
    },
    [refetch]
  )

  return { plans, planByHive, loading, setPlan, clearPlan, refetch }
}
