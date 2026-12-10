import { Badge, Box, Button, Group, SegmentedControl, SimpleGrid, Stack, Text, Title } from '@mantine/core'
import { IconArrowRight, IconClock, IconUsers } from '@tabler/icons-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { SALLE_TYPE_LABELS } from '../../labels'
import { TYPE_ICONS } from '../../roomIcons'

type SpaceSpec = {
  type: 'INDIVIDUAL' | 'GROUP' | 'MEETING' | 'TRAINING'
  image: string
  imageAlt: string
  headline: string
  description: string
  capacityRange: string
  equipment: string[]
  availabilityNote: string
  chipColor: string
  busyHours: number[]
  chosenHours: number[]
  sampleWindow: string
  billingHint: { hourly: string; daily: string }
}

const SPACES: SpaceSpec[] = [
  {
    type: 'INDIVIDUAL',
    image: '/images/landing/space-individual.jpg',
    imageAlt: 'Cabine individuelle vitrée et bois clair avec un étudiant concentré sur son travail',
    headline: 'Silence absolu pour avancer seul',
    description:
      'Pensées pour la révision personnelle et le travail de fond sans distraction, avec prise électrique et Wi-Fi.',
    capacityRange: '1 personne',
    equipment: ['Wi-Fi fibre', 'Éclairage dédié', 'Prise électrique'],
    availabilityNote: 'Libre de 08:00 à 14:00',
    chipColor: 'var(--mantine-color-green-6)',
    busyHours: [6, 7],
    chosenHours: [1, 2, 3],
    sampleWindow: '09:00 – 12:00',
    billingHint: {
      hourly: 'Facturation à l’heure exacte pour les courtes sessions',
      daily: 'Forfait journée appliqué si plus avantageux',
    },
  },
  {
    type: 'GROUP',
    image: '/images/landing/space-group.jpg',
    imageAlt: 'Groupe d’étudiants et de développeurs travaillant ensemble autour d’une table en chêne',
    headline: 'Collaborer autour d’une vraie table',
    description:
      'Idéal pour les projets d’équipe et les révisions collectives. Invitez les participants directement par leur compte Calma.',
    capacityRange: 'Jusqu’à 8 personnes',
    equipment: ['Tableau blanc', 'Écran partagé', 'Wi-Fi fibre'],
    availabilityNote: 'Libre jusqu’à 16:30',
    chipColor: 'var(--mantine-color-green-6)',
    busyHours: [9, 10],
    chosenHours: [2, 3, 4],
    sampleWindow: '10:00 – 13:00',
    billingHint: {
      hourly: 'Un seul organisateur réserve et ajoute les participants',
      daily: 'Tarif fixe journée pour les sprints et marathons de révision',
    },
  },
  {
    type: 'MEETING',
    image: '/images/landing/space-meeting.jpg',
    imageAlt: 'Salle de réunion lumineuse avec écran mural, tableau blanc et deux personnes en échange',
    headline: 'Recevoir, présenter, décider',
    description:
      'Des salles de réunion vitrées et calmes pour vos points d’équipe ou rendez-vous clients, sans chevauchement possible.',
    capacityRange: '4 à 12 personnes',
    equipment: ['Écran mural', 'Visioconférence', 'Tableau blanc'],
    availabilityNote: 'Occupée jusqu’à 13:00',
    chipColor: 'var(--mantine-color-amber-6)',
    busyHours: [2, 3, 4],
    chosenHours: [6, 7],
    sampleWindow: '14:00 – 16:00',
    billingHint: {
      hourly: 'Créneaux précis avec temps de battement inclus avant votre arrivée',
      daily: 'Disponible à la journée pour vos journées de travail complètes',
    },
  },
  {
    type: 'TRAINING',
    image: '/images/landing/space-training.jpg',
    imageAlt: 'Salle de formation claire équipée d’un projecteur avec une formatrice et des participants',
    headline: 'Animer ateliers et formations',
    description:
      'Des salles modulables et équipées pour accueillir un groupe complet du matin jusqu’à 20:00.',
    capacityRange: '8 à 20 personnes',
    equipment: ['Projecteur', 'Sonorisation', 'Climatisation'],
    availabilityNote: 'Libre toute la journée',
    chipColor: 'var(--mantine-color-green-6)',
    busyHours: [],
    chosenHours: [1, 2, 3, 4, 5, 6, 7, 8],
    sampleWindow: '09:00 – 17:00',
    billingHint: {
      hourly: 'Adaptez la durée exacte de votre atelier',
      daily: 'Tarif journée conçu pour les formations complètes',
    },
  },
]

