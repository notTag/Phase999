export class PassingFailure extends Error {}

const LASTING_FAILURE_PATTERN =
  /permission denied|host key verification failed|authentication failed|too many authentication failures|could not read username|repository not found/i

const NETWORK_FAILURE_PATTERNS = [
  /could not resolve (?:host|proxy)|name or service not known|nodename nor servname|temporary failure in name resolution|no address associated with hostname/i,
  /connection (?:was )?(?:refused|reset|closed|timed out)|connection to \S+ (?:closed|timed out)|closed by remote host/i,
  /(?:operation|resolving|connection|connect to host \S+ port \d+:.*) (?:timed out|timeout)|timeout, server \S+ not responding|couldn't connect to server|could not connect to server/i,
  /remote end hung up unexpectedly|unexpected disconnect|early eof|empty reply from server|ssl_error_syscall|broken pipe/i,
  /network is (?:unreachable|down)|no route to host|host is down/i,
  /requested url returned error: 5\d\d|\bhttp(?:\/[\d.]+)? 5\d\d\b/i
]

export type CommandError = { killed?: boolean; signal?: string; stderr?: string; cause?: unknown }

export const hitTimeLimit = ({ killed, signal }: CommandError) => killed === true && signal === 'SIGTERM'

const isNetworkFailure = ({ stderr = '' }: CommandError) =>
  !LASTING_FAILURE_PATTERN.test(stderr) && NETWORK_FAILURE_PATTERNS.some((pattern) => pattern.test(stderr))

export const canFailurePass = (error: unknown): boolean => {
  if (!(error instanceof Error)) return false
  if (error instanceof PassingFailure) return true
  const commandError = error as CommandError
  return hitTimeLimit(commandError) || isNetworkFailure(commandError) || canFailurePass(commandError.cause)
}
