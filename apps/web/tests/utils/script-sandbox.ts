import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const ONE_FILE_THAT_MACOS_SCANS_ONCE = resolve(__dirname, "fake-command.sh");

export function writeFile(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

export function fakeCommand(bin: string, name: string, bashBody: string): void {
  const command = join(bin, name);
  writeFile(`${command}.body`, `${bashBody}\n`);
  if (!existsSync(command)) symlinkSync(ONE_FILE_THAT_MACOS_SCANS_ONCE, command);
}

export const pathWith = (bin: string) => `${bin}:${process.env.PATH}`;

export function git(cwd: string, ...args: string[]): string {
  const author = ["-c", "user.name=Test", "-c", "user.email=test@example.test"];
  const nothingInTheBackground = ["-c", "maintenance.auto=false"];
  return execFileSync("git", [...author, ...nothingInTheBackground, ...args], {
    cwd,
    encoding: "utf8",
    stdio: "pipe",
  });
}

export function commitAll(checkout: string): void {
  git(checkout, "init", "-q", "--template=", "-b", "main");
  git(checkout, "add", "--force", ".");
  git(checkout, "commit", "-q", "-m", "fixture");
}

const ANSWER_IN_A_TERMINAL = `
import os, pty, re, sys
ending, yes_to, yes, no, *command = sys.argv[1:]
pid, terminal = pty.fork()
if pid == 0: os.execvp(command[0], command)
question = ""
while True:
    try: shown = os.read(terminal, 1024).decode(errors="replace")
    except OSError: break
    if not shown: break
    sys.stdout.write(shown)
    question += re.sub(r"\\x1b\\[[0-9;]*[A-Za-z]", "", shown)
    if question.endswith(ending):
        os.write(terminal, (yes if re.search(yes_to, question.splitlines()[-1]) else no).encode() + b"\\n")
        question = ""
sys.exit(os.waitstatus_to_exitcode(os.waitpid(pid, 0)[1]))
`;

interface Answers {
  question: string;
  yesTo: string;
  yes: string;
  no: string;
}

export function inATerminal({ question, yesTo, yes, no }: Answers, command: string[]): string[] {
  return ["python3", "-c", ANSWER_IN_A_TERMINAL, question, yesTo, yes, no, ...command];
}
