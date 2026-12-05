import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openIndexDatabase } from "../schema/open-database.ts";
import { readConceptPrerequisites } from "./concept-prerequisites.ts";

let db: DatabaseSync;

beforeEach(() => {
  db = openIndexDatabase(":memory:", "vault");
  const insert = db.prepare("INSERT INTO concept_requires (course_id, concept_id, label, requires_id, requires_label) VALUES (?, ?, ?, ?, ?)");
  insert.run("sistemas", "entrega", "Entrega", "fila", "Fila");
  insert.run("sistemas", "entrega", "Entrega", "ack", "Confirmação");
  // Outro curso reaproveita "entrega" e declara "fila" como nó próprio, com outro rótulo.
  insert.run("mensageria", "entrega", "Entrega", "fila", "fila");
  insert.run("mensageria", "fila", "Fila de mensagens", "canal", "Canal");
});

afterEach(() => db.close());

describe("readConceptPrerequisites", () => {
  it("une as dependências diretas dos cursos, sem repetir a aresta", () => {
    expect(readConceptPrerequisites(db, ["entrega"]).map((p) => p.requiresId)).toEqual(["ack", "fila"]);
  });

  it("o rótulo do requisito vem do curso que declara o conceito", () => {
    expect(readConceptPrerequisites(db, ["entrega"])).toContainEqual({ conceptId: "entrega", requiresId: "fila", requiresLabel: "Fila de mensagens" });
  });

  it("sem declaração em curso nenhum, usa o rótulo gravado na aresta", () => {
    expect(readConceptPrerequisites(db, ["entrega"])).toContainEqual({ conceptId: "entrega", requiresId: "ack", requiresLabel: "Confirmação" });
  });

  it("lista vazia ou conceito sem arestas devolve vazio", () => {
    expect(readConceptPrerequisites(db, [])).toEqual([]);
    expect(readConceptPrerequisites(db, ["canal"])).toEqual([]);
  });
});
