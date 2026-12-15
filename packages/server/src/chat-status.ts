import type { Language } from "@tino/core";

const writingLesson = /^Escrevendo a aula (.+)\. Isso leva de 30 segundos a 2 minutos\.$/;
const buildingCourse = "Montando o curso. Isso leva de 30 segundos a 2 minutos.";
const researching = "Pesquisando. Isso leva de 1 a 4 minutos.";

/**
 * Traduz só o status ao vivo enviado pela IA para a resposta do chat. O agente continua emitindo o texto canônico
 * em português; o arquivo da conversa não guarda status.
 */
export function localizeChatStatus(text: string, language: Language): string {
  if (language === "pt") return text;
  const lesson = writingLesson.exec(text);
  if (lesson?.[1]) return `Writing the lesson ${lesson[1]}. This takes 30 seconds to 2 minutes.`;
  if (text === buildingCourse) return "Building the course. This takes 30 seconds to 2 minutes.";
  if (text === researching) return "Researching. This takes 1 to 4 minutes.";
  return text;
}
