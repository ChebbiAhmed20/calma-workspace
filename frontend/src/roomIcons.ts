// Icons for room types and for equipment (whose names are free text typed by the manager).
import {
  IconAirConditioning,
  IconBolt,
  IconChalkboard,
  IconCoffee,
  IconDeviceDesktop,
  IconDeviceTv,
  IconMicrophone,
  IconPresentation,
  IconPrinter,
  IconSchool,
  IconTool,
  IconUser,
  IconUsersGroup,
  IconVideo,
  IconWifi,
  type IconProps,
} from '@tabler/icons-react'
import type { ComponentType } from 'react'

export const TYPE_ICONS: Record<string, ComponentType<IconProps>> = {
  INDIVIDUAL: IconUser,
  GROUP: IconUsersGroup,
  MEETING: IconPresentation,
  TRAINING: IconSchool,
}

// Pick an equipment icon from keywords in its name, else a tool.
const EQUIPMENT_ICONS: [RegExp, ComponentType<IconProps>][] = [
  [/wi-?fi|internet|réseau/i, IconWifi],
  [/projecteur|vidéoproj|projector/i, IconPresentation],
  [/écran|ecran|tv|télé|tele|moniteur|screen/i, IconDeviceTv],
  [/tableau|whiteboard|paperboard/i, IconChalkboard],
  [/ordinateur|pc|desktop|poste/i, IconDeviceDesktop],
  [/visio|caméra|camera|webcam/i, IconVideo],
  [/micro|son|enceinte|audio/i, IconMicrophone],
  [/climati|clim/i, IconAirConditioning],
  [/prise|électri|electri|chargeur/i, IconBolt],
  [/imprim|printer/i, IconPrinter],
  [/café|cafe|coffee|eau|boisson/i, IconCoffee],
]

export const equipmentIcon = (name: string) => EQUIPMENT_ICONS.find(([re]) => re.test(name))?.[1] ?? IconTool

