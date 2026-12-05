import type { Character, Outfit } from '../state/store'
import type { Look } from './models'

/* How each of the three families looks. The story text for each lives in the i18n files under
   keys ending in "@amin" or "@ravi"; Ah Seng's is the plain key. */

export interface Family {
  /** The child the player controls, in each outfit the tailor sells. */
  player: Record<Outfit, Look>
  /** The father in 1948, and from 1950 once his role in the Emergency has changed. */
  papa48: Look
  papa50: Look
  mama: Look
  /** The little sister. */
  mei: Look
  /** What the gate of the fenced settlement says for this family. */
  gateSign: string
}

const SENG = '#d9a77e'
const AMIN = '#b9855a'
const RAVI = '#8a5a3c'
const SONGKOK = { hat: 'songkok', hatColor: '#17171c' } as const

export const CAST: Record<Character, Family> = {
  // a Chinese rubber tapper's family, resettled from the jungle's edge
  seng: {
    player: {
      work: { shirt: '#9db1bd', pants: '#6f6453', braces: true, shorts: true, shoes: '#3a2c20', skin: SENG },
      school: { shirt: '#ece8dc', pants: '#b39a68', shorts: true, shoes: '#2a2420', skin: SENG },
      festive: { shirt: '#b0322b', pants: '#2b2b33', longSleeves: true, shoes: '#2a2420', skin: SENG },
    },
    papa48: { shirt: '#d9d2bf', pants: '#454b55', skin: '#c9966a', hat: 'straw', braces: true },
    papa50: { shirt: '#d9d2bf', pants: '#454b55', skin: '#c9966a', hat: 'straw', braces: true },
    mama: { shirt: '#a85f62', pants: '#2f2f38', bun: true, longSleeves: true, skin: SENG },
    mei: { shirt: '#d8b25a', pants: '#8a5560', shorts: true, skin: SENG },
    gateSign: 'KAMPUNG BARU',
  },
  // a Malay kampung family; the father joins the Home Guard
  amin: {
    player: {
      work: { shirt: '#e6e0cf', pants: '#4f6a4a', shorts: true, shoes: '#3a2c20', skin: AMIN, ...SONGKOK },
      school: { shirt: '#ece8dc', pants: '#b39a68', shorts: true, shoes: '#2a2420', skin: AMIN, ...SONGKOK },
      festive: { shirt: '#2f7a55', pants: '#2f7a55', longSleeves: true, shoes: '#2a2420', skin: AMIN, ...SONGKOK },
    },
    papa48: { shirt: '#7fa37a', pants: '#6b4a30', sarong: true, longSleeves: true, skin: AMIN, ...SONGKOK },
    papa50: { shirt: '#6f7a52', pants: '#5a6142', longSleeves: true, rifle: true, skin: AMIN, ...SONGKOK },
    mama: { shirt: '#5f86a8', pants: '#4f7092', sarong: true, longSleeves: true, skin: AMIN, scarf: '#e6dccb' },
    mei: { shirt: '#e7a6b8', pants: '#d28ba0', sarong: true, longSleeves: true, skin: AMIN, bun: true },
    gateSign: 'KAMPUNG BARU',
  },
  // an Indian estate worker's family; the father becomes a special constable
  ravi: {
    player: {
      work: { shirt: '#c98a4a', pants: '#3a3f4a', shorts: true, shoes: '#3a2c20', skin: RAVI },
      school: { shirt: '#ece8dc', pants: '#b39a68', shorts: true, shoes: '#2a2420', skin: RAVI },
      festive: { shirt: '#e0a020', pants: '#f1ead8', longSleeves: true, shoes: '#2a2420', skin: RAVI },
    },
    papa48: { shirt: '#eeeae0', pants: '#e4dfd2', sarong: true, skin: '#7a4e34' },
    papa50: { shirt: '#bfae82', pants: '#a8966c', shorts: true, rifle: true, skin: '#7a4e34', hat: 'cap', hatColor: '#2c3a52' },
    mama: { shirt: '#b0305a', pants: '#c9457a', sarong: true, skin: RAVI, bun: true },
    mei: { shirt: '#e6c23f', pants: '#3f8a7a', sarong: true, skin: RAVI, bun: true },
    gateSign: 'LADANG GETAH',
  },
}
