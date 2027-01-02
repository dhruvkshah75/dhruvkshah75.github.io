/** True where the browser has no graphics card to use and works everything out on the processor. */
export function gentle() {
  const g = document.createElement('canvas').getContext('webgl2')
  if (!g) return true
  const info = g.getExtension('WEBGL_debug_renderer_info'), name = String(g.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : g.RENDERER))
  g.getExtension('WEBGL_lose_context')?.loseContext()
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)
}
