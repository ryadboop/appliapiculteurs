# Suivi des ruches IziGreen

Dashboard interne pour piloter les ruchers, clients et chiffre d'affaires IziGreen.
React + Vite + Tailwind v4 + Supabase, installable comme une app sur téléphone (PWA).

Schéma et logique métier alignés sur le projet Lovable d'origine (mêmes noms de
tables/colonnes, mêmes règles de calcul), avec deux renforts de sécurité que
l'original n'avait pas : le CA est masqué en base (pas juste à l'écran) pour
les comptes non-admin, et la création de ruches est réservée aux admins côté
base de données.

## État actuel

✅ Authentification, rôles admin / utilisateur (table `user_roles`)
✅ Dashboard : KPIs, recherche, filtres par statut, tableau des ruchers
✅ Formulaire d'ajout en 3 étapes (client, implantation, engagement) avec
   géolocalisation, aperçu carte, rucher partagé hôte/hébergé, prix personnalisé
   — le nom du rucher lui-même se renseigne plus tard, depuis sa fiche
✅ Vue détaillée d'un rucher, éditable par les admins uniquement
✅ Suppression avec avertissement si l'engagement 3 ans n'est pas terminé
✅ Historique par année (calculé dynamiquement, pas de tâche planifiée),
   recherche, export CSV
✅ Passages mensuels (admin + apiculteurs) : recherche d'un rucher/client,
   photo et commentaire obligatoires pour valider, date ET heure enregistrées
   automatiquement au moment de la validation
✅ Confettis à la création d'une ruche, compteurs animés, anneau de progression
   de l'engagement
✅ Installable sur téléphone (PWA), mise à jour automatique sans réinstallation
✅ Journal d'audit (qui a créé/modifié/supprimé quoi, et quand), restauration
   d'un rucher supprimé
✅ Sauvegarde hebdomadaire automatique de la base (GitHub Actions, gratuite)

🔜 À venir : l'espace admin (`/admin`) est pour l'instant un écran d'attente.
   La création/suppression de comptes utilisateurs directement depuis l'appli
   nécessite une Supabase Edge Function (pour manipuler les comptes avec la
   clé secrète, jamais exposée au navigateur) — prochaine étape.
   En attendant, gère les comptes depuis Supabase (Authentication > Users).

## Mise en route

### 1. Base de données Supabase

1. Crée un projet gratuit sur [supabase.com](https://supabase.com) (région EU, ex. Frankfurt).
2. **SQL Editor > New query**, colle tout `supabase/schema.sql`, exécute.
   Le script passe automatiquement `ryad.bouchami@izigroup.fr` en admin dès
   que ce compte est créé — modifie l'email dans le script avant de l'exécuter
   si besoin.
3. **Authentication > Users > Add user** pour chaque personne. Un compte sans
   ligne dans `user_roles` est un utilisateur standard en lecture seule par
   défaut — pas besoin d'action supplémentaire pour ça.
4. Pour donner les droits admin à quelqu'un d'autre que toi :
   ```sql
   insert into public.user_roles (user_id, role)
   values ((select id from auth.users where email = '...'), 'admin');
   ```

### 2. Configuration locale

```bash
cp .env.example .env.local
```

Remplis avec l'URL et la clé **anon/public** du projet (Project Settings > API).

### 3. Lancer en local

```bash
npm install
npm run dev
```

### 4. Déployer (gratuit)

Pousse sur GitHub, connecte le repo à Vercel ou Netlify, ajoute les deux
variables d'environnement (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`)
côté hébergeur. Chaque `git push` redéploie automatiquement.

### Icônes

`public/icon-192.png` et `public/icon-512.png` sont provisoires — à
remplacer par le logo IziGreen si besoin, mêmes noms de fichiers.

### Activer la sauvegarde automatique hebdomadaire

Le workflow existe déjà (`.github/workflows/backup.yml`), il ne manque
qu'une information secrète pour qu'il puisse se connecter à la base :

1. **Récupère la chaîne de connexion** : Supabase > Project Settings (⚙️)
   > Database > Connection string > sélectionne le format **URI**. Si tu ne
   te souviens plus du mot de passe de la base, un bouton "Reset database
   password" est juste à côté.
2. **Ajoute-la comme secret GitHub** : sur `github.com/ryadboop/appliapiculteurs`
   > Settings > Secrets and variables > Actions > **New repository secret**.
   Nom : `SUPABASE_DB_URL`. Valeur : la chaîne de connexion complète
   (avec le mot de passe dedans, à la place de `[YOUR-PASSWORD]`).
3. C'est tout. La sauvegarde tourne chaque nuit automatiquement, et garde
   les 14 dernières sauvegardes (soit environ 3,5 mois d'historique au
   rythme hebdomadaire) dans le dossier `backups/` du repo (les plus
   anciennes sont supprimées automatiquement).

Pour tester tout de suite sans attendre la nuit : onglet **Actions** du
repo > "Sauvegarde hebdomadaire Supabase" > **Run workflow**.

Ces sauvegardes couvrent uniquement les données de l'appli (`public`),
pas les comptes/mots de passe (gérés par Supabase lui-même).

### Migration à appliquer : passages avec date ET heure automatiques

`supabase/migration_006_visit_timestamp.sql` est à coller une fois dans
Supabase > SQL Editor > New query > Run, sur le projet déjà en ligne (après
les migrations 002 à 005 déjà appliquées). Elle renomme la colonne
`hive_visits.visit_date` (date) en `visited_at` (timestamptz, défaut
`now()`), pour que chaque passage enregistre désormais la date **et**
l'heure exactes au moment de la validation, sans saisie manuelle.

## Refonte (migration 007) — rôles, « Mes ruches », Analytics

**À faire avant/avec le déploiement :** exécuter `supabase/migration_007_roles_planning_analytics.sql` dans Supabase → SQL Editor.

- **Admin** : accès total (Ruchers, Passages, Animations, Analytics, Admin avec « Comptes & accès »).
- **Apiculteur** : « Mes ruches » (passages à faire, date prévue, photo + commentaire), Ruchers, Passages, Animations. Il peut mettre à jour les fiches client de ses ruchers (nom, adresse, GPS, contact, accès) mais jamais les prix/CA/nombre de ruches/dates de contrat (verrouillé en base).
- **Comptes** : créer l'utilisateur dans Supabase → Authentication → Users, puis le rattacher à un apiculteur dans Admin → Comptes & accès.
- **Photos** : réduites (1600 px) puis stockées dans Supabase Storage (bucket `visit-photos`).

## Notifications & disponibilités (migration 008)

1. Exécuter `supabase/migration_008_notifications_availabilities.sql` dans Supabase → SQL Editor.
2. **Cloche (dans l'appli)** : fonctionne dès la migration (passage ≤ 10 j / en retard, passage prévu demain, rucher assigné/retiré, animation nouvelle/modifiée/annulée, fiche client modifiée).
3. **Notifications téléphone** : variables d'environnement Netlify
   - `VITE_VAPID_PUBLIC_KEY` (clé publique, utilisée au build)
   - `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (ex. `mailto:contact@izigreen.fr`)
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (⚠️ clé secrète, uniquement dans Netlify, jamais dans le code)
   puis redéployer. La fonction `netlify/functions/push-dispatch.mjs` tourne toutes les 5 min (envoi entre 7 h et 21 h).
   Sur iPhone : ajouter l'appli à l'écran d'accueil, puis activer depuis la cloche.
4. **Disponibilités** : onglet Animations — l'apiculteur coche matin / après-midi ; l'admin voit les créneaux communs.

## Contrats multiples, facturation et arrêt de contrat

1. Exécuter `supabase/migration_009_contrats_facturation.sql` dans Supabase → SQL Editor.
2. Une fiche client regroupe plusieurs contrats (table `hive_contracts`), chacun avec son engagement de 3 ans, puis reconduction tacite.
3. Page **Facturation** (admin) : échéances annuelles par mois, validation / annulation, export CSV.
4. « Signaler l'arrêt » : après les 3 ans, fin à la prochaine date anniversaire ; pendant l'engagement, solde de résiliation facturé en une fois.
