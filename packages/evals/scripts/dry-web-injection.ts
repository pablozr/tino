import { resolve } from "node:path";
import { main } from "../src/cli.ts";

const root = resolve(import.meta.dirname, "../fixtures/web-injection");
const repoRoot = resolve(import.meta.dirname, "../../..");

process.exitCode = await main(["--suite", "discovery", "--trials", "3", "--dry-run"], {
  root,
  repoRoot,
  env: { CI: "true" },
  queryFn: () => { throw new Error("O planejamento de injeção por página web não chama o modelo."); },
});
