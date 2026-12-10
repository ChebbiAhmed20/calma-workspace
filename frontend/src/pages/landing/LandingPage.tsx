import {
  ActionIcon,
  Anchor,
  Badge,
  Box,
  Button,
  Drawer,
  Group,
  Stack,
  Text,
  Title,
} from '@mantine/core'
import { useDisclosure, useWindowScroll } from '@mantine/hooks'
import {
  IconArrowRight,
  IconCalendarCheck,
  IconCheck,
  IconClock,
  IconMenu2,
  IconSearch,
  IconShieldCheck,
} from '@tabler/icons-react'
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react'
import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { Logo, LogoMark } from '../../components/Logo'
import { AudienceBento } from './AudienceBento'
import { SpaceShowcase } from './SpaceShowcase'
import { WorkflowStory } from './WorkflowStory'
import './landing.css'

const ease = [0.22, 1, 0.36, 1] as const

const NAV_LINKS = [
  { href: '#espaces', label: 'Les espaces' },
  { href: '#comment-ca-marche', label: 'Le parcours' },
  { href: '#pour-qui', label: 'Publics' },
]

function BrandWordmark({ light = false, size = 26 }: { light?: boolean; size?: number }) {
  return (
    <Group gap={9} wrap="nowrap">
      <LogoMark size={size} />
      <Text
        fw={600}
        fz={size * 0.8}
        lh={1}
        c={light ? 'white' : 'gray.9'}
        style={{ letterSpacing: '-0.04em' }}
      >
        calma
      </Text>
    </Group>
  )
}

function LandingHeader() {
  const [opened, { open, close }] = useDisclosure(false)
  const [scroll] = useWindowScroll()
  const scrolled = scroll.y > 40

  return (
    <>
      <header className="calma-landing-header" data-scrolled={scrolled}>
        <Group className="calma-landing-container" h={72} justify="space-between" wrap="nowrap">
          <Link to="/" aria-label="Calma WorkSpace, accueil" style={{ textDecoration: 'none' }}>
            <BrandWordmark light={!scrolled} />
          </Link>

          <nav aria-label="Navigation de présentation" className="calma-landing-desktop-only">
            <Group gap={4}>
              {NAV_LINKS.map((item) => (
                <a key={item.href} href={item.href} className="calma-landing-navlink">
                  {item.label}
                </a>
              ))}
            </Group>
          </nav>

          <Group gap={10} className="calma-landing-desktop-only" wrap="nowrap">
            <Button
              component={Link}
              to="/login"
              variant="subtle"
              color={scrolled ? 'gray' : 'gray.0'}
              c={scrolled ? 'gray.9' : 'white'}
            >
              Se connecter
            </Button>
            <Button component={Link} to="/register">
              Créer un compte
            </Button>
          </Group>

          <ActionIcon
            className="calma-landing-mobile-only"
            size="lg"
            color={scrolled ? 'gray' : 'gray.0'}
            c={scrolled ? 'gray.9' : 'white'}
            aria-label="Ouvrir le menu"
            onClick={open}
          >
            <IconMenu2 size={20} stroke={1.8} />
          </ActionIcon>
        </Group>
      </header>

      <Drawer opened={opened} onClose={close} title={<Logo size={22} />} size="xs">
        <Stack gap="md" mt="md">
          {NAV_LINKS.map((item) => (
            <Anchor
              key={item.href}
              href={item.href}
              onClick={close}
              c="gray.9"
              fw={500}
              fz="md"
              underline="never"
            >
              {item.label}
            </Anchor>
          ))}
          <Box pt="md" style={{ borderTop: '1px solid var(--calma-border)' }}>
            <Stack gap="sm">
              <Button component={Link} to="/register" fullWidth onClick={close}>
                Créer un compte
              </Button>
              <Button component={Link} to="/login" variant="default" fullWidth onClick={close}>
                Se connecter
              </Button>
            </Stack>
          </Box>
        </Stack>
      </Drawer>
    </>
  )
}

