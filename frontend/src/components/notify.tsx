import { notifications } from '@mantine/notifications'
import { IconAlertTriangle, IconCheck } from '@tabler/icons-react'

/** Short confirmation toast after a successful change. */
export function notifySuccess(message: string) {
  notifications.show({
    message,
    color: 'green',
    icon: <IconCheck size={16} stroke={2} />,
    autoClose: 3500,
    withBorder: true,
  })
}

/** Toast for a failure that happens after the dialog has closed. */
export function notifyError(message: string) {
  notifications.show({
    message,
    color: 'red',
    icon: <IconAlertTriangle size={16} stroke={2} />,
    autoClose: 6000,
    withBorder: true,
  })
}
