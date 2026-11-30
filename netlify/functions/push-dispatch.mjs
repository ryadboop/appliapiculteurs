// Fonction planifiée Netlify (toutes les 5 min) :
//  1. crée les rappels liés au temps (passage ≤ 10 j / en retard, passage prévu demain) ;
//  2. envoie en notification push (téléphone) toutes les notifications pas encore poussées.
// Variables d'environnement Netlify requises :
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT
import { createClient } from '@supabase/supabase-js'
import * as webpushModule from 'web-push'

// web-push est un module CommonJS : selon le bundler, l'API est sur `default` ou sur le module lui-même.
const webpush = webpushModule.default ?? webpushModule

export const config = { schedule: '*/5 * * * *' }

const parisHour = () => Number(new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', hour12: false, timeZone: 'Europe/Paris' }).format(new Date()))

export default async () => {
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
    console.log('push-dispatch : variables d\'environnement manquantes, rien envoyé.')
    return new Response('missing env', { status: 200 })
  }
  const hour = parisHour()
  // Pas de notification la nuit : elles partent le matin.
  if (hour < 7 || hour >= 21) return new Response('night', { status: 200 })

  webpush.setVapidDetails(VAPID_SUBJECT || 'mailto:contact@izigreen.fr', VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)
  // on ne garde que l'adresse du projet (sans chemin ni « / » final), même si la variable en contient un
  const baseUrl = new URL(SUPABASE_URL.trim()).origin
  const db = createClient(baseUrl, SUPABASE_SERVICE_ROLE_KEY.trim(), { auth: { persistSession: false } })

  if (hour >= 8) {
    const { error } = await db.rpc('generate_all_visit_notifications')
    if (error) console.error('generate_all_visit_notifications :', error.message)
  }

  const since = new Date(Date.now() - 48 * 3600 * 1000).toISOString()
  const { data: pending, error } = await db
    .from('notifications')
    .select('id, user_id, title, body, link')
    .is('pushed_at', null)
    .is('read_at', null)
    .gte('created_at', since)
    .limit(200)
  if (error) {
    console.error('lecture notifications :', error.message)
    return new Response('error', { status: 500 })
  }
  if (!pending?.length) return new Response('nothing', { status: 200 })

  const userIds = [...new Set(pending.map((n) => n.user_id))]
  const { data: subs } = await db.from('push_subscriptions').select('id, user_id, endpoint, p256dh, auth').in('user_id', userIds)

  let sent = 0
  for (const n of pending) {
    const mine = (subs ?? []).filter((s) => s.user_id === n.user_id)
    const payload = JSON.stringify({ title: n.title, body: n.body, url: n.link || '/', tag: n.id })
    for (const s of mine) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload)
        sent += 1
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) await db.from('push_subscriptions').delete().eq('id', s.id)
        else console.error('push :', e.statusCode, e.body)
      }
    }
    await db.from('notifications').update({ pushed_at: new Date().toISOString() }).eq('id', n.id)
  }
  console.log(`push-dispatch : ${pending.length} notifications, ${sent} envois`)
  return new Response('ok', { status: 200 })
}
