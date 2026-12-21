import * as THREE from 'three'

/** A word painted on the hardware. Transparent plane, `size` units tall. */
export function label(text: string, size: number, color = '#e9eef4', weight = 600) {
  const c = document.createElement('canvas').getContext('2d')!
  const font = `${weight} 96px "Hubot Sans Variable", sans-serif`
  c.font = font
  c.canvas.width = Math.ceil(c.measureText(text).width) + 16
  c.canvas.height = 128
  c.font = font
  c.fillStyle = color
  c.textBaseline = 'middle'
  c.fillText(text, 8, 66)
  const map = new THREE.CanvasTexture(c.canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry((size * c.canvas.width) / c.canvas.height, size),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  )
  return mesh
}
