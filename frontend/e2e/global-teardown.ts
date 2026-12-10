import { support } from './helpers'

export default function globalTeardown() {
  console.log(support('cleanup').trim())
}
