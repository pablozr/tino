import { pruneLangfuse } from "../src/run/prune-langfuse.ts";

process.exitCode = await pruneLangfuse(process.argv.slice(2), process.env, console.log);