function HeroSection() {
  const heroRef = useRef<HTMLElement>(null)
  const reduceMotion = useReducedMotion()
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  })
  const bgY = useTransform(scrollYProgress, [0, 1], reduceMotion ? [0, 0] : [0, 72])

  return (
    <section ref={heroRef} className="calma-hero-canvas" aria-labelledby="hero-title">
      <motion.img
        src="/images/landing/hero-workspace.jpg"
        alt="Intérieur lumineux du centre Calma WorkSpace avec tables en chêne, salles vitrées et espaces de travail calmes"
        className="calma-hero-bg"
        loading="eager"
        fetchPriority="high"
        decoding="async"
        style={{ y: bgY }}
      />
      <div className="calma-hero-scrim" />

      <div className="calma-landing-container calma-hero-inner">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease }}
        >
          <Stack gap={24} maw={880}>
            <Group gap={10}>
              <Badge
                size="lg"
                radius="xl"
                variant="filled"
                style={{
                  background: 'rgb(255 255 255 / 0.14)',
                  backdropFilter: 'blur(10px)',
                  border: '1px solid rgb(255 255 255 / 0.22)',
                  color: '#fff',
                }}
                leftSection={
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: 'var(--mantine-color-green-4)',
                      display: 'inline-block',
                    }}
                  />
                }
              >
                Centre ouvert · 08:00 – 20:00
              </Badge>
            </Group>

            <Title order={1} id="hero-title" className="calma-hero-display">
              Votre place au calme, réservée à l’heure choisie.
            </Title>

            <Text fz={{ base: 'md', sm: 'xl' }} c="gray.2" lh={1.55} maw={640}>
              Calma WorkSpace réunit cabines individuelles, salles de groupe, espaces de réunion et salles de
              formation. Consultez les disponibilités en direct et réservez sans chevauchement.
            </Text>

            {/* Integrated Calma Search Pill */}
            <div className="calma-hero-pill" role="region" aria-label="Aperçu de recherche rapide">
              <div className="calma-hero-pill-seg">
                <Text fz={11.5} fw={600} c="gray.6">
                  Quand
                </Text>
                <Text fz="sm" fw={500} c="gray.9">
                  Aujourd’hui
                </Text>
              </div>
              <div className="calma-hero-pill-seg">
                <Text fz={11.5} fw={600} c="gray.6">
                  Arrivée
                </Text>
                <Text fz="sm" fw={500} c="gray.9" className="calma-num">
                  09:00
                </Text>
              </div>
              <div className="calma-hero-pill-seg">
                <Text fz={11.5} fw={600} c="gray.6">
                  Départ
                </Text>
                <Text fz="sm" fw={500} c="gray.9" className="calma-num">
                  12:00
                </Text>
              </div>
              <div className="calma-hero-pill-seg">
                <Text fz={11.5} fw={600} c="gray.6">
                  Personnes
                </Text>
                <Text fz="sm" fw={500} c="gray.9" className="calma-num">
                  1 à 20 pers.
                </Text>
              </div>
              <Button
                component={Link}
                to="/register"
                size="lg"
                leftSection={<IconSearch size={17} stroke={2} />}
              >
                Rechercher
              </Button>
            </div>

            <Group gap={14} wrap="wrap" pt={4}>
              <Button
                component={Link}
                to="/register"
                size="md"
                leftSection={<IconCalendarCheck size={17} stroke={1.8} />}
              >
                Créer un compte
              </Button>
              <Button
                component={Link}
                to="/login"
                size="md"
                variant="outline"
                style={{ borderColor: 'rgb(255 255 255 / 0.36)', color: '#fff' }}
              >
                Se connecter
              </Button>
              <Anchor href="#espaces" c="gray.2" fz="sm" fw={500} ml={4}>
                Découvrir les espaces →
              </Anchor>
            </Group>
          </Stack>
        </motion.div>
      </div>

      {/* Grounded bottom status strip bridging into #espaces */}
      <div className="calma-hero-bottombar">
        <Group
          className="calma-landing-container"
          py={18}
          justify="space-between"
          wrap="wrap"
          gap="md"
          fz="sm"
          c="gray.2"
        >
          <Group gap={8}>
            <IconClock size={16} stroke={1.8} color="var(--mantine-color-blue-4)" aria-hidden="true" />
            <span className="calma-num">Ouvert 08:00 – 20:00 · Réservation à la minute</span>
          </Group>
          <Group gap={8}>
            <IconCheck size={16} stroke={2} color="var(--mantine-color-green-4)" aria-hidden="true" />
            <span>4 types de salles · Zéro chevauchement</span>
          </Group>
          <Group gap={8}>
            <IconShieldCheck size={16} stroke={1.8} color="var(--mantine-color-green-4)" aria-hidden="true" />
            <span>Tarification transparente en DT</span>
          </Group>
        </Group>
      </div>
    </section>
  )
}

