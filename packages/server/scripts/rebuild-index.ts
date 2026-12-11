import { createSqliteIndex } from "@tino/index";
import { createFileVault } from "@tino/vault";
import { loadConfig } from "../src/config/load-config.ts";

const config = loadConfig(process.argv.slice(2), process.env);
if (!config.ok) {
  console.error(`configuração inválida: ${config.error.message}`);
  process.exit(2);
}

const vault = createFileVault({ root: config.value.dataDir, log: console.error });
const index = createSqliteIndex({ file: config.value.indexFile, vaultRoot: config.value.dataDir, source: vault, log: console.error });
const report = await index.rebuild();
index.close();
console.log(`índice reconstruído em ${config.value.indexFile}`);
console.log(JSON.stringify(report));
