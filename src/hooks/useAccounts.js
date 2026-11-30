import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

/** Comptes de connexion (admin uniquement) : rôle, apiculteur lié. */
export function useAccounts() {
  const [accounts, setAccounts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const refetch = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_list_accounts')
    if (error) {
      setError(
        error.message?.includes('admin_list_accounts')
          ? "La migration 007 n'a pas encore été exécutée dans Supabase."
          : error.message
      )
    } else {
      setError(null)
      setAccounts(
        data.map((a) => ({
          userId: a.user_id,
          email: a.email,
          createdAt: a.created_at,
          lastSignInAt: a.last_sign_in_at,
          isAdmin: a.is_admin,
          beekeeperId: a.beekeeper_id,
          beekeeperName: a.beekeeper_name,
        }))
      )
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    refetch()
  }, [refetch])

  const setAdmin = useCallback(
    async (userId, isAdmin) => {
      const { error } = await supabase.rpc('admin_set_admin', { p_user_id: userId, p_is_admin: isAdmin })
      if (error) throw error
      await refetch()
    },
    [refetch]
  )

  const linkBeekeeper = useCallback(
    async (beekeeperId, userId) => {
      const { error } = await supabase.rpc('admin_link_beekeeper', { p_beekeeper_id: beekeeperId, p_user_id: userId })
      if (error) throw error
      await refetch()
    },
    [refetch]
  )

  return { accounts, loading, error, setAdmin, linkBeekeeper, refetch }
}
