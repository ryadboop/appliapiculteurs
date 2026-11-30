import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

export function useNotifications(enabled = true) {
  const [items, setItems] = useState([])

  const refetch = useCallback(async () => {
    const { data, error } = await supabase
      .from('notifications')
      .select('id, kind, title, body, link, hive_id, created_at, read_at')
      .order('created_at', { ascending: false })
      .limit(50)
    if (!error) setItems(data)
  }, [])

  useEffect(() => {
    if (!enabled) return
    let alive = true
    const run = async () => {
      // met à jour les rappels (passage à faire / prévu demain) puis recharge
      await supabase.rpc('refresh_my_notifications')
      if (alive) await refetch()
    }
    run()
    const id = setInterval(run, 60_000)
    const onFocus = () => run()
    window.addEventListener('focus', onFocus)
    return () => {
      alive = false
      clearInterval(id)
      window.removeEventListener('focus', onFocus)
    }
  }, [enabled, refetch])

  const markRead = useCallback(async (id) => {
    setItems((list) => list.map((n) => (n.id === id ? { ...n, read_at: n.read_at ?? new Date().toISOString() } : n)))
    await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id).is('read_at', null)
  }, [])

  const markAllRead = useCallback(async () => {
    const now = new Date().toISOString()
    setItems((list) => list.map((n) => ({ ...n, read_at: n.read_at ?? now })))
    await supabase.from('notifications').update({ read_at: now }).is('read_at', null)
  }, [])

  const unread = items.filter((n) => !n.read_at).length
  return { items, unread, markRead, markAllRead, refetch }
}
