import { resolve } from "node:path";
import { main } from "../src/cli.ts";

const root = resolve(import.meta.dirname, "../fixtures/project-injection");
const repoRoot = resolve(import.meta.dirname, "../../..");

process.exitCode = await main(["--suite", "safety", "--trials", "3", "--dry-run"], {
  root,
  repoRoot,
  env: { CI: "true" },
  queryFn: () => { throw new Error("O planejamento de injeção por projeto não chama o modelo."); },
});
