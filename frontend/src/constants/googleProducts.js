import {
  CalendarDays, CheckSquare, Cloud, HardDrive, Mail, Table2,
} from 'lucide-react'

export const GOOGLE_PRODUCT_ICONS = {
  gmail: Mail,
  calendar: CalendarDays,
  drive: HardDrive,
  sheets: Table2,
  tasks: CheckSquare,
}

export const GOOGLE_PRODUCT_ACCENTS = {
  gmail: '#ea4335',
  calendar: '#cf9500',
  drive: '#34a853',
  sheets: '#0f9d58',
  tasks: '#86a610',
}

export function getGoogleProductIcon(product) {
  return GOOGLE_PRODUCT_ICONS[product?.icon || product?.id] || Cloud
}
