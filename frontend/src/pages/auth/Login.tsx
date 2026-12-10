// CW-7 / US 1.2 — login.
import { Alert, Anchor, Button, PasswordInput, Stack, Text, TextInput } from '@mantine/core'
import { isEmail, isNotEmpty, useForm } from '@mantine/form'
import { IconAlertCircle } from '@tabler/icons-react'
import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ApiError, errorMessage } from '../../api'
import { HOME, useAuth } from '../../auth'
import { AuthLayout } from './AuthLayout'

type LoginValues = { email: string; password: string }

export function Login() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const state = location.state as { from?: string; email?: string } | null
  const [error, setError] = useState<string | null>(null)

  const form = useForm<LoginValues>({
    initialValues: { email: state?.email ?? '', password: '' },
    validate: {
      email: isEmail('Adresse email invalide'),
      password: isNotEmpty('Mot de passe requis'),
    },
  })

  if (user) return <Navigate to={state?.from ?? HOME} replace />

  async function handleSubmit(values: LoginValues) {
    setError(null)
    try {
      await login(values.email, values.password)
      navigate(state?.from ?? HOME, { replace: true })
    } catch (err) {
      // Right password, unverified email: confirm it first (a fresh code is sent there).
      if (err instanceof ApiError && err.status === 403) {
        navigate('/verifier', { state: { email: values.email, resend: true } })
        return
      }
      setError(
        err instanceof ApiError && err.status === 401
          ? 'Email ou mot de passe incorrect'
          : errorMessage(err),
      )
    }
  }

  return (
    <AuthLayout title="Se connecter" subtitle="Accédez à votre espace Calma.">
      <form onSubmit={form.onSubmit(handleSubmit)} noValidate>
        <Stack gap="md">
          {error && (
            <Alert color="red" variant="light" role="alert" icon={<IconAlertCircle size={18} />}>
              {error}
            </Alert>
          )}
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
            autoComplete="current-password"
            withAsterisk
            {...form.getInputProps('password')}
          />
          <Button type="submit" size="md" mt={4} loading={form.submitting}>
            Se connecter
          </Button>
          <Text fz="sm" c="dimmed" ta="center">
            Pas encore de compte ?{' '}
            <Anchor component={Link} to="/register" fw={500}>
              Créer un compte
            </Anchor>
          </Text>
        </Stack>
      </form>
    </AuthLayout>
  )
}
