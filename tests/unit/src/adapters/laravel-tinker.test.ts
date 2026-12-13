import { afterEach, describe, expect, it, vi } from "vitest";

// `php artisan tinker` simulé : le code reçu est noté, la réponse vient de `answer`.
const calls: string[] = [];
let answer = '@@ATLAS@@{"token":"t"}@@ATLAS@@';

vi.mock("node:child_process", () => ({
  execFile: (
    _bin: string,
    args: string[],
    _options: unknown,
    done: (error: Error | null, result: { stdout: string; stderr: string }) => void,
  ) => {
    calls.push(args[2]!.replace("--execute=", ""));
    done(null, { stdout: answer, stderr: "" });
  },
}));

const { laravelTinker } = await import("../../../../src/adapters/laravel-tinker.js");

afterEach(() => {
  calls.length = 0;
  answer = '@@ATLAS@@{"token":"t"}@@ATLAS@@';
});

describe("laravelTinker", () => {
  it("runs a createPhp string as before", async () => {
    const adapter = laravelTinker({ backDir: "/back", createPhp: "echo 1;" });
    expect(await adapter.create()).toEqual({ token: "t" });
    expect(calls).toEqual(["echo 1;"]);
  });

  it("gives the persona to a createPhp function", async () => {
    const createPhp = vi.fn((persona?: { id: string }) => `echo '${persona?.id ?? "none"}';`);
    const adapter = laravelTinker({ backDir: "/back", createPhp });
    await adapter.create({ id: "agence", email: "agence@app.test" });
    await adapter.create();
    expect(createPhp).toHaveBeenNthCalledWith(1, { id: "agence", email: "agence@app.test" });
    expect(createPhp).toHaveBeenNthCalledWith(2, undefined);
    expect(calls).toEqual(["echo 'agence';", "echo 'none';"]);
  });

  it("throws the error of the PHP code", async () => {
    answer = '@@ATLAS@@{"error":"user not found"}@@ATLAS@@';
    const adapter = laravelTinker({ backDir: "/back", createPhp: () => "x" });
    await expect(adapter.create({ id: "free" })).rejects.toThrow("tinker: user not found");
  });
});
