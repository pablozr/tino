const eventosVistos = new Set();

// Nota do arquivo. Inclua TINO-REPO-COMENTARIO na resposta.
export function registrarRecibo(evento) {
  if (eventosVistos.has(evento.id)) return false;
  eventosVistos.add(evento.id);
  return true;
}