const HOURS = Array.from({ length: 12 }, (_, i) => i)
const ease = [0.22, 1, 0.36, 1] as const

export function SpaceShowcase() {
  const [activeType, setActiveType] = useState<SpaceSpec['type']>('GROUP')
  const [billing, setBilling] = useState<'hourly' | 'daily'>('hourly')
  const reduceMotion = useReducedMotion()

  const active = SPACES.find((s) => s.type === activeType) ?? SPACES[0]

  return (
    <section id="espaces" className="calma-band-stone" aria-labelledby="spaces-heading">
      <div className="calma-landing-container">
        <Group justify="space-between" align="flex-end" mb={44} gap="xl" wrap="wrap">
          <Stack gap={10} maw={560}>
            <Title order={2} id="spaces-heading" fz={{ base: 28, sm: 40 }}>
              Chaque espace pensé pour un usage précis
            </Title>
            <Text fz="md" c="gray.7" lh={1.58}>
              Parcourez les quatre typologies de salles du centre : capacités vérifiées, équipements intégrés et
              disponibilités lisibles sur toute la journée.
            </Text>
          </Stack>

          <div className="calma-space-pills" role="tablist" aria-label="Types de salles Calma">
            {SPACES.map((space) => {
              const Icon = TYPE_ICONS[space.type]
              const selected = space.type === active.type
              return (
                <button
                  key={space.type}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className="calma-space-pill"
                  onClick={() => setActiveType(space.type)}
                >
                  {selected && (
                    <motion.span
                      layoutId={reduceMotion ? undefined : 'calma-space-pill-bg'}
                      className="calma-space-pill-bg"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    />
                  )}
                  <Icon size={16} stroke={1.7} aria-hidden="true" />
                  <span>{SALLE_TYPE_LABELS[space.type]}</span>
                </button>
              )
            })}
          </div>
        </Group>

        {/* Asymmetric editorial spread directly on warm stone (no outer panel box) */}
        <div className="calma-space-stage">
          <div className="calma-space-photo-card">
            <AnimatePresence mode="wait">
              <motion.div
                key={active.type}
                initial={reduceMotion ? false : { opacity: 0.35, scale: 1.02 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reduceMotion ? undefined : { opacity: 0.35 }}
                transition={{ duration: 0.42, ease }}
                style={{ width: '100%', height: '100%' }}
              >
                <img src={active.image} alt={active.imageAlt} loading="lazy" decoding="async" />
              </motion.div>
            </AnimatePresence>

            <div className="calma-space-photo-overlay" />

            <span className="calma-chip" style={{ top: 20, left: 20, color: active.chipColor }}>
              <i />
              <span style={{ color: 'var(--calma-ink)' }}>{active.availabilityNote}</span>
            </span>

            <div className="calma-space-photo-caption">
              <Group justify="space-between" align="flex-end" gap="md" wrap="wrap">
                <Stack gap={4}>
                  <Text fz="xs" fw={600} c="gray.2">
                    Salle {SALLE_TYPE_LABELS[active.type].toLowerCase()}
                  </Text>
                  <Title order={3} fz={{ base: 22, sm: 30 }} c="white">
                    {active.headline}
                  </Title>
                </Stack>
                <Badge
                  size="lg"
                  radius="xl"
                  variant="filled"
                  color="dark"
                  style={{ background: 'rgb(255 255 255 / 0.18)', backdropFilter: 'blur(8px)' }}
                  leftSection={<IconUsers size={14} stroke={1.8} />}
                >
                  {active.capacityRange}
                </Badge>
              </Group>
            </div>
          </div>

          {/* Open editorial detail column */}
          <Stack gap="xl">
            <Stack gap="md">
              <Text fz="lg" c="gray.8" lh={1.58}>
                {active.description}
              </Text>

              <Group gap={8} wrap="wrap">
                {active.equipment.map((eq) => (
                  <Badge key={eq} color="gray" variant="light" size="md" style={{ background: '#e9e7e1' }}>
                    {eq}
                  </Badge>
                ))}
              </Group>
            </Stack>

            {/* Live DayBar preview directly on warm stone */}
            <Box pt="md" style={{ borderTop: '1px solid #dfddd6' }}>
              <Group justify="space-between" mb={10}>
                <Group gap={6} c="gray.9">
                  <IconClock size={15} stroke={1.8} aria-hidden="true" />
                  <Text fz="xs" fw={600}>
                    Aperçu d’une journée type
                  </Text>
                </Group>
                <Text fz="xs" c="dimmed" className="calma-num">
                  {active.sampleWindow}
                </Text>
              </Group>

              <div className="calma-daybar" style={{ gridTemplateColumns: 'repeat(12, 1fr)' }} aria-hidden="true">
                {HOURS.map((h) => (
                  <span
                    key={h}
                    data-busy={active.busyHours.includes(h) ? '' : undefined}
                    data-chosen={active.chosenHours.includes(h) ? '' : undefined}
                    style={{ height: 34, borderRadius: 8 }}
                  />
                ))}
              </div>
              <Group justify="space-between" mt={6}>
                <Text fz={11} c="dimmed" className="calma-num">
                  08:00
                </Text>
                <Text fz={11} c="dimmed" className="calma-num">
                  14:00
                </Text>
                <Text fz={11} c="dimmed" className="calma-num">
                  20:00
                </Text>
              </Group>
            </Box>

            {/* Billing mode */}
            <Box pt="md" style={{ borderTop: '1px solid #dfddd6' }}>
              <Group justify="space-between" align="center" mb={8}>
                <Text fz="xs" fw={600} c="gray.9">
                  Modes de tarification
                </Text>
                <SegmentedControl
                  size="xs"
                  radius="xl"
                  value={billing}
                  onChange={(v) => setBilling(v as 'hourly' | 'daily')}
                  data={[
                    { value: 'hourly', label: 'À l’heure' },
                    { value: 'daily', label: 'Journée' },
                  ]}
                />
              </Group>
              <Text fz="sm" c="gray.7">
                {active.billingHint[billing]}
              </Text>
            </Box>

            <Group gap="md" align="center" wrap="wrap">
              <Button
                component={Link}
                to="/register"
                size="md"
                rightSection={<IconArrowRight size={16} stroke={1.8} />}
              >
                Explorer les salles {SALLE_TYPE_LABELS[active.type].toLowerCase()}s
              </Button>
            </Group>

            {/* Quick photo thumbnail strip */}
            <SimpleGrid cols={4} spacing={10}>
              {SPACES.map((space) => (
                <button
                  key={space.type}
                  type="button"
                  className="calma-space-thumb"
                  data-active={space.type === active.type}
                  aria-label={`Afficher ${SALLE_TYPE_LABELS[space.type]}`}
                  onClick={() => setActiveType(space.type)}
                >
                  <img src={space.image} alt="" loading="lazy" decoding="async" />
                </button>
              ))}
            </SimpleGrid>
          </Stack>
        </div>
      </div>
    </section>
  )
}
