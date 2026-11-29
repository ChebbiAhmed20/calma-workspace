import {
  Alert,
  Button,
  Container,
  PasswordInput,
  Select,
  Stack,
  TextInput,
  Title,
} from '@mantine/core'
import { hasLength, isEmail, isNotEmpty, useForm } from '@mantine/form'
import { useState } from 'react'
import { ApiError, apiFetch } from '../api'

// Same rules as backend/app/auth/schemas.py; the backend stays the real validator.
const PROFILS = [
  { value: 'STUDENT', label: 'Étudiant' },
  { value: 'SECONDARY_STUDENT', label: 'Élève du secondaire' },
  { value: 'DEVELOPER', label: 'Développeur' },
  { value: 'ENTREPRENEUR', label: 'Entrepreneur' },
]

type RegisterValues = {
  first_name: string
  last_name: string
  email: string
  password: string
  phone: string
  profil: string | null
}

export function Register() {
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [createdEmail, setCreatedEmail] = useState<string | null>(null)

  const form = useForm<RegisterValues>({
    initialValues: {
      first_name: '',
      last_name: '',
      email: '',
      password: '',
      phone: '',
      profil: null,
    },
    validate: {
      first_name: hasLength({ min: 1, max: 50 }, 'Prénom requis (50 caractères max.)'),
      last_name: hasLength({ min: 1, max: 50 }, 'Nom requis (50 caractères max.)'),
      email: isEmail('Adresse email invalide'),
      password: hasLength({ min: 8, max: 128 }, 'Le mot de passe doit contenir au moins 8 caractères'),
      phone: (value) =>
        value === '' || /^\+?[0-9 ]{1,20}$/.test(value) ? null : 'Numéro de téléphone invalide',
      profil: isNotEmpty('Veuillez choisir un profil'),
    },
  })

  async function handleSubmit(values: RegisterValues) {
    setSubmitting(true)
    setError(null)
    try {
      await apiFetch('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ ...values, phone: values.phone.trim() || null }),
      })
      setCreatedEmail(values.email)
      form.reset()
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        form.setFieldError('email', 'Un compte existe déjà avec cet email')
      } else {
        setError(err instanceof Error ? err.message : 'Erreur inattendue')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Container size="xs" py="xl">
      <Title order={2} mb="md">
        Créer un compte
      </Title>
      {createdEmail && (
        <Alert color="green" mb="md" role="status">
          Compte créé pour {createdEmail}.
        </Alert>
      )}
      {error && (
        <Alert color="red" mb="md" role="alert">
          {error}
        </Alert>
      )}
      <form onSubmit={form.onSubmit(handleSubmit)} noValidate>
        <Stack>
          <TextInput label="Prénom" withAsterisk {...form.getInputProps('first_name')} />
          <TextInput label="Nom" withAsterisk {...form.getInputProps('last_name')} />
          <TextInput label="Email" type="email" withAsterisk {...form.getInputProps('email')} />
          <PasswordInput label="Mot de passe" withAsterisk {...form.getInputProps('password')} />
          <TextInput label="Téléphone" {...form.getInputProps('phone')} />
          <Select label="Profil" data={PROFILS} withAsterisk {...form.getInputProps('profil')} />
          <Button type="submit" loading={submitting}>
            Créer mon compte
          </Button>
        </Stack>
      </form>
    </Container>
  )
}
