export async function captureConsole(run: () => Promise<void> | void): Promise<string> {
  const original = { log: console.log, warn: console.warn, error: console.error };
  const lines: string[] = [];
  const capture = (...args: unknown[]) => void lines.push(args.map(String).join(" "));
  Object.assign(console, { log: capture, warn: capture, error: capture });
  try {
    await run();
  } finally {
    Object.assign(console, original);
  }
  return lines.join("\n");
}

export interface LoggedError {
  source: string;
  message: string;
  context: Record<string, unknown>;
}

export function errorsIn(logged: string): LoggedError[] {
  return logged
    .split("\n")
    .filter((line) => line.startsWith('{"level":"error"'))
    .map((line) => {
      const { source, message, context } = JSON.parse(line);
      return { source, message, context };
    });
}
