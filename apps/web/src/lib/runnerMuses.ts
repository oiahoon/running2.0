// Original Blender cutouts. All poses share a transparent 3:4 frame.
export const runners = ['sora', 'ume', 'nagi', 'mugi', 'rin'] as const
export type Runner = typeof runners[number]
export type Pose = 'run' | 'cheer' | 'reply'

export function runnerImage(runner: Runner, pose: Pose) {
  return `/assets/runners/relay/${runner}-${pose}.webp`
}
