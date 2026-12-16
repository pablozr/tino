import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, truncateSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expect, it, onTestFinished, vi } from "vitest";
import { rendererFailure } from "./renderer-failure";

function setup(response: number) {
  const dir = mkdtempSync(join(tmpdir(), "tino-tela-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
  const deps = {
    logFile: join(dir, "server.log"),
    languageFile: join(dir, "language.json"),
    stopped: vi.fn(() => false),
    ask: vi.fn(async () => ({ response })),
    forceCrash: vi.fn(),
    reload: vi.fn(),
    quit: vi.fn(),
  };
  const handler = rendererFailure(deps);
  return { ...deps, fail: handler.fail, responsive: handler.responsive };
}

function holdAnswer(ask: ReturnType<typeof vi.fn>) {
  let answer: (response: number) => void = () => {};
  ask.mockImplementationOnce(() => new Promise<{ response: number }>((resolve) => {
    answer = (response) => resolve({ response });
  }));
  return (response: number) => answer(response);
}

it("registra a queda e recarrega a tela sem encerrar o Tino", async () => {
  const t = setup(0);
  await t.fail("crashed");
  expect(readFileSync(t.logFile, "utf8")).toMatch(/^\S+ renderer crashed\n$/);
  expect(t.ask).toHaveBeenCalledWith(expect.objectContaining({
    message: "A tela do Tino parou de funcionar.", buttons: ["Recarregar", "Fechar"],
  }));
  expect(t.reload).toHaveBeenCalledOnce();
  expect(t.forceCrash).not.toHaveBeenCalled();
  expect(t.quit).not.toHaveBeenCalled();
});

it("registra o travamento e a queda seguinte com um único aviso e encerra ao escolher Fechar", async () => {
  const t = setup(1);
  await Promise.all([t.fail("unresponsive"), t.fail("oom")]);
  expect(readFileSync(t.logFile, "utf8")).toMatch(/renderer unresponsive\n\S+ renderer oom\n$/);
  expect(t.ask).toHaveBeenCalledOnce();
  expect(t.ask).toHaveBeenCalledWith(expect.objectContaining({ message: "A tela do Tino não está respondendo." }));
  expect(t.quit).toHaveBeenCalledOnce();
  expect(t.forceCrash).not.toHaveBeenCalled();
  expect(t.reload).not.toHaveBeenCalled();
});

it("em inglês, traduz o aviso e os botões pelo language.json", async () => {
  const t = setup(0);
  writeFileSync(t.languageFile, JSON.stringify({ language: "en" }));
  await t.fail("crashed");
  expect(t.ask).toHaveBeenCalledWith(expect.objectContaining({
    message: "The Tino screen stopped working.",
    detail: "You can reload the screen or close Tino. Unsaved changes may be lost.",
    buttons: ["Reload", "Close"],
  }));
  expect(t.reload).toHaveBeenCalledOnce();
});

it("usa português se o language.json estiver ausente ou inválido e relê o idioma a cada aviso", async () => {
  const t = setup(0);
  writeFileSync(t.languageFile, "{");
  await t.fail("unresponsive");
  expect(t.ask).toHaveBeenLastCalledWith(expect.objectContaining({ message: "A tela do Tino não está respondendo." }));
  await t.fail("crashed");
  writeFileSync(t.languageFile, JSON.stringify({ language: "en" }));
  await t.fail("crashed");
  expect(t.ask).toHaveBeenLastCalledWith(expect.objectContaining({ message: "The Tino screen stopped working." }));
});

it("libera o próximo aviso se o diálogo falhar", async () => {
  const t = setup(0);
  const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
  onTestFinished(() => { warning.mockRestore(); });
  t.ask.mockRejectedValueOnce(new Error("falha ao abrir"));
  await t.fail("crashed");
  expect(warning).toHaveBeenCalledOnce();
  await t.fail("unresponsive");
  expect(t.ask).toHaveBeenCalledTimes(2);
  expect(t.forceCrash).toHaveBeenCalledOnce();
  expect(t.reload).not.toHaveBeenCalled();
});

it("gira o log de diagnóstico em cinco arquivos de até 1 MB", async () => {
  const t = setup(0);
  const reasons = ["crashed", "oom", "killed", "abnormal-exit", "memory-eviction", "unresponsive"];
  for (const reason of reasons) {
    await t.fail(reason);
    truncateSync(t.logFile, 999_999);
  }
  expect(readdirSync(dirname(t.logFile)).sort()).toEqual(["server.log", "server.log.1", "server.log.2", "server.log.3", "server.log.4"]);
  reasons.slice(-5).reverse().forEach((reason, index) => {
    const path = index === 0 ? t.logFile : `${t.logFile}.${index}`;
    expect(statSync(path).size).toBeLessThanOrEqual(1_000_000);
    expect(readFileSync(path, "utf8").split("\n", 1)[0]).toMatch(new RegExp(` renderer ${reason}$`));
  });
});

it("ignora saída normal e não recarrega se o app encerrou durante o aviso", async () => {
  const t = setup(0);
  await t.fail("clean-exit");
  expect(existsSync(t.logFile)).toBe(false);
  const pending = t.fail("texto privado");
  t.stopped.mockReturnValue(true);
  await pending;
  await t.fail("killed");
  expect(readFileSync(t.logFile, "utf8")).toMatch(/^\S+ renderer abnormal-exit\n$/);
  expect(t.ask).toHaveBeenCalledOnce();
  expect(t.reload).not.toHaveBeenCalled();
  expect(t.quit).not.toHaveBeenCalled();
});

it("em travamento, Recarregar derruba o renderer, ignora só a queda provocada e recarrega depois dela", async () => {
  const t = setup(0);
  await t.fail("unresponsive");
  expect(t.ask).toHaveBeenCalledWith(expect.objectContaining({ message: "A tela do Tino não está respondendo." }));
  expect(t.forceCrash).toHaveBeenCalledOnce();
  expect(t.reload).not.toHaveBeenCalled();
  await t.fail("crashed");
  expect(t.ask).toHaveBeenCalledOnce();
  expect(t.reload).toHaveBeenCalledOnce();
  expect(readFileSync(t.logFile, "utf8")).toMatch(/^\S+ renderer unresponsive\n$/);
  await t.fail("crashed");
  expect(t.ask).toHaveBeenCalledTimes(2);
  expect(t.reload).toHaveBeenCalledTimes(2);
  expect(readFileSync(t.logFile, "utf8")).toMatch(/^\S+ renderer unresponsive\n\S+ renderer crashed\n$/);
});

it("se a página volta a responder com o aviso aberto, Recarregar recarrega sem derrubar o renderer", async () => {
  const t = setup(0);
  const answer = holdAnswer(t.ask);
  const pending = t.fail("unresponsive");
  t.responsive();
  answer(0);
  await pending;
  expect(t.ask).toHaveBeenCalledOnce();
  expect(t.forceCrash).not.toHaveBeenCalled();
  expect(t.reload).toHaveBeenCalledOnce();
  expect(readFileSync(t.logFile, "utf8")).toMatch(/^\S+ renderer unresponsive\n$/);
});

it("se o renderer cai sozinho com o aviso aberto, registra a queda, não abre outro aviso e Recarregar só recarrega", async () => {
  const t = setup(0);
  const answer = holdAnswer(t.ask);
  const pending = t.fail("unresponsive");
  await t.fail("oom");
  expect(t.ask).toHaveBeenCalledOnce();
  expect(readFileSync(t.logFile, "utf8")).toMatch(/renderer unresponsive\n\S+ renderer oom\n$/);
  answer(0);
  await pending;
  expect(t.ask).toHaveBeenCalledOnce();
  expect(t.forceCrash).not.toHaveBeenCalled();
  expect(t.reload).toHaveBeenCalledOnce();
});

it("não recarrega nem registra a queda provocada se a janela fechar ou o app sair durante a recuperação", async () => {
  const t = setup(0);
  await t.fail("unresponsive");
  expect(t.forceCrash).toHaveBeenCalledOnce();
  t.stopped.mockReturnValue(true);
  await t.fail("crashed");
  expect(t.reload).not.toHaveBeenCalled();
  expect(t.ask).toHaveBeenCalledOnce();
  expect(readFileSync(t.logFile, "utf8")).toMatch(/^\S+ renderer unresponsive\n$/);
  t.stopped.mockReturnValue(false);
  await t.fail("oom");
  expect(t.ask).toHaveBeenCalledTimes(2);
  expect(t.reload).toHaveBeenCalledOnce();
  expect(readFileSync(t.logFile, "utf8")).toMatch(/renderer unresponsive\n\S+ renderer oom\n$/);
});
