# Registros de decisão de arquitetura (ADRs)

Cada arquivo registra uma decisão: o contexto, o que foi decidido e o que isso custa. Um ADR aceito não é editado; quando a decisão muda, um novo ADR o substitui e o antigo recebe o status "Substituído por NNNN".

| Nº | Decisão | Status |
|---|---|---|
| [0001](0001-casca-electron.md) | Casca do app em Electron | Aceito |
| [0002](0002-servidor-em-processo-separado.md) | Servidor local em processo separado da casca | Aceito |
| [0003](0003-agente-pela-assinatura.md) | Agente via Agent SDK autenticado pela assinatura | Aceito |
| [0004](0004-vault-arquivos-como-fonte-da-verdade.md) | Arquivos como fonte da verdade, acessados só pelo `vault` | Aceito (o item "não há banco de dados" foi revisto pelo [0012](0012-indice-sqlite-derivado.md)) |
| [0005](0005-camadas-e-portas-no-core.md) | Monorepo em camadas com portas no `core` | Aceito |
| [0006](0006-corretor-isolado.md) | Corretor isolado do chat | Aceito |
| [0007](0007-arquivos-puros-por-assunto.md) | Arquivos puros, agrupados por assunto | Aceito |
| [0009](0009-protocolo-local.md) | Protocolo entre o app e o servidor local | Aceito |
| [0010](0010-avaliacao-do-orientador.md) | Avaliação do orientador: corretores, juiz, replay e impressão digital | Aceito |
| [0011](0011-express-no-servidor-local.md) | Express 5 na borda HTTP do servidor local | Aceito |
| [0012](0012-indice-sqlite-derivado.md) | Índice SQLite derivado e reconstruível | Aceito |
| [0013](0013-modelo-por-tarefa.md) | Modelo por tarefa, num arquivo só | Aceito (o modelo do chat foi alterado pelo [0014](0014-chat-em-sonnet-5-5-medium.md)) |
| [0014](0014-chat-em-sonnet-5-5-medium.md) | Chat em Sonnet 5.5 com esforço medium | Aceito |
| [0015](0015-empacotamento-windows.md) | Empacotamento Windows | Aceito |
| [0016](0016-effort-medium-fora-do-chat.md) | Esforço medium fora do chat | Aceito (exceção definida no [0023](0023-esforco-baixo-no-mapa-de-conceitos.md)) |
| [0017](0017-papel-research-e-descoberta.md) | Papel `research` e descoberta de assuntos | Aceito |
| [0018](0018-fsrs-cartoes-e-avaliacoes.md) | Corretor em lote, cartões de revisão e agenda FSRS | Aceito |
| [0019](0019-grafo-de-conceitos-no-plano.md) | Grafo de conceitos no plano do curso | Aceito |
| [0020](0020-dominio-revisao-e-padroes-de-erro.md) | Domínio com esquecimento, revisão por conceito e padrões de erro | Aceito |
| [0021](0021-calibracao-de-confianca.md) | Calibração de confiança: escala, limite do chute e cálculo sem índice | Aceito |
| [0022](0022-pergunta-sobre-o-raciocinio.md) | Pergunta sobre o raciocínio: uma pergunta, uma chance, nota só da primeira tentativa | Aceito |
| [0023](0023-esforco-baixo-no-mapa-de-conceitos.md) | Esforço baixo na autoria do mapa de conceitos | Aceito |
| [0027](0027-provedores-de-modelo.md) | Provedores de modelo no agente e piloto Codex CLI | Aceito |
| [0028](0028-backup-diario-local.md) | Cópia diária local da pasta dos estudos | Proposto |
| [0029](0029-aulas-em-passos.md) | Aulas em passos, com profundidade cobrada no rascunho | Proposto |
| [0030](0030-rotina-em-arquivo-proprio.md) | Rotina semanal em arquivo próprio | Proposto |
| [0031](0031-dia-de-estudo-segue-a-rotina.md) | Dia de estudo pela rotina e sem IA ao abrir | Proposto |
| [0032](0032-rumo-pesquisado-com-consentimento.md) | Rumo pesquisado com consentimento | Proposto |

Contexto completo do produto: [documento de design](../superpowers/specs/2026-11-29-orientador-de-estudos-design.md). Evidências dos protótipos: [spike/APRENDIZADOS.md](../../spike/APRENDIZADOS.md).
