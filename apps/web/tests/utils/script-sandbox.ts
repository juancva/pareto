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
