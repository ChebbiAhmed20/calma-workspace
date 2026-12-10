import { Avatar, Badge, Box, Divider, Group, Stack, Text, Title } from '@mantine/core'
import {
  IconCheck,
  IconClockCheck,
  IconMailCheck,
  IconReceipt,
  IconSearch,
  IconShieldCheck,
  IconUsers,
} from '@tabler/icons-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useState } from 'react'
import { STATUS_LABELS } from '../../labels'

type StoryStep = {
  id: 'search' | 'daybar' | 'group' | 'payment'
  number: string
  title: string
  summary: string
  detail: string
}

const STEPS: StoryStep[] = [
  {
    id: 'search',
    number: '01',
    title: 'Recherchez selon votre créneau exact',
    summary: 'Date, heure d’arrivée, heure de départ et taille du groupe.',
    detail:
      'Calma filtre instantanément les salles libres sur toute la plage 08:00 – 20:00 et respecte automatiquement la capacité maximale.',
  },
  {
    id: 'daybar',
    number: '02',
    title: 'Vérifiez la journée et le temps de battement',
    summary: 'Une barre visuelle claire avant même de réserver.',
    detail:
      'Voyez les heures libres, les créneaux déjà réservés et la pause de nettoyage obligatoire entre deux réservations. Aucun refus tardif.',
  },
  {
    id: 'group',
    number: '03',
    title: 'Ajoutez vos participants en un geste',
    summary: 'Solo ou en équipe, chaque membre est un compte réel.',
    detail:
      'Pour une réunion ou une formation de groupe, recherchez vos collègues ou camarades par email : chacun reçoit la confirmation et le rappel.',
  },
  {
    id: 'payment',
    number: '04',
    title: 'Tarif exact, règlement sur place et reçu',
    summary: 'À l’heure ou à la journée, sans frais cachés.',
    detail:
      'La réservation démarre en « Paiement en attente ». Dès l’encaissement au centre, elle passe à « Confirmée » avec un reçu numéroté.',
  },
]

const ease = [0.22, 1, 0.36, 1] as const

