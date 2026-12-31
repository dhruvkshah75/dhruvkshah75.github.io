/// <reference types="vite/client" />
declare module '*.bin?url' {
  const url: string
  export default url
}
// p5 has types for the whole library but not for its parts.
declare module 'p5/core' {
  import p5 from 'p5'
  export default p5
}
declare module 'p5/math' {
  import p5 from 'p5'
  const addon: (library: typeof p5) => void
  export default addon
}
