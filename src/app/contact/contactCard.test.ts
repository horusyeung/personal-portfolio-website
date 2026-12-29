import { describe, expect, it } from 'vitest'
import { readQr } from '../../../e2e/helpers/qr'
import { contactCard } from './contactCard'
import { encodeQr, QR_SIZE } from './qrCode'

describe('the contact card', () => {
  it('holds the public details and nothing else', () => {
    expect(contactCard().split('\r\n')).toEqual([
      'BEGIN:VCARD',
      'VERSION:3.0',
      'N:Yeung;Horus;;;',
      'FN:Horus Yeung',
      'TITLE:Senior Full Stack Developer',
      'EMAIL:horusyeungg@gmail.com',
      'URL:https://www.horusyeung.com',
      'END:VCARD',
      '',
    ])
  })
})

describe('the QR encoder', () => {
  it('holds exactly the text of the contact file', () => {
    const code = encodeQr(contactCard())
    expect(code).toHaveLength(QR_SIZE)
    expect(readQr(code)).toBe(contactCard())
  })

  it.each(['', 'a', 'é ✓ 香港', 'x'.repeat(180)])('reads back %j', (text) => {
    expect(readQr(encodeQr(text))).toBe(text)
  })

  it('refuses text that does not fit', () => {
    expect(() => encodeQr('x'.repeat(181))).toThrow('180 bytes')
  })
})
