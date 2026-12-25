import { chmodSync, existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";

import { afterAll, afterEach, describe, expect, it, vi } from "vitest";

import { laravelTinker as adapterOf } from "../../../../src/adapters/laravel-tinker.js";
import { makeTempDir, writeFile } from "../../helpers.js";

// Faux binaire `php` : note le code reçu, puis répond `answer`.
const tmp = makeTempDir();
const callsFile = path.join(tmp.dir, "calls");
const php = writeFile(
  tmp.dir,
  "php",
  `#!/bin/sh
printf '%s\\n' "$3" >> calls
if [ -f fail ]; then echo "no database" >&2; exit 3; fi
cat answer
`,
);
chmodSync(php, 0o755);
const setAnswer = (text: string) => writeFile(tmp.dir, "answer", text);
const calls = () =>
  readFileSync(callsFile, "utf8")
    .trim()
    .split("\n")
    .map((c) => c.replace("--execute=", ""));
const laravelTinker = (options: Omit<Parameters<typeof adapterOf>[0], "backDir">) =>
  adapterOf({ ...options, backDir: tmp.dir, php });
setAnswer('@@ATLAS@@{"token":"t"}@@ATLAS@@');

afterEach(() => {
  if (existsSync(callsFile)) rmSync(callsFile);
  setAnswer('@@ATLAS@@{"token":"t"}@@ATLAS@@');
});
afterAll(() => tmp.cleanup());

describe("laravelTinker", () => {
  it("runs a createPhp string as before", async () => {
    const adapter = laravelTinker({ createPhp: "echo 1;" });
    expect(await adapter.create()).toEqual({ token: "t" });
    expect(calls()).toEqual(["echo 1;"]);
  });

  it("gives the persona to a createPhp function", async () => {
    const createPhp = vi.fn((persona?: { id: string }) => `echo '${persona?.id ?? "none"}';`);
    const adapter = laravelTinker({ createPhp });
    await adapter.create({ id: "agence", email: "agence@app.test" });
    await adapter.create();
    expect(createPhp).toHaveBeenNthCalledWith(1, { id: "agence", email: "agence@app.test" });
    expect(createPhp).toHaveBeenNthCalledWith(2, undefined);
    expect(calls()).toEqual(["echo 'agence';", "echo 'none';"]);
  });

  it("throws the error of the PHP code", async () => {
    setAnswer('@@ATLAS@@{"error":"user not found"}@@ATLAS@@');
    const adapter = laravelTinker({ createPhp: () => "x" });
    await expect(adapter.create({ id: "free" })).rejects.toThrow("tinker: user not found");
  });

  it("throws the exit code and stderr when php fails", async () => {
    const fail = writeFile(tmp.dir, "fail");
    await expect(laravelTinker({ createPhp: "x" }).create()).rejects.toThrow(
      /exit code 3\) no database/,
    );
    rmSync(fail);
  });
});
