import { Group, Text } from '@mantine/core'

/** Calma mark: a sun on the sea, in one circle (ink sky, blue sea, white sun). */
export function LogoMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <clipPath id="calma-mark">
        <circle cx="16" cy="16" r="16" />
      </clipPath>
      <g clipPath="url(#calma-mark)">
        <rect width="32" height="16" fill="var(--mantine-color-gray-9)" />
        <rect y="16" width="32" height="16" fill="var(--mantine-color-blue-6)" />
      </g>
      <circle cx="16" cy="16" r="6" fill="#fff" />
    </svg>
  )
}

export function Logo({ size = 26 }: { size?: number }) {
  return (
    <Group gap={9} wrap="nowrap">
      <LogoMark size={size} />
      <Text fw={600} fz={size * 0.8} lh={1} c="gray.9" style={{ letterSpacing: '-0.04em' }}>
        calma
      </Text>
    </Group>
  )
}