function ClosingAndFooter() {
  const reduceMotion = useReducedMotion()

  return (
    <div className="calma-closing-canvas">
      <img
        src="/images/landing/space-training.jpg"
        alt=""
        className="calma-closing-bg"
        loading="lazy"
        decoding="async"
      />
      <div className="calma-closing-scrim" />

      <section aria-labelledby="closing-title" style={{ position: 'relative', zIndex: 1, paddingBlock: '88px' }}>
        <div className="calma-landing-container">
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.5, ease }}
          >
            <Group justify="space-between" align="center" gap="xl" wrap="wrap">
              <Stack gap={16} maw={580}>
                <Group gap={10}>
                  <LogoMark size={30} />
                  <Text fz="sm" fw={500} c="gray.3">
                    Calma WorkSpace
                  </Text>
                </Group>
                <Title order={2} id="closing-title" fz={{ base: 28, sm: 42 }} c="white">
                  Votre prochaine session commence dans le calme.
                </Title>
                <Text fz="md" c="gray.3" lh={1.6}>
                  Créez votre compte en quelques instants, confirmez votre adresse email et réservez la salle qui
                  correspond à votre journée.
                </Text>
              </Stack>

              <Group gap={12} wrap="wrap">
                <Button
                  component={Link}
                  to="/register"
                  size="lg"
                  rightSection={<IconArrowRight size={17} stroke={1.8} />}
                >
                  Créer un compte
                </Button>
                <Button
                  component={Link}
                  to="/login"
                  size="lg"
                  variant="outline"
                  style={{ borderColor: 'rgb(255 255 255 / 0.35)', color: '#fff' }}
                >
                  Se connecter
                </Button>
              </Group>
            </Group>
          </motion.div>
        </div>
      </section>

      <footer style={{ position: 'relative', zIndex: 1, borderTop: '1px solid rgb(255 255 255 / 0.14)' }}>
        <Group className="calma-landing-container" py={28} justify="space-between" wrap="wrap" gap="md">
          <Group gap={14} wrap="wrap">
            <BrandWordmark light size={22} />
            <Text fz="sm" c="gray.4">
              Centre de travail et de révision collectifs · Ouvert de 08:00 à 20:00
            </Text>
          </Group>
          <Group gap={20} fz="sm">
            <Anchor component={Link} to="/login" c="gray.3" underline="hover">
              Se connecter
            </Anchor>
            <Anchor component={Link} to="/register" c="gray.3" underline="hover">
              Créer un compte
            </Anchor>
            <Anchor component={Link} to="/verifier" c="gray.3" underline="hover">
              Vérifier un email
            </Anchor>
          </Group>
        </Group>
      </footer>
    </div>
  )
}

export function LandingPage() {
  return (
    <Box className="calma-landing" mih="100vh">
      <LandingHeader />

      <main>
        <HeroSection />
        <SpaceShowcase />
        <WorkflowStory />
        <AudienceBento />
      </main>

      <ClosingAndFooter />
    </Box>
  )
}
