import { Button } from '@mantine/core'
import { IconCompass } from '@tabler/icons-react'
import { Link } from 'react-router-dom'
import { HOME } from '../auth'
import { EmptyState } from '../components/StateViews'

export function NotFound() {
  return (
    <EmptyState
      icon={IconCompass}
      title="Page introuvable"
      description="Cette adresse ne correspond à aucune page de Calma."
      action={
        <Button component={Link} to={HOME} variant="default">
          Retour à l’accueil
        </Button>
      }
    />
  )
}
