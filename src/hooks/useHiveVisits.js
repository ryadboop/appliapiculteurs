import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { compressImage } from '../lib/image'

function publicPhotoUrl(path) {
  if (!path) return null
  const { data } = supabase.storage.from('visit-photos').getPublicUrl(path)
  return data?.publicUrl ?? null
}

async function uploadPhoto(hiveId, file) {
  const small = await compressImage(file)
  const ext = (small.name.split('.').pop() || 'jpg').toLowerCase()
  const path = `${hiveId}/${Date.now()}.${ext}`
  const { error } = await supabase.storage.from('visit-photos').upload(path, small, { contentType: small.type || undefined })
  if (error) throw error
  return path
}

export function useHiveVisits() {
  const [visits, setVisits] = useState([])
  const [loading, setLoading] = useState(true)

  const refetch = useCallback(async () => {
    const { data, error } = await supabase.from('hive_visits').select('*').order('visited_at', { ascending: false })
    if (!error) {
      setVisits(
        data.map((v) => ({
          id: v.id,
          hiveId: v.hive_id,
          beekeeperId: v.beekeeper_id,
          visitedAt: v.visited_at,
          photoPath: v.photo_path,
          photoUrl: publicPhotoUrl(v.photo_path),
          note: v.note,
          createdAt: v.created_at,
        }))
      )
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    refetch()
  }, [refetch])

  /** Dernier passage par rucher (le plus récent). */
  const lastVisitByHive = visits.reduce((map, v) => {
    if (!map[v.hiveId] || new Date(v.visitedAt) > new Date(map[v.hiveId].visitedAt)) map[v.hiveId] = v
    return map
  }, {})

  /**
   * Valide un passage. Date ET heure sont posées par la base (visited_at,
   * défaut now()) — jamais transmises par le navigateur. Photo + commentaire
   * obligatoires. La photo est réduite avant envoi puis stockée dans Supabase
   * Storage (bucket visit-photos) : elle ne se perd pas avec l'appli.
   */
  const addVisit = useCallback(
    async ({ hiveId, beekeeperId, photoFile, note }) => {
      if (!photoFile) throw new Error('Une photo de la ruche est obligatoire pour valider ce passage.')
      if (!note || !note.trim()) throw new Error('Un commentaire sur la ruche est obligatoire pour valider ce passage.')
      const photoPath = await uploadPhoto(hiveId, photoFile)
      const { data: userData } = await supabase.auth.getUser()
      const { error } = await supabase.from('hive_visits').insert({
        hive_id: hiveId,
        beekeeper_id: beekeeperId,
        photo_path: photoPath,
        note: note.trim(),
        created_by: userData?.user?.id,
      })
      if (error) throw error
      // Le passage est fait : la date prévue n'a plus lieu d'être.
      await supabase.from('visit_plans').delete().eq('hive_id', hiveId)
      await refetch()
    },
    [refetch]
  )

  /** Corrige le commentaire et/ou la photo d'un passage existant (pas sa date). */
  const updateVisit = useCallback(
    async (visit, { note, photoFile }) => {
      if (!note || !note.trim()) throw new Error('Le commentaire est obligatoire.')
      const patch = { note: note.trim() }
      if (photoFile) patch.photo_path = await uploadPhoto(visit.hiveId, photoFile)
      const { error } = await supabase.from('hive_visits').update(patch).eq('id', visit.id)
      if (error) throw error
      await refetch()
    },
    [refetch]
  )

  return { visits, loading, lastVisitByHive, addVisit, updateVisit, refetch }
}
