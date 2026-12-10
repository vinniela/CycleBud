export type CommandAction = 'start' | 'pause' | 'resume' | 'end' | 'recover'
export type Command = { id: string; rideId: string; action: CommandAction }
export type Snapshot = {
  session: null | { id: string; state: 'ACTIVE' | 'PAUSED' | 'ENDED'; interval: number; persistedPoints: number; lastFixAt: number; lastWriteAt: number }
  health: string; serviceRunning: boolean; requestRegistered: boolean; lastNativeCallbackAt: number
  lastNativeFixAt: number; lastCommitObservedAt: number; storageFailed: boolean; pendingBatches: number; lostBatches: number
  lastError: string; commandCommitted: boolean; commandOutcome: string | null
}
export interface NativeEngine {
  newId(): Promise<string>
  command(id: string, rideId: string, action: CommandAction): Promise<string>
  snapshot(commandId: string | null): Promise<string>
  evidence(rideId: string): Promise<string>
  events(rideId: string, after: number): Promise<string>
  points(rideId: string, after: number): Promise<string>
  mark(rideId: string, name: string): Promise<void>
}
export function parseSnapshot(raw: string): Snapshot {
  const value = JSON.parse(raw) as Snapshot
  if (!value || typeof value !== 'object' || typeof value.health !== 'string' ||
      !('session' in value) || (value.session !== null && (!value.session || typeof value.session.id !== 'string' ||
      !['ACTIVE', 'PAUSED', 'ENDED'].includes(value.session.state) || !Number.isSafeInteger(value.session.persistedPoints) || value.session.persistedPoints < 0))) throw Error('Native state could not be verified. Keep the session and retry.')
  return value
}
export async function bounded<T>(work: Promise<T>, ms = 15000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try { return await Promise.race([work, new Promise<never>((_, reject) => { timer = setTimeout(() => reject(Error('Command not confirmed. It may still complete. Retry the same command or refresh; do not start another ride.')), ms) })]) }
  finally { if (timer) clearTimeout(timer) }
}
export class CommandNotDispatched extends Error {}
export function isConfirmed(state: Snapshot): boolean {
  return state.commandCommitted && state.commandOutcome === 'APPLIED'
}
/** Retries must reuse Command.id and rideId. Polling is presentation, never the GPS transport. */
export async function execute(engine: NativeEngine, command: Command, wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))): Promise<Snapshot> {
  return bounded((async () => {
    const acknowledgement = await engine.command(command.id, command.rideId, command.action)
    if (acknowledgement?.startsWith('REJECTED_BEFORE_DISPATCH:')) throw new CommandNotDispatched(acknowledgement)
    if (acknowledgement !== command.id) throw Error('Unexpected acknowledgement. Keep and retry this same command.')
    for (let attempt = 0; attempt < 40; attempt++) {
      const state = parseSnapshot(await engine.snapshot(command.id))
      if (state.commandOutcome?.startsWith('ERROR:')) throw Error(state.commandOutcome)
      if (isConfirmed(state)) return state
      await wait(250)
    }
    throw Error('Native operation is unconfirmed. Keep and retry this same command.')
  })())
}
