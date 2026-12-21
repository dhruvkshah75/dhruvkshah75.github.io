// The hero's server racks run a small leader election, close to how Raft does it:
// heartbeats, randomised timeouts, one vote per term, and a majority to win.

export interface Rack {
  up: boolean
  /** 0 while dark, 1 once it has finished starting. */
  boot: number
  /** Has its copy of the name. */
  synced: boolean
  /** Seconds until a crashed rack restarts by itself, if nobody gets to it first. */
  down: number
  /** Seconds of silence it will tolerate before standing for leader. */
  patience: number
  /** Last term it voted in. */
  voted: number
  votes: number
}

export type Signal = { kind: 'vote' | 'copy'; from: number; to: number; seconds: number } | { kind: 'elected'; to: number }

interface Message {
  kind: 'vote' | 'copy'
  to: number
  term: number
  wait: number
}

export class Cluster {
  readonly racks: Rack[]
  term = 1
  leader = 0
  /** Called for everything worth drawing. */
  onSignal: (s: Signal) => void = () => {}
  private readonly random: () => number
  private mail: Message[] = []
  private beat = 0

  constructor(size: number, leader: number, random: () => number = Math.random) {
    this.random = random
    this.racks = Array.from({ length: size }, () => ({ up: true, boot: 1, synced: true, down: 0, patience: 0, voted: 1, votes: 0 }))
    this.racks.forEach((_, i) => this.settle(i))
    this.leader = leader
  }

  get alive() {
    return this.racks.filter((r) => r.up).length
  }

  get quorum() {
    return this.alive > this.racks.length / 2
  }

  crash(i: number) {
    const r = this.racks[i]
    if (!r?.up) return
    Object.assign(r, { up: false, boot: 0, synced: false, votes: 0, down: 11 + this.random() * 3 })
    if (this.leader === i) this.leader = -1
  }

  /** Turn it off and on again. */
  restart(i: number) {
    const r = this.racks[i]
    if (r && !r.up) r.down = 0
  }

  private settle(i: number) {
    this.racks[i].patience = 0.7 + this.random() * 1.1
    this.racks[i].votes = 0
  }

  tick(dt: number) {
    const { racks } = this
    racks.forEach((r) => {
      if (r.up) r.boot = Math.min(1, r.boot + dt / 0.9)
      else if ((r.down -= dt) <= 0) {
        r.up = true
        r.boot = 0
        r.patience = 1.5 + this.random()
      }
    })

    // A leader that cannot reach a majority has to stand down.
    if (this.leader >= 0 && !this.quorum) this.leader = -1

    if (this.leader >= 0) {
      if ((this.beat -= dt) <= 0) {
        this.beat = 0.4
        racks.forEach((r, i) => {
          if (!r.up) return
          this.settle(i)
          if (r.boot === 1 && !r.synced && !this.mail.some((m) => m.kind === 'copy' && m.to === i)) {
            if (i === this.leader) r.synced = true
            else this.send('copy', this.leader, i, 0.55)
          }
        })
      }
    } else {
      racks.forEach((r, i) => {
        if (!r.up || r.boot < 1 || (r.patience -= dt) > 0) return
        this.settle(i)
        this.term++
        r.voted = this.term
        r.votes = 1
        racks.forEach((v, from) => {
          if (from === i || !v.up || v.boot < 1 || v.voted >= this.term) return
          v.voted = this.term
          v.patience += 0.9
          this.send('vote', from, i, 0.3 + this.random() * 0.45)
        })
        this.count(i)
      })
    }

    const due = this.mail.filter((m) => (m.wait -= dt) <= 0)
    this.mail = this.mail.filter((m) => m.wait > 0)
    for (const m of due) {
      const r = racks[m.to]
      if (!r.up) continue
      if (m.kind === 'copy') r.synced = this.leader >= 0
      else if (m.term === this.term && this.leader < 0) {
        r.votes++
        this.count(m.to)
      }
    }
  }

  private count(i: number) {
    if (this.racks[i].votes <= this.racks.length / 2) return
    this.leader = i
    this.beat = 0
    this.racks[i].synced = true
    this.onSignal({ kind: 'elected', to: i })
  }

  private send(kind: Message['kind'], from: number, to: number, seconds: number) {
    this.mail.push({ kind, to, term: this.term, wait: seconds })
    this.onSignal({ kind, from, to, seconds })
  }
}