function StageVisual({ stepId }: { stepId: StoryStep['id'] }) {
  if (stepId === 'search') {
    return (
      <Stack gap="lg">
        <Group justify="space-between" align="center">
          <Badge color="blue" variant="light" size="md">
            Explorer les disponibilités
          </Badge>
          <Text fz="xs" c="dimmed" className="calma-num">
            08:00 – 20:00
          </Text>
        </Group>

        <Box
          style={{
            border: '1px solid var(--calma-border)',
            borderRadius: 16,
            padding: 16,
            background: '#fff',
          }}
        >
          <Group gap="md" grow wrap="wrap">
            <Stack gap={2}>
              <Text fz="xs" fw={600} c="gray.9">
                Date
              </Text>
              <Text fz="sm" c="gray.7">
                Aujourd’hui
              </Text>
            </Stack>
            <Stack gap={2}>
              <Text fz="xs" fw={600} c="gray.9">
                Arrivée
              </Text>
              <Text fz="sm" c="gray.7" className="calma-num">
                09:30
              </Text>
            </Stack>
            <Stack gap={2}>
              <Text fz="xs" fw={600} c="gray.9">
                Départ
              </Text>
              <Text fz="sm" c="gray.7" className="calma-num">
                12:30
              </Text>
            </Stack>
            <Stack gap={2}>
              <Text fz="xs" fw={600} c="gray.9">
                Personnes
              </Text>
              <Text fz="sm" c="gray.7" className="calma-num">
                4 pers.
              </Text>
            </Stack>
          </Group>
          <Box mt={14} pt={12} style={{ borderTop: '1px solid var(--calma-border)' }}>
            <Group justify="space-between" align="center" gap="xs" wrap="wrap">
              <Group gap={6} c="dimmed" fz="xs">
                <IconSearch size={14} stroke={1.8} />
                <span>Filtre par type : Individuelle · Groupe · Réunion · Formation</span>
              </Group>
              <Badge color="green" variant="light" size="sm">
                Libres uniquement
              </Badge>
            </Group>
          </Box>
        </Box>

        <Group gap={12} align="stretch" wrap="wrap">
          <Box className="calma-panel" p={14} style={{ flex: '1 1 180px' }}>
            <Group justify="space-between" mb={4}>
              <Text fz="sm" fw={600}>
                Capacité vérifiée
              </Text>
              <IconUsers size={15} stroke={1.7} color="var(--mantine-color-blue-6)" />
            </Group>
            <Text fz="xs" c="dimmed">
              Les salles trop petites pour votre groupe sont écartées automatiquement.
            </Text>
          </Box>
          <Box className="calma-panel" p={14} style={{ flex: '1 1 180px' }}>
            <Group justify="space-between" mb={4}>
              <Text fz="sm" fw={600}>
                Zéro conflit
              </Text>
              <IconShieldCheck size={15} stroke={1.7} color="var(--mantine-color-green-6)" />
            </Group>
            <Text fz="xs" c="dimmed">
              Vérification serveur en temps réel contre tout double créneau.
            </Text>
          </Box>
        </Group>
      </Stack>
    )
  }

  if (stepId === 'daybar') {
    const busy = [0, 1, 8, 9]
    const chosen = [3, 4, 5]
    return (
      <Stack gap="lg">
        <Group justify="space-between" align="center">
          <Badge color="green" variant="light" size="md">
            Barre horaire de la salle
          </Badge>
          <Text fz="xs" c="dimmed" className="calma-num">
            Battement : 15 min
          </Text>
        </Group>

        <Box>
          <div className="calma-daybar" style={{ gridTemplateColumns: 'repeat(12, 1fr)' }} aria-hidden="true">
            {Array.from({ length: 12 }, (_, i) => (
              <span
                key={i}
                data-busy={busy.includes(i) ? '' : undefined}
                data-chosen={chosen.includes(i) ? '' : undefined}
              />
            ))}
          </div>
          <Group justify="space-between" mt={8}>
            <Text fz="xs" c="dimmed" className="calma-num">
              08:00
            </Text>
            <Text fz="xs" c="dimmed" className="calma-num">
              12:00
            </Text>
            <Text fz="xs" c="dimmed" className="calma-num">
              16:00
            </Text>
            <Text fz="xs" c="dimmed" className="calma-num">
              20:00
            </Text>
          </Group>
        </Box>

        <Group gap="md" fz="xs" c="gray.7" wrap="wrap">
          <Group gap={6}>
            <span style={{ width: 12, height: 12, borderRadius: 4, background: 'var(--mantine-color-blue-0)' }} />
            <span>Libre</span>
          </Group>
          <Group gap={6}>
            <span style={{ width: 12, height: 12, borderRadius: 4, background: 'var(--mantine-color-blue-6)' }} />
            <span>Votre créneau</span>
          </Group>
          <Group gap={6}>
            <span
              style={{
                width: 12,
                height: 12,
                borderRadius: 4,
                background:
                  'repeating-linear-gradient(135deg, var(--mantine-color-gray-2) 0 3px, var(--mantine-color-gray-1) 3px 6px)',
              }}
            />
            <span>Déjà réservé + battement</span>
          </Group>
        </Group>

        <Box p={14} style={{ borderRadius: 12, background: 'var(--mantine-color-blue-0)' }}>
          <Group gap={8} wrap="nowrap">
            <IconClockCheck size={17} stroke={1.8} color="var(--mantine-color-blue-6)" style={{ flex: 'none' }} />
            <Text fz="sm" c="gray.9">
              Un temps de préparation est automatiquement respecté entre deux réservations.
            </Text>
          </Group>
        </Box>
      </Stack>
    )
  }

  if (stepId === 'group') {
    const members = [
      { initials: 'AB', name: 'Organisateur', email: 'compte-verifie@calma.tn', badge: 'Organisateur' },
      { initials: 'YM', name: 'Participant 1', email: 'membre1@exemple.tn', badge: 'Notifié par email' },
      { initials: 'SK', name: 'Participant 2', email: 'membre2@exemple.tn', badge: 'Notifié par email' },
    ]
    return (
      <Stack gap="md">
        <Group justify="space-between" align="center">
          <Badge color="blue" variant="light" size="md">
            Réservation multi-participants
          </Badge>
          <Text fz="xs" c="dimmed">
            Réunion · Formation de groupe
          </Text>
        </Group>

        <Stack gap={10}>
          {members.map((m, idx) => (
            <Group
              key={m.email}
              justify="space-between"
              p={12}
              style={{
                border: '1px solid var(--calma-border)',
                borderRadius: 14,
                background: idx === 0 ? 'var(--mantine-color-gray-0)' : '#fff',
              }}
            >
              <Group gap={10}>
                <Avatar radius="xl" size={34} color={idx === 0 ? 'dark' : 'blue'} variant="light">
                  {m.initials}
                </Avatar>
                <Stack gap={0}>
                  <Text fz="sm" fw={600}>
                    {m.name}
                  </Text>
                  <Text fz="xs" c="dimmed">
                    {m.email}
                  </Text>
                </Stack>
              </Group>
              <Badge color={idx === 0 ? 'gray' : 'green'} variant="light" size="sm">
                {m.badge}
              </Badge>
            </Group>
          ))}
        </Stack>

        <Group gap={8} c="dimmed" fz="xs" pt={4}>
          <IconMailCheck size={15} stroke={1.8} color="var(--mantine-color-green-6)" />
          <span>Chaque participant retrouve la séance dans « Mes réservations » et reçoit les notifications.</span>
        </Group>
      </Stack>
    )
  }

  return (
    <Stack gap="md">
      <Group justify="space-between" align="center">
        <Badge color="amber" variant="light" size="md">
          {STATUS_LABELS.PENDING}
        </Badge>
        <Text fz="xs" c="dimmed">
          puis
        </Text>
        <Badge color="green" variant="light" size="md" leftSection={<IconCheck size={13} stroke={2.2} />}>
          {STATUS_LABELS.CONFIRMED}
        </Badge>
      </Group>

      <Box
        p={18}
        style={{
          border: '1px solid var(--calma-border)',
          borderRadius: 14,
          background: '#fff',
        }}
      >
        <Group justify="space-between" align="center" mb="sm">
          <Group gap={8}>
            <IconReceipt size={18} stroke={1.7} />
            <Text fw={600} fz="sm">
              Reçu de paiement Calma
            </Text>
          </Group>
          <Text fz="xs" c="dimmed" className="calma-num">
            N° REC-2026-••••
          </Text>
        </Group>
        <Divider mb="sm" color="gray.2" />
        <Stack gap={6} fz="sm">
          <Group justify="space-between">
            <Text c="dimmed">Calcul du prix</Text>
            <Text fw={500}>À l’heure ou à la journée (DT)</Text>
          </Group>
          <Group justify="space-between">
            <Text c="dimmed">Modes acceptés au centre</Text>
            <Text fw={500}>Espèces · Carte · Virement</Text>
          </Group>
          <Group justify="space-between">
            <Text c="dimmed">Annulation client</Text>
            <Text fw={500}>Possible avant le début (si non payée)</Text>
          </Group>
        </Stack>
      </Box>

      <Text fz="xs" c="dimmed">
        Le montant exact est calculé côté serveur avant validation, puis encaissé par l’agent de paiement du centre.
      </Text>
    </Stack>
  )
}

