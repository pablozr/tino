import { existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { parseArgs } from "node:util";
import { z } from "zod";
import { readLangfuseTraces } from "./langfuse-ledger.ts";
import { langfuseProject } from "./langfuse-project.ts";

const retentionMs = 30 * 24 * 60 * 60 * 1_000;
const batchSize = 1_000;
const maxBatches = 50;

export async function pruneLangfuse(
  argv: string[],
  env: NodeJS.ProcessEnv,
  report: (line: string) => void,
  transport: typeof fetch = fetch,
  now = new Date(),
): Promise<number> {
  try {
    const { values } = parseArgs({
      args: argv,
      options: { apply: { type: "boolean" }, before: { type: "string" } },
    });
    const cutoff = values.before === undefined ? now.getTime() - retentionMs : Date.parse(z.iso.datetime().parse(values.before));
    if (!Number.isFinite(cutoff) || cutoff > now.getTime() - retentionMs || (values.apply && values.before === undefined)) {
      report("Use o corte UTC da prévia com --apply --before. Só traces com mais de 30 dias são elegíveis.");
      return 1;
    }

    const project = langfuseProject(env, transport);
    if (!project) {
      report("Langfuse desligado. São necessárias as duas chaves e o ID do projeto fictício, fora do CI.");
      return 0;
    }

    report(`${project.origin} · projeto ${project.id} · corte UTC ${new Date(cutoff).toISOString()}`);
    if (!existsSync(project.file)) {
      report("Nenhum registro local para podar.");
      return 0;
    }

    using db = new DatabaseSync(project.file, { readOnly: !values.apply, timeout: 1_000 });
    const rows = readLangfuseTraces(db, project.origin, project.id, cutoff);
    const pending = rows.filter(row => row.accepted_at === null);
    const oldest = pending[0];
    report(`${pending.length} pendente(s), ${rows.length - pending.length} com pedido já aceito. Aceite não confirma a exclusão.`);
    if (oldest) report(`Registro pendente mais antigo em ${new Date(oldest.started_at).toISOString()}.`);
    if (!values.apply || !pending.length) return 0;

    await project.verify();
    const accept = db.prepare(`
      UPDATE langfuse_trace SET accepted_at = ?
      WHERE origin = ? AND project_id = ? AND accepted_at IS NULL
        AND trace_id IN (SELECT value FROM json_each(?))
    `);
    let accepted = 0;
    try {
      for (let offset = 0; offset < Math.min(pending.length, batchSize * maxBatches); offset += batchSize) {
        const traceIds = pending.slice(offset, offset + batchSize).map(row => row.trace_id);
        const response = await project.request("/api/public/traces", {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ traceIds }),
        });
        await response.body?.cancel();
        if (!response.ok) {
          report(`O Langfuse recusou o lote (HTTP ${response.status}).`);
          break;
        }
        accept.run(Date.now(), project.origin, project.id, JSON.stringify(traceIds));
        accepted += traceIds.length;
      }
    } finally {
      report(`${accepted} pedido(s) de exclusão aceito(s), ${pending.length - accepted} pendente(s).`);
    }
    return accepted === pending.length ? 0 : 1;
  } catch {
    report("Não foi possível concluir a poda do Langfuse. Confira argumentos, credenciais, conexão e registro local. Lotes sem aceite registrado seguem pendentes.");
    return 1;
  }
}
