// The logos of the tools in the tech stack, each as one shape on a 24 by 24 field. Only used when the site is built.
import { siC, siCplusplus, siDjango, siDocker, siFastapi, siGo, siKubernetes, siMysql, siNextdotjs, siPostgresql, siPython, siPytorch, siRedis, siRust, siTypescript } from 'simple-icons'

export const logos: Record<string, string> = Object.fromEntries(
  Object.entries({
    C: siC, 'C++': siCplusplus, Go: siGo, Python: siPython, Rust: siRust, TypeScript: siTypescript, PostgreSQL: siPostgresql, Redis: siRedis, MySQL: siMysql,
    Docker: siDocker, Kubernetes: siKubernetes, FastAPI: siFastapi, Django: siDjango, 'Next.js': siNextdotjs, PyTorch: siPytorch,
  }).map(([name, { path }]) => [name, path]),
)
