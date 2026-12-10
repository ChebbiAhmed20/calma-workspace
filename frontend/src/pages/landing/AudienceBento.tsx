import { Badge, Box, Group, Stack, Text, Title } from '@mantine/core'
import { IconClock } from '@tabler/icons-react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useState } from 'react'
import { PROFIL_LABELS, ROLE_LABELS } from '../../labels'

type ProfileItem = {
  id: 'STUDENT' | 'SECONDARY_STUDENT' | 'DEVELOPER' | 'ENTREPRENEUR'
  label: string
  headline: string
  story: string
  recommendedSpace: string
}

const PROFILES: ProfileItem[] = [
  {
    id: 'STUDENT',
    label: PROFIL_LABELS.STUDENT,
    headline: 'Réviser seul ou en binôme avant les examens',
    story:
      'Trouvez une cabine calme ou une salle de groupe dès 08:00, bloquez vos heures de révision sans bruit et suivez vos réservations à venir.',
    recommendedSpace: 'Individuelle · Groupe',
  },
  {
    id: 'SECONDARY_STUDENT',
    label: PROFIL_LABELS.SECONDARY_STUDENT,
    headline: 'Préparer devoirs et examens dans un cadre sérieux',
    story:
      'Un environnement encadré et lumineux, accessible toute la journée de 08:00 à 20:00, avec des créneaux clairs.',
    recommendedSpace: 'Individuelle · Groupe',
  },
  {
    id: 'DEVELOPER',
    label: PROFIL_LABELS.DEVELOPER,
    headline: 'Coder sans distraction ou faire un point sprint',
    story:
      'Passez d’une session solo concentrée à une salle équipée d’un tableau blanc et d’un écran pour collaborer avec votre équipe.',
    recommendedSpace: 'Individuelle · Groupe · Réunion',
  },
  {
    id: 'ENTREPRENEUR',
    label: PROFIL_LABELS.ENTREPRENEUR,
    headline: 'Accueillir des clients et animer des formations',
    story:
      'Réservez une salle de réunion ou un atelier de formation à l’heure ou à la journée, avec reçus de paiement numérotés.',
    recommendedSpace: 'Réunion · Formation',
  },
]

const TEAM_ROLES = [
  {
    title: ROLE_LABELS.MANAGER,
    text: 'Configure les salles, les équipements et les tarifs, et suit le taux d’occupation en direct depuis le tableau de bord.',
  },
  {
    title: ROLE_LABELS.TRACKING_AGENT,
    text: 'Pilote l’accueil et consulte le planning du jour salle par salle pour orienter chaque groupe.',
  },
  {
    title: ROLE_LABELS.PAYMENT_AGENT,
    text: 'Enregistre les encaissements, confirme les réservations en attente et imprime les reçus numérotés.',
  },
]

const ease = [0.22, 1, 0.36, 1] as const

/** Minimal architectural sun-arc diagram illustrating the 08:00 -> 20:00 daily rhythm. */
function SunRhythmIllustration() {
  return (
    <svg
      viewBox="0 0 360 112"
      width="100%"
      height="112"
      aria-hidden="true"
      style={{ display: 'block', overflow: 'visible' }}
    >
      <line x1="16" y1="88" x2="344" y2="88" stroke="var(--mantine-color-blue-2)" strokeWidth="1.5" />
      <path
        d="M 32 88 A 148 80 0 0 1 328 88"
        fill="none"
        stroke="var(--mantine-color-blue-2)"
        strokeWidth="1.5"
        strokeDasharray="4 5"
      />
      <path
        d="M 74 44 A 148 80 0 0 1 258 34"
        fill="none"
        stroke="var(--mantine-color-blue-6)"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="180" cy="18" r="10" fill="var(--mantine-color-blue-6)" opacity="0.16" />
      <circle cx="180" cy="18" r="5" fill="var(--mantine-color-blue-6)" />
      <circle cx="32" cy="88" r="3.5" fill="var(--calma-ink)" />
      <circle cx="328" cy="88" r="3.5" fill="var(--calma-ink)" />
      <text x="20" y="106" fill="var(--calma-text-muted)" fontSize="11" fontWeight="600">
        08:00
      </text>
      <text x="165" y="106" fill="var(--calma-ink)" fontSize="11" fontWeight="600">
        14:00
      </text>
      <text x="312" y="106" fill="var(--calma-text-muted)" fontSize="11" fontWeight="600">
        20:00
      </text>
    </svg>
  )
}

