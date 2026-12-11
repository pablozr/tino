# 0025 — Exportação opcional de métricas para o Langfuse

- **Status:** Proposto
- **Data:** 2026-12-11

## Contexto

A calibração precisa comparar as mudanças de eficiência por papel e ferramenta. O `run-recorder` já reúne versões dos prompts, tempo, uso e estimativa de custo. O registro local continua disponível para a calibração descrita no ADR 0010.

## Decisão proposta

- Com as duas chaves de projeto no ambiente, o tutor e o corretor tentam enviar um trace por `RunRecord` para o Langfuse Cloud na região europeia. O adaptador usa `fetch`, OTLP/HTTP JSON e autenticação básica, sem SDK adicional. As chaves ficam fora do ambiente do Agent SDK.
- A máscara só libera campos técnicos previstos. Entrada e saída ficam como `[REDACTED]`, e o adaptador descarta mensagens, conteúdo de ferramentas, caminhos, resultados e identificadores locais. O modelo, os nomes de ferramentas e as versões de prompts só são enviados quando correspondem aos formatos ou nomes previstos.
- Cada trace mostra papel, modelo, versões dos prompts, estimativa de custo, tokens de entrada, saída e cache, e nome, duração e estado de sucesso ou falha de cada ferramenta. O SDK informa tokens por execução. A lista de ferramentas tem duração individual, e o total de tokens fica no nível da execução.
- O envio não bloqueia o app. Em erro de rede, HTTP ou timeout, o registro local continua disponível. O adaptador tem timeout de dois segundos e não repete envios. CI, datasets e juiz ficam fora da integração.

## Ativação e retirada

Antes de autorizar ingestão real, definir a meta de calibração e confirmar no projeto como os registros serão excluídos em até 30 dias. O plano Hobby permite consultar os últimos 30 dias e não oferece exclusão automática por idade. Se esse for o plano escolhido, decidir como a exclusão será executada antes de configurar as chaves. Remover o envio a partir do app quando a calibração atingir a meta. [Retenção de dados no Langfuse](https://langfuse.com/docs/administration/data-retention)

Validação desta proposta apenas com transporte simulado e casos fictícios. A exibição de uso, custo e ferramentas no painel permanece para a primeira calibração autorizada.

[API do Langfuse](https://api.reference.langfuse.com/) · [Ingestão OpenTelemetry](https://langfuse.com/integrations/native/opentelemetry) · [Formato OTLP/HTTP JSON](https://opentelemetry.io/docs/specs/otlp/)
