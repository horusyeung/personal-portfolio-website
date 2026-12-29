import { EMAIL, SITE_TITLE, SITE_URL } from '@/content/site'

// "Horus Yeung | Senior Full Stack Developer"
const [name, title] = SITE_TITLE.split(' | ')

/** What a visitor saves: only what this page already shows. No phone number, no address. */
export const CARD = { name, title, email: EMAIL, website: SITE_URL }

/** One text for both the downloaded file and the QR code, so they can never disagree. */
export function contactCard() {
  const [given, family] = CARD.name.split(' ')
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${family};${given};;;`,
    `FN:${CARD.name}`,
    `TITLE:${CARD.title}`,
    `EMAIL:${CARD.email}`,
    `URL:${CARD.website}`,
    'END:VCARD',
    '',
  ].join('\r\n')
}