export function AudienceBento() {
  const [selectedProfile, setSelectedProfile] = useState<ProfileItem['id']>('DEVELOPER')
  const reduceMotion = useReducedMotion()

  const active = PROFILES.find((p) => p.id === selectedProfile) ?? PROFILES[0]

  return (
    <section id="pour-qui" className="calma-band-white" aria-labelledby="audience-heading">
      <div className="calma-landing-container">
        <Stack gap={10} maw={620} mb={44}>
          <Title order={2} id="audience-heading" fz={{ base: 28, sm: 40 }}>
            Un centre pensé pour chaque profil et pour l’équipe qui l’anime
          </Title>
          <Text fz="md" c="gray.7" lh={1.58}>
            À la création de votre compte client, indiquez votre profil pour personnaliser votre expérience de
            réservation.
          </Text>
        </Stack>

        <div className="calma-audience-grid">
          {/* Left: Full-bleed photography + interactive client profile selector */}
          <div className="calma-audience-photo">
            <img
              src="/images/landing/space-group.jpg"
              alt="Équipe de jeunes développeurs et étudiants dans une salle Calma"
              loading="lazy"
              decoding="async"
            />
            <div className="calma-audience-scrim" />

            <div className="calma-audience-content">
              <Stack gap="sm">
                <Text fz="xs" fw={600} c="gray.3">
                  Profils clients
                </Text>
                <Group gap={8} wrap="wrap" role="group" aria-label="Sélectionner un profil client">
                  {PROFILES.map((profile) => (
                    <button
                      key={profile.id}
                      type="button"
                      className="calma-profile-chip"
                      aria-pressed={profile.id === active.id}
                      onClick={() => setSelectedProfile(profile.id)}
                    >
                      {profile.label}
                    </button>
                  ))}
                </Group>
              </Stack>

              <AnimatePresence mode="wait">
                <motion.div
                  key={active.id}
                  initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease }}
                >
                  <Stack gap={10} maw={480} pt="xl">
                    <Badge variant="filled" color="blue" size="md" style={{ alignSelf: 'flex-start' }}>
                      {active.recommendedSpace}
                    </Badge>
                    <Title order={3} fz={{ base: 22, sm: 28 }} c="white">
                      {active.headline}
                    </Title>
                    <Text fz="sm" c="gray.2" lh={1.6}>
                      {active.story}
                    </Text>
                  </Stack>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Right: Soft Sea Wash daily rhythm panel */}
          <div className="calma-wash-panel">
            <Stack gap="md">
              <Group gap={8}>
                <IconClock size={18} stroke={1.8} color="var(--mantine-color-blue-6)" />
                <Title order={3} fz="xl">
                  Ouvert en continu de 08:00 à 20:00
                </Title>
              </Group>
              <Text fz="md" c="gray.8" lh={1.58}>
                Réservez à la minute près sur toute la journée, avec des créneaux vérifiés et un temps de battement
                garanti entre chaque session.
              </Text>
            </Stack>

            <Box my="xl">
              <SunRhythmIllustration />
            </Box>

            <Group justify="space-between" pt="md" style={{ borderTop: '1px solid var(--mantine-color-blue-2)' }}>
              <Stack gap={2}>
                <Text fz="xs" c="gray.7">
                  Facturation flexible
                </Text>
                <Text fz="sm" fw={600} c="gray.9">
                  À l’heure ou à la journée
                </Text>
              </Stack>
              <Stack gap={2} ta="right">
                <Text fz="xs" c="gray.7">
                  Règlement
                </Text>
                <Text fz="sm" fw={600} c="gray.9">
                  Sur place avec reçu
                </Text>
              </Stack>
            </Group>
          </div>
        </div>

        {/* Open 3-column typographic strip (no card borders) for staff roles */}
        <div className="calma-staff-strip">
          {TEAM_ROLES.map((item) => (
            <div key={item.title} className="calma-staff-item">
              <Text fz="xs" fw={600} c="blue.6" mb={6}>
                Espace dédié
              </Text>
              <Title order={3} fz="lg" mb={6}>
                {item.title}
              </Title>
              <Text fz="sm" c="gray.7" lh={1.55}>
                {item.text}
              </Text>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
