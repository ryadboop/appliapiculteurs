import { LogVisitModal, PlanModal, EditVisitModal } from './VisitCard'

/** Affiche la modale ouverte par useAgenda (valider / planifier / corriger). */
export default function AgendaModals({ agenda }) {
  const { modal, setModal, validate, updateVisit, setPlan, clearPlan, hives } = agenda
  if (!modal) return null
  const close = () => setModal(null)
  if (modal.type === 'log')
    return (
      <LogVisitModal
        hive={modal.hive}
        beekeeperId={modal.hive.beekeeperId}
        onClose={close}
        onSubmit={async (p) => {
          await validate(p)
          close()
        }}
      />
    )
  if (modal.type === 'plan')
    return (
      <PlanModal
        hive={modal.hive}
        currentDate={modal.currentDate}
        onClose={close}
        onSave={(d) => setPlan(modal.hive.id, d)}
        onClear={() => clearPlan(modal.hive.id)}
      />
    )
  if (modal.type === 'edit')
    return <EditVisitModal visit={modal.visit} hive={hives.find((h) => h.id === modal.visit.hiveId)} onClose={close} onSubmit={updateVisit} />
  return null
}
