// A small working model of what taskflow does: a queue, workers that scale with its
// depth, graceful shutdowns, a leader, and tasks that go back in line when a worker dies.

export interface Task {
  id: number
  tries: number
}

export interface Worker {
  id: number
  slot: number
  state: 'starting' | 'idle' | 'working' | 'down'
  /** 0 to 1 through the current state. */
  progress: number
  task: Task | null
  /** Told to shut down: finishes its task first. */
  leaving: boolean
  leader: boolean
}

export class Queue {
  waiting: Task[] = []
  workers: Worker[] = []
  finished = 0
  /** Called when a task completes, so the drawing can react. */
  onDone?: (task: Task, worker: Worker) => void
  private nextTask = 1
  private nextWorker = 1
  private calm = 0
  private election = 0

  private min: number
  private max: number
  private seconds: () => number

  /** `seconds` is how long the next bit of work takes. */
  constructor(min: number, max: number, seconds: () => number) {
    this.min = min
    this.max = max
    this.seconds = seconds
  }

  push(count = 1) {
    for (let i = 0; i < count; i++) this.waiting.push({ id: this.nextTask++, tries: 0 })
  }

  /** Kills a worker. Whatever it was doing goes back to the front of the line. */
  crash(worker = this.workers.find((w) => w.state === 'working') ?? this.workers.find((w) => w.state !== 'down')) {
    if (!worker || worker.state === 'down') return
    if (worker.task) {
      worker.task.tries++
      this.waiting.unshift(worker.task)
      worker.task = null
    }
    worker.state = 'down'
    worker.progress = 0
    worker.leader = false
    return worker
  }

  step(dt: number) {
    const alive = this.workers.filter((w) => w.state !== 'down')
    const staying = alive.filter((w) => !w.leaving)
    const wanted = Math.min(this.max, Math.max(this.min, Math.ceil(this.waiting.length / 2) + staying.filter((w) => w.task).length))
    this.calm = staying.length > wanted ? this.calm + dt : 0
    if (staying.length < wanted) this.start()
    else if (this.calm > 1.5) {
      this.calm = 0
      const last = staying.filter((w) => !w.leader).at(-1)
      if (last) last.leaving = true
    }

    for (const w of [...this.workers]) {
      if (w.state === 'working') {
        w.progress += dt / this.seconds()
        if (w.progress >= 1) {
          this.finished++
          this.onDone?.(w.task!, w)
          w.task = null
          w.state = 'idle'
          w.progress = 0
        }
      } else if (w.state !== 'idle') {
        w.progress += dt / (w.state === 'down' ? 2.6 : 0.9)
        if (w.progress >= 1) {
          if (w.state === 'down') this.workers.splice(this.workers.indexOf(w), 1)
          else w.state = 'idle'
          w.progress = 0
        }
      }
      if (w.state === 'idle') {
        if (w.leaving) this.workers.splice(this.workers.indexOf(w), 1)
        else if (this.waiting.length) {
          w.task = this.waiting.shift()!
          w.state = 'working'
          w.progress = 0
        }
      }
    }

    // No leader? The others notice after a moment and pick the longest-running one.
    if (this.workers.some((w) => w.leader)) this.election = 0
    else if ((this.election += dt) > 0.8) {
      const next = this.workers.find((w) => w.state !== 'down' && !w.leaving)
      if (next) next.leader = true
    }
  }

  private start() {
    const taken = new Set(this.workers.map((w) => w.slot))
    let slot = 0
    while (taken.has(slot)) slot++
    if (slot >= this.max) return
    this.workers.push({ id: this.nextWorker++, slot, state: 'starting', progress: 0, task: null, leaving: false, leader: false })
  }
}
