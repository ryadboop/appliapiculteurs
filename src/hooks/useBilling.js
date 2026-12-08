import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './useAuth'

const fromRow = (r) => ({
  id: r.id,
  hiveId: r.hive_id,
  contractId: r.contract_id,
  dueDate: r.due_date,
  kind: r.kind,
  amount: r.amount,
  validatedAt: r.validated_at,
  validatedBy: r.validated_by_label || '',
})

/** Facturations validées (non annulées). Réservé aux admins : la base refuse la lecture aux autres. */
export function useBilling() {
  const { isAdmin, user } = useAuth()
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const refetch = useCallback(async () => {
    if (!isAdmin) return
    const { data, error } = await supabase.from('billing_events').select('*').is('cancelled_at', null).order('validated_at', { ascending: false })
    if (error) setError(error.message)
    else {
      setError(null)
      setEvents(data.map(fromRow))
    }
    setLoading(false)
  }, [isAdmin])

  useEffect(() => {
    refetch()
    const onFocus = () => refetch()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [refetch])

  const label = user?.email ? user.email.split('@')[0] : ''

  const validate = useCallback(
    async (item) => {
      const { data, error } = await supabase
        .from('billing_events')
        .insert({
          hive_id: item.hive.id,
          contract_id: item.contract.id,
          due_date: item.dueDate,
          kind: item.kind,
          amount: item.amount,
          validated_by_label: label,
        })
        .select('id')
        .single()
      if (error) throw error
      await refetch()
      return data?.id
    },
    [refetch, label]
  )

  const cancel = useCallback(
    async (eventId) => {
      const { error } = await supabase
        .from('billing_events')
        .update({ cancelled_at: new Date().toISOString(), cancelled_by: user?.id ?? null, cancelled_by_label: label })
        .eq('id', eventId)
      if (error) throw error
      await refetch()
    },
    [refetch, user, label]
  )

  return { events, loading, error, validate, cancel, refetch }
}
