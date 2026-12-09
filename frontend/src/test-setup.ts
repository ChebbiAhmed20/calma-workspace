import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// The whole suite runs in parallel; the first render of a page can take over a second.
configure({ asyncUtilTimeout: 3000 })

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

// jsdom lacks these browser APIs; Mantine uses them.
window.matchMedia ??= (query: string) =>
  ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }) as MediaQueryList

window.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// Mantine's Select scrolls the chosen option into view when its list opens.
Element.prototype.scrollIntoView ??= () => {}

// jsdom has no object URLs; the photo picker previews the chosen file with one.
URL.createObjectURL ??= () => 'blob:preview'
URL.revokeObjectURL ??= () => {}
