import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './useAuth'
import { computeStatus, effectiveRevenue, localISODate } from '../lib/hives'

function fromRow(row) {
  return {
    id: row.id,
    name: row.name,
    client: row.client,
    site: row.site,
    region: row.region,
    startDate: row.start_date,
    hiveCount: row.hive_count,
    placement: row.placement,
    placementDetail: row.placement_detail,
    beekeeperId: row.beekeeper_id,
    beekeeperName: row.beekeeper_name,
    shareRole: row.share_role || '',
    hostHiveId: row.host_hive_id,
    latitude: row.latitude,
    longitude: row.longitude,
    contactName: row.contact_name ?? '',
    contactPhone: row.contact_phone ?? '',
    contactEmail: row.contact_email ?? '',
    accessNotes: row.access_notes ?? '',
    price: row.price, // null pour un compte standard (masqué par la vue)
    revenue: row.base_revenue == null ? null : effectiveRevenue(row.hive_count, row.price),
    status: row.status ?? computeStatus(row.start_date),
    startYear: row.start_year,
    _termination: {
      serviceEndDate: row.service_end_date ?? null,
      terminationRequestedOn: row.termination_requested_on ?? null,
      terminationBalance: row.termination_balance ?? null,
      terminationBalanceDue: row.termination_balance_due ?? null,
      terminationReason: row.termination_reason ?? '',
    },
  }
}

/** Statut d'un contrat : terminé dès que la fin de service est atteinte, sinon pending / active / renewal. */
function contractStatus(startDate, serviceEndDate) {
  if (serviceEndDate && serviceEndDate <= localISODate()) return 'ended'
  return computeStatus(startDate)
}

function buildContract({ id, hiveId, label, isPrincipal, hiveCount, startDate, price, baseRevenue, term }) {
  const status = contractStatus(startDate, term.serviceEndDate)
  return {
    key: id ?? `main-${hiveId}`,
    id, // null pour le contrat principal (la ligne de la fiche)
    hiveId,
    label,
    isPrincipal,
    hiveCount,
    startDate,
    price: price ?? null,
    revenue: baseRevenue == null ? null : effectiveRevenue(hiveCount, price),
    status,
    terminating: Boolean(term.serviceEndDate) && status !== 'ended',
    ...term,
  }
}

function contractFromExtra(row, label) {
  return buildContract({
    id: row.id,
    hiveId: row.hive_id,
    label,
    isPrincipal: false,
    hiveCount: row.hive_count,
    startDate: row.start_date,
    price: row.price,
    baseRevenue: row.base_revenue,
    term: {
      serviceEndDate: row.service_end_date ?? null,
      terminationRequestedOn: row.termination_requested_on ?? null,
      terminationBalance: row.termination_balance ?? null,
      terminationBalanceDue: row.termination_balance_due ?? null,
      terminationReason: row.termination_reason ?? '',
    },
  })
}

/** Regroupe les contrats d'une fiche : totaux, statut global, contrat qui pilote la jauge. */
function aggregate(fiche, extras, isAdminView) {
  const { _termination, ...base } = fiche
  const main = buildContract({
    id: null,
    hiveId: fiche.id,
    label: 'Contrat 1',
    isPrincipal: true,
    hiveCount: fiche.hiveCount,
    startDate: fiche.startDate,
    price: fiche.price,
    baseRevenue: fiche.revenue,
    term: _termination,
  })
  const contracts = [main, ...extras.map((row, i) => contractFromExtra(row, `Contrat ${i + 2}`))]
  const live = contracts.filter((c) => c.status !== 'ended')
  const pool = live.length ? live : contracts
  const status = !live.length
    ? 'ended'
    : live.some((c) => c.status === 'active')
      ? 'active'
      : live.some((c) => c.status === 'renewal')
        ? 'renewal'
        : 'pending'
  const engagementContract = [...live].sort((a, b) => (a.startDate < b.startDate ? -1 : 1))[0] ?? main
  return {
    ...base,
    contracts,
    status,
    hiveCount: pool.reduce((sum, c) => sum + c.hiveCount, 0),
    revenue: isAdminView ? live.reduce((sum, c) => sum + (c.revenue ?? 0), 0) : null,
    engagementContract,
  }
}

