// French labels for the backend enums (backend/app/auth/models.py, backend/app/rooms/models.py).

export const PROFIL_LABELS: Record<string, string> = {
  STUDENT: 'Étudiant',
  SECONDARY_STUDENT: 'Élève du secondaire',
  DEVELOPER: 'Développeur',
  ENTREPRENEUR: 'Entrepreneur',
}

export const ROLE_LABELS: Record<string, string> = {
  CLIENT: 'Client',
  MANAGER: 'Gérant',
  TRACKING_AGENT: 'Agent de suivi',
  PAYMENT_AGENT: 'Agent de paiement',
}

export const SALLE_TYPE_LABELS: Record<string, string> = {
  INDIVIDUAL: 'Individuelle',
  GROUP: 'Groupe',
  MEETING: 'Réunion',
  TRAINING: 'Formation',
}

export const PURPOSE_LABELS: Record<string, string> = {
  PERSONAL_REVISION: 'Révision personnelle',
  PERSONAL_TASK: 'Travail personnel',
}

/** Offered on top of PURPOSE_LABELS when more than one person comes. */
export const GROUP_PURPOSE_LABELS: Record<string, string> = {
  MEETING: 'Réunion',
  GROUP_TRAINING: 'Formation de groupe',
}

export const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Paiement en attente',
  CONFIRMED: 'Confirmée',
  CANCELLED: 'Annulée',
  COMPLETED: 'Terminée',
}

/** [{ value, label }] for Mantine Select / SegmentedControl. */
export const options = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }))

export const STATUS_COLORS: Record<string, string> = {
  PENDING: 'amber',
  CONFIRMED: 'green',
  CANCELLED: 'gray',
  COMPLETED: 'gray',
}