export function WorkflowStory() {
  const [activeId, setActiveId] = useState<StoryStep['id']>('search')
  const reduceMotion = useReducedMotion()
  const activeStep = STEPS.find((s) => s.id === activeId) ?? STEPS[0]

  return (
    <section id="comment-ca-marche" className="calma-band-ink" aria-labelledby="story-heading">
      <div className="calma-landing-container" style={{ position: 'relative', zIndex: 1 }}>
        <Stack gap={10} maw={640} mb={52}>
          <Title order={2} id="story-heading" fz={{ base: 28, sm: 40 }} c="white">
            De la recherche au reçu, tout est lisible d’avance
          </Title>
          <Text fz="md" c="gray.4" lh={1.58}>
            Sélectionnez une étape pour découvrir comment Calma sécurise chaque créneau, du choix de la salle
            jusqu’à la confirmation de paiement.
          </Text>
        </Stack>

        <div className="calma-story-grid">
          <Stack gap={4}>
            {STEPS.map((step) => {
              const current = step.id === activeStep.id
              return (
                <button
                  key={step.id}
                  type="button"
                  className="calma-story-step"
                  aria-current={current ? 'step' : undefined}
                  onClick={() => setActiveId(step.id)}
                >
                  <Group gap={10} mb={6}>
                    <Text
                      fz="xs"
                      fw={600}
                      className="calma-num"
                      c={current ? 'blue.4' : 'gray.5'}
                    >
                      {step.number}
                    </Text>
                    <Text fz="lg" fw={600} c={current ? 'white' : 'gray.4'} className="calma-tight">
                      {step.title}
                    </Text>
                  </Group>
                  <Text fz="sm" fw={500} c={current ? 'gray.2' : 'gray.5'}>
                    {step.summary}
                  </Text>
                  {current && (
                    <motion.div
                      initial={reduceMotion ? false : { opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      transition={{ duration: 0.25, ease }}
                    >
                      <Text fz="sm" c="gray.3" lh={1.58} mt={8}>
                        {step.detail}
                      </Text>
                    </motion.div>
                  )}
                </button>
              )
            })}
          </Stack>

          <div className="calma-story-stage">
            <div className="calma-stage-card">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeStep.id}
                  initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
                  transition={{ duration: 0.24, ease }}
                >
                  <StageVisual stepId={activeStep.id} />
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
