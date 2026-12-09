// CW-1 / US 1.1 — a visitor creates a client account with a profile.
import {
  Alert,
  Anchor,
  Button,
  Group,
  PasswordInput,
  Radio,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
} from '@mantine/core'
import { hasLength, isEmail, isNotEmpty, useForm } from '@mantine/form'
import {
  IconAlertCircle,
  IconBook,
  IconBriefcase,
  IconCode,
  IconSchool,
  type IconProps,
} from '@tabler/icons-react'
import { useState, type ComponentType } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ApiError, apiFetch, errorMessage } from '../../api'
import { HOME, useAuth } from '../../auth'
import { PROFIL_LABELS } from '../../labels'
import { AuthLayout } from './AuthLayout'

const PROFIL_ICONS: Record<string, ComponentType<IconProps>> = {
  STUDENT: IconSchool,
  SECONDARY_STUDENT: IconBook,
  DEVELOPER: IconCode,
  ENTREPRENEUR: IconBriefcase,
}

type RegisterValues = {
  first_name: string
  last_name: string
  email: string
  password: string
  phone: string
  profil: string | null
}

export function Register() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)

  // Same rules as backend/app/auth/schemas.py; the backend stays the real validator.
  const form = useForm<RegisterValues>({
    initialValues: { first_name: '', last_name: '', email: '', password: '', phone: '', profil: null },
    validate: {
      first_name: hasLength({ min: 1, max: 50 }, 'Prénom requis (50 caractères max.)'),
      last_name: hasLength({ min: 1, max: 50 }, 'Nom requis (50 caractères max.)'),
      email: isEmail('Adresse email invalide'),
      password: hasLength({ min: 8, max: 128 }, 'Le mot de passe doit contenir au moins 8 caractères'),
      phone: (value) =>
        value.trim() === '' || /^\+?[0-9 ]{1,19}$/.test(value.trim())
          ? null
          : 'Numéro de téléphone invalide',
      profil: isNotEmpty('Choisissez un profil'),
    },
  })

  if (user) return <Navigate to={HOME} replace />

  async function handleSubmit(values: RegisterValues) {
    setError(null)
    try {
      await apiFetch('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ ...values, phone: values.phone.trim() || null }),
      })
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        form.setFieldError('email', 'Un compte existe déjà avec cet email')
      } else {
        setError(errorMessage(err))
      }
      return
    }
    // The account exists but stays locked until the emailed code is confirmed.
    navigate('/verifier', { replace: true, state: { email: values.email } })
  }

  return (
    <AuthLayout
      title="Créer un compte"
      subtitle={
        <>
          Déjà inscrit ?{' '}
          <Anchor component={Link} to="/login" fw={500}>
            Se connecter
          </Anchor>
        </>
      }
    >
      <form onSubmit={form.onSubmit(handleSubmit)} noValidate>
        <Stack gap="md">
          {error && (
            <Alert color="red" variant="light" role="alert" icon={<IconAlertCircle size={18} />}>
              {error}
            </Alert>
          )}
          <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="md">
            <TextInput label="Prénom" autoComplete="given-name" withAsterisk {...form.getInputProps('first_name')} />
            <TextInput label="Nom" autoComplete="family-name" withAsterisk {...form.getInputProps('last_name')} />
          </SimpleGrid>
          <TextInput
            label="Email"
            type="email"
            autoComplete="email"
            placeholder="vous@exemple.com"
            withAsterisk
            {...form.getInputProps('email')}
          />
          <PasswordInput
            label="Mot de passe"
            description="8 caractères minimum"
            autoComplete="new-password"
            withAsterisk
            {...form.getInputProps('password')}
          />
          <TextInput
            label="Téléphone"
            description="Facultatif"
            type="tel"
            autoComplete="tel"
            placeholder="+216 12 345 678"
            {...form.getInputProps('phone')}
          />

          <Radio.Group label="Profil" withAsterisk {...form.getInputProps('profil')}>
            <SimpleGrid cols={2} spacing={8} mt={6}>
              {Object.entries(PROFIL_LABELS).map(([value, label]) => {
                const Icon = PROFIL_ICONS[value]
                const selected = form.values.profil === value
                return (
                  <Radio.Card
                    key={value}
                    value={value}
                    radius="md"
                    p="sm"
                    style={{
                      borderColor: selected ? 'var(--mantine-color-indigo-6)' : undefined,
                      background: selected ? 'var(--mantine-color-indigo-0)' : undefined,
                      transition: 'background-color 120ms, border-color 120ms',
                    }}
                  >
                    <Group gap={8} wrap="nowrap">
                      <Icon
                        size={18}
                        stroke={1.6}
                        color={selected ? 'var(--mantine-color-indigo-6)' : 'var(--calma-text-muted)'}
                      />
                      <Text fz="sm" fw={500} lh={1.25}>
                        {label}
                      </Text>
                    </Group>
                  </Radio.Card>
                )
              })}
            </SimpleGrid>
          </Radio.Group>

          <Button type="submit" size="md" mt={4} loading={form.submitting}>
            Créer mon compte
          </Button>
        </Stack>
      </form>
    </AuthLayout>
  )
}
