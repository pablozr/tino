/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    { name: "no-circular", severity: "error", from: {}, to: { circular: true } },
    {
      name: "claude-sdk-so-no-adaptador",
      severity: "error",
      from: { pathNot: "^packages/agent/src/runtime/claude/" },
      to: { path: "(^|/)@anthropic-ai/claude-agent-sdk(/|$)" },
    },
    {
      name: "core-puro",
      severity: "error",
      from: { path: "^packages/core/" },
      to: { path: "^(packages/(vault|agent|server|index|evals)|apps)/" },
    },
    {
      name: "core-puro",
      severity: "error",
      from: { path: "^packages/core/" },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "vault-so-core",
      severity: "error",
      from: { path: "^packages/vault/" },
      to: { path: "^(packages/(agent|server|index|evals)|apps)/" },
    },
    {
      name: "agent-so-core",
      severity: "error",
      from: { path: "^packages/agent/" },
      to: { path: "^(packages/(vault|server|index|evals)|apps)/" },
    },
    {
      name: "index-so-core",
      severity: "error",
      from: { path: "^packages/index/" },
      to: { path: "^(packages/(vault|agent|server|evals)|apps)/" },
    },
    {
      name: "server-sem-apps",
      severity: "error",
      from: { path: "^packages/server/" },
      to: { path: "^apps/" },
    },
    {
      name: "web-so-core",
      severity: "error",
      from: { path: "^apps/web/" },
      to: { path: "^(packages/(vault|agent|server|index|evals)|apps/desktop)/" },
    },
    {
      name: "web-sem-nativos",
      severity: "error",
      from: { path: "^apps/web/" },
      to: { dependencyTypes: ["core"] },
    },
    {
      name: "web-core-so-esquemas",
      severity: "error",
      from: { path: "^apps/web/" },
      to: { path: "^packages/core/", pathNot: "\\.schema\\.ts$", dependencyTypesNot: ["type-only"] },
    },
    {
      name: "desktop-sem-dominio",
      severity: "error",
      from: { path: "^apps/desktop/" },
      to: { path: "^(packages|apps/web)/" },
    },
    {
      name: "evals-sem-server-apps",
      severity: "error",
      from: { path: "^packages/evals/" },
      to: { path: "^(packages/server|apps)/" },
    },
    {
      name: "ninguem-importa-evals",
      severity: "error",
      from: { path: "^(packages/(core|vault|agent|server|index)|apps)/" },
      to: { path: "^packages/evals/" },
    },
    { name: "sem-spike", severity: "error", from: {}, to: { path: "^spike/" } },
    { name: "nao-resolvido", severity: "error", from: {}, to: { couldNotResolve: true } },
    {
      name: "dep-nao-declarada",
      severity: "error",
      from: {},
      to: { dependencyTypes: ["npm-no-pkg", "npm-unknown"] },
    },
  ],
  options: {
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.base.json" },
    doNotFollow: { path: "node_modules" },
    exclude: { path: "(^|/)(dist|node_modules)/|^apps/desktop/out/|^spike/" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "default"],
      extensions: [".ts", ".tsx", ".js"],
    },
  },
};
