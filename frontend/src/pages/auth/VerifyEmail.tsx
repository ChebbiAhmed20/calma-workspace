// Email verification: the 6-digit code emailed at sign-up (or again from login) unlocks the account.
import { Alert, Anchor, Button, Center, PinInput, Stack, Text } from '@mantine/core'
import { IconAlertCircle, IconMailCheck } from '@tabler/icons-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ApiError, apiFetch, errorMessage } from '../../api'
import { HOME, useAuth } from '../../auth'
import { notifySuccess } from '../../components/notify'
import { AuthLayout } from './AuthLayout'

const RESEND_SECONDS = 60 // the backend refuses a new code within a minute

export function VerifyEmail() {
  const { user, verifyEmail } = useAuth()
  const navigate = useNavigate()
  const state = useLocation().state as { email?: string; resend?: boolean } | null
  const email = state?.email ?? ''
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [wait, setWait] = useState(state?.resend ? 0 : RESEND_SECONDS)
  const resentOnArrival = useRef(false)

  useEffect(() => {
    if (wait <= 0) return
    const timer = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(timer)
  }, [wait])

  async function resend(onArrival = false) {
    setError(null)
    setInfo(null)
    try {
      await apiFetch('/auth/resend-code', { method: 'POST', body: JSON.stringify({ email }) })
      setInfo('Un nouveau code vous a été envoyé.')
      setWait(RESEND_SECONDS)
    } catch (err) {
      // A code was sent less than a minute ago (e.g. right after sign-up): just wait for it.
      if (onArrival && err instanceof ApiError && err.status === 429) setWait(RESEND_SECONDS)
      else setError(errorMessage(err))
    }
  }

  // Sent here by login: the first code may have expired, so send a fresh one once.
  useEffect(() => {
    if (!state?.resend || !email || resentOnArrival.current) return
    resentOnArrival.current = true
    void resend(true)
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, [])

  if (user) return <Navigate to={HOME} replace />
  if (!email) return <Navigate to="/login" replace />

  async function submit(value: string) {
    if (!/^[0-9]{6}$/.test(value)) {
      setError('Entrez les 6 chiffres du code.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await verifyEmail(email, value)
      notifySuccess('Email vérifié. Bienvenue !')
      navigate(HOME, { replace: true })
    } catch (err) {
      setError(errorMessage(err))
      setCode('')
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout
      title="Vérifiez votre email"
      subtitle={
        <>
          Nous avons envoyé un code à 6 chiffres à{' '}
          <Text span fw={500} c="black" style={{ whiteSpace: 'nowrap' }}>
            {email}
          </Text>
          . Il expire dans 15 minutes.
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void submit(code)
        }}
        noValidate
      >
        <Stack gap="lg">
          {error && (
            <Alert color="red" variant="light" role="alert" icon={<IconAlertCircle size={18} />}>
              {error}
            </Alert>
          )}
          {info && (
            <Alert variant="light" icon={<IconMailCheck size={18} />}>
              {info}
            </Alert>
          )}
          <Center>
            <PinInput
              length={6}
              type="number"
              size="lg"
              oneTimeCode
              autoFocus
              ariaLabel="Code de vérification"
              value={code}
              onChange={setCode}
              onComplete={(value) => void submit(value)}
              error={Boolean(error)}
              disabled={submitting}
            />
          </Center>
          <Button type="submit" size="md" loading={submitting}>
            Vérifier
          </Button>
          <Text fz="sm" c="dimmed" ta="center">
            Rien reçu ? Regardez vos spams, ou{' '}
            {wait > 0 ? (
              <Text span fz="sm">
                renvoyez le code dans <span className="calma-num">{wait}</span> s
              </Text>
            ) : (
              <Anchor component="button" type="button" fz="sm" fw={500} onClick={() => void resend()}>
                renvoyez le code
              </Anchor>
            )}
          </Text>
          <Anchor component={Link} to="/login" fz="sm" ta="center">
            Retour à la connexion
          </Anchor>
        </Stack>
      </form>
    </AuthLayout>
  )
}
