// Calma design tokens (see .impeccable/surfaces/frontend-src.md): crisp white, ink, one vibrant
// blue for actions, green for free / confirmed, amber for pending. Pages use theme values
// (c="dimmed", color="green"), never raw hex codes.
import {
  type MantineColorsTuple,
  ActionIcon,
  Badge,
  Button,
  createTheme,
  Drawer,
  Input,
  Menu,
  Modal,
  Paper,
  Table,
  Tabs,
  Tooltip,
} from '@mantine/core'

// "Mer": [6] is the action blue #0A5FC7.
const blue: MantineColorsTuple = [
  '#eaf2fd',
  '#d4e5fb',
  '#a8caf6',
  '#78acf0',
  '#4f92ea',
  '#2a7ae0',
  '#0a5fc7',
  '#084ea5',
  '#063d82',
  '#042c5f',
]

// Neutral greys. [0] page · [1] mist surfaces · [2] hairlines · [6] secondary text · [9] ink.
const gray: MantineColorsTuple = [
  '#fbfbfc',
  '#f1f2f4',
  '#e6e6e9',
  '#d5d6da',
  '#b4b6bc',
  '#8e9097',
  '#5f6168',
  '#45474d',
  '#2c2d31',
  '#1b1c1f',
]

const green: MantineColorsTuple = [
  '#e8f5ee',
  '#d0ebdc',
  '#a3d6b9',
  '#72c093',
  '#4aac73',
  '#2f9a5e',
  '#1c7c4b',
  '#16663d',
  '#105030',
  '#0a3a22',
]

const amber: MantineColorsTuple = [
  '#fdf3e1',
  '#fbe6c0',
  '#f6cc82',
  '#f0b043',
  '#e09a1c',
  '#c98207',
  '#b86e00',
  '#975a00',
  '#764600',
  '#553200',
]

const ease = 'cubic-bezier(0.22, 1, 0.36, 1)'
const transition = { duration: 200, timingFunction: ease }

export const theme = createTheme({
  primaryColor: 'blue',
  primaryShade: 6,
  colors: { blue, gray, green, amber },
  black: '#1b1c1f',
  white: '#ffffff',
  fontFamily: "'General Sans', system-ui, -apple-system, 'Segoe UI', sans-serif",
  headings: {
    fontFamily: "'General Sans', system-ui, sans-serif",
    fontWeight: '600',
    sizes: {
      h1: { fontSize: '2.5rem', lineHeight: '1.08' },
      h2: { fontSize: '1.625rem', lineHeight: '1.15' },
      h3: { fontSize: '1.1875rem', lineHeight: '1.3' },
      h4: { fontSize: '1rem', lineHeight: '1.4' },
    },
  },
  fontSizes: { xs: '0.8125rem', sm: '0.875rem', md: '0.9375rem', lg: '1.0625rem', xl: '1.25rem' },
  defaultRadius: 'md',
  radius: { xs: '6px', sm: '8px', md: '12px', lg: '18px', xl: '24px' },
  cursorType: 'pointer',
  focusRing: 'auto',
  shadows: {
    xs: '0 1px 2px rgb(27 28 31 / 0.06)',
    sm: '0 1px 2px rgb(27 28 31 / 0.04), 0 2px 8px -2px rgb(27 28 31 / 0.08)',
    md: '0 6px 20px -8px rgb(27 28 31 / 0.18)',
    lg: '0 18px 44px -18px rgb(27 28 31 / 0.3)',
    xl: '0 40px 80px -40px rgb(27 28 31 / 0.35)',
  },
  components: {
    Button: Button.extend({ defaultProps: { radius: 'xl', fw: 500 } }),
    ActionIcon: ActionIcon.extend({ defaultProps: { variant: 'subtle', color: 'gray', radius: 'xl' } }),
    Input: Input.extend({ defaultProps: { radius: 'md' } }),
    Badge: Badge.extend({
      defaultProps: { variant: 'light', radius: 'xl', tt: 'none', fw: 500, size: 'lg' },
    }),
    Paper: Paper.extend({ defaultProps: { radius: 'lg', withBorder: true } }),
    Table: Table.extend({
      defaultProps: { verticalSpacing: 'md', horizontalSpacing: 'md', fz: 'sm' },
    }),
    Tabs: Tabs.extend({ defaultProps: { color: 'dark' } }),
    Modal: Modal.extend({
      defaultProps: {
        radius: 'lg',
        centered: true,
        padding: 'lg',
        overlayProps: { backgroundOpacity: 0.35, blur: 2, color: '#1b1c1f' },
        transitionProps: { ...transition, transition: 'pop' },
      },
    }),
    Drawer: Drawer.extend({
      defaultProps: {
        position: 'right',
        padding: 'xl',
        overlayProps: { backgroundOpacity: 0.35, blur: 2, color: '#1b1c1f' },
        transitionProps: { ...transition, transition: 'slide-left' },
      },
    }),
    Menu: Menu.extend({
      defaultProps: { radius: 'md', shadow: 'lg', transitionProps: transition, hideDetached: false },
    }),
    Tooltip: Tooltip.extend({ defaultProps: { openDelay: 300, fz: 'xs', radius: 'sm' } }),
  },
})
