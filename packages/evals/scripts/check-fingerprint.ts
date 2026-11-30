import { main } from "../src/fingerprint/check-fingerprint.ts";

process.exitCode = await main(process.argv.slice(2));