export function useHives() {
  const { isAdmin } = useAuth()
  const [hives, setHives] = useState([])
  const [contracts, setContracts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const refetch = useCallback(async () => {
    const [{ data, error }, { data: extraRows }] = await Promise.all([
      supabase.from('v_hives').select('*').order('created_at', { ascending: false }),
      // Avant la migration 009 cette vue n'existe pas : on continue avec les fiches seules.
      supabase.from('v_hive_contracts').select('*').order('created_at', { ascending: true }),
    ])

    if (error) {
      setError(error.message)
    } else {
      setError(null)
      const extrasByHive = new Map()
      for (const row of extraRows ?? []) {
        if (!extrasByHive.has(row.hive_id)) extrasByHive.set(row.hive_id, [])
        extrasByHive.get(row.hive_id).push(row)
      }
      const fiches = data.map((row) => aggregate(fromRow(row), extrasByHive.get(row.id) ?? [], row.base_revenue != null))
      setHives(fiches)
      // Liste à plat « un contrat = une ligne », pour les analyses (CA, facturations à venir)
      setContracts(
        fiches.flatMap((f) =>
          f.contracts
            .filter((c) => c.status !== 'ended')
            .map((c) => ({ ...f, id: f.id, contractKey: c.key, contractLabel: c.label, hiveCount: c.hiveCount, startDate: c.startDate, price: c.price, revenue: c.revenue, status: c.status }))
        )
      )
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    refetch()

    if (isAdmin) {
      const channel = supabase
        .channel(`hives-realtime-${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'hives' }, () => refetch())
        .subscribe()
      return () => supabase.removeChannel(channel)
    }

    const onFocus = () => refetch()
    window.addEventListener('focus', onFocus)
    const interval = setInterval(refetch, 60_000)
    return () => {
      window.removeEventListener('focus', onFocus)
      clearInterval(interval)
    }
  }, [isAdmin, refetch])

  const addHive = useCallback(
    async (hive) => {
      const { data: userData } = await supabase.auth.getUser()
      const { error } = await supabase.from('hives').insert({
        name: hive.name,
        client: hive.client,
        site: hive.site,
        region: hive.region,
        start_date: hive.startDate,
        hive_count: hive.hiveCount,
        placement: hive.placement,
        placement_detail: hive.placementDetail,
        beekeeper_id: hive.beekeeperId || null,
        share_role: hive.shareRole ?? '',
        host_hive_id: hive.hostHiveId || null,
        latitude: hive.latitude,
        longitude: hive.longitude,
        price: hive.price,
        created_by: userData?.user?.id,
      })
      if (error) throw error
      await refetch()
    },
    [refetch]
  )

  const updateHive = useCallback(
    async (id, patch) => {
      const map = {
        name: 'name',
        client: 'client',
        site: 'site',
        region: 'region',
        startDate: 'start_date',
        hiveCount: 'hive_count',
        placement: 'placement',
        placementDetail: 'placement_detail',
        beekeeperId: 'beekeeper_id',
        shareRole: 'share_role',
        hostHiveId: 'host_hive_id',
        latitude: 'latitude',
        longitude: 'longitude',
        price: 'price',
        contactName: 'contact_name',
        contactPhone: 'contact_phone',
        contactEmail: 'contact_email',
        accessNotes: 'access_notes',
      }
      const payload = {}
      for (const [jsKey, dbKey] of Object.entries(map)) {
        if (patch[jsKey] !== undefined) payload[dbKey] = patch[jsKey]
      }
      const { error } = await supabase.from('hives').update(payload).eq('id', id)
      await refetch()
      if (error) throw error
    },
    [refetch]
  )

  /**
   * Mise à jour de la fiche par un apiculteur : passe par une fonction
   * serveur qui n'accepte QUE les champs d'information (nom, client, adresse,
   * GPS, contact, accès) sur un rucher qui lui est assigné — jamais le prix,
   * le nombre de ruches ni la date de contrat.
   */
  const updateHiveInfo = useCallback(
    async (id, info) => {
      const { error } = await supabase.rpc('update_hive_info', {
        p_id: id,
        p_name: info.name,
        p_client: info.client,
        p_site: info.site,
        p_region: info.region,
        p_placement_detail: info.placementDetail,
        p_latitude: info.latitude,
        p_longitude: info.longitude,
        p_contact_name: info.contactName,
        p_contact_phone: info.contactPhone,
        p_contact_email: info.contactEmail,
        p_access_notes: info.accessNotes,
      })
      await refetch()
      if (error) throw error
    },
    [refetch]
  )

  const removeHive = useCallback(
    async (id) => {
      const { error } = await supabase.from('hives').delete().eq('id', id)
      if (error) throw error
      await refetch()
    },
    [refetch]
  )

  /** Ajoute un contrat (ruches en plus) sur une fiche existante. */
  const addContract = useCallback(
    async (hiveId, { hiveCount, startDate, price }) => {
      const { error } = await supabase.from('hive_contracts').insert({ hive_id: hiveId, hive_count: hiveCount, start_date: startDate, price })
      if (error) throw error
      await refetch()
    },
    [refetch]
  )

  /** Met à jour un contrat : la ligne de la fiche (principal) ou un contrat supplémentaire. */
  const updateContract = useCallback(
    async (contract, payload) => {
      const query = contract.isPrincipal
        ? supabase.from('hives').update(payload).eq('id', contract.hiveId)
        : supabase.from('hive_contracts').update({ ...payload, updated_at: new Date().toISOString() }).eq('id', contract.id)
      const { error } = await query
      if (error) throw error
      await refetch()
    },
    [refetch]
  )

  /** Signale l'arrêt d'un contrat (avec ou sans solde de résiliation). */
  const terminateContract = useCallback(
    (contract, { requestedOn, serviceEndDate, balance, reason }) =>
      updateContract(contract, {
        termination_requested_on: requestedOn,
        service_end_date: serviceEndDate,
        termination_balance: balance ?? null,
        termination_balance_due: balance != null ? requestedOn : null,
        termination_reason: reason ?? '',
      }),
    [updateContract]
  )

  /** Annule un arrêt demandé (impossible si le solde est déjà marqué facturé). */
  const cancelTermination = useCallback(
    async (contract) => {
      let q = supabase.from('billing_events').select('id').eq('hive_id', contract.hiveId).eq('kind', 'termination').is('cancelled_at', null)
      q = contract.id ? q.eq('contract_id', contract.id) : q.is('contract_id', null)
      const { data } = await q
      if (data?.length) throw new Error("Le solde est déjà marqué facturé : annule d'abord cette facturation dans l'onglet Facturation.")
      await updateContract(contract, {
        termination_requested_on: null,
        service_end_date: null,
        termination_balance: null,
        termination_balance_due: null,
        termination_reason: '',
      })
    },
    [updateContract]
  )

  const removeContract = useCallback(
    async (contract) => {
      const { error } = await supabase.from('hive_contracts').delete().eq('id', contract.id)
      if (error) throw error
      await refetch()
    },
    [refetch]
  )

  return { hives, contracts, loading, error, addHive, updateHive, updateHiveInfo, removeHive, addContract, updateContract, terminateContract, cancelTermination, removeContract, refetch }
}
