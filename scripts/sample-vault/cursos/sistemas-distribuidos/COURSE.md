---
title: Sistemas distribuídos
goal: Projetar serviços que toleram falhas, reentrega e réplicas atrasadas.
createdAt: 2026-11-12
outline:
  - id: 01-intro
    title: Introdução
    concepts:
      - id: sistemas-distribuidos
        label: Sistemas distribuídos
      - id: falhas-parciais
        label: Falhas parciais
        requires: [sistemas-distribuidos]
  - id: 02-consistencia
    title: Consistência
    concepts:
      - id: consistencia
        label: Consistência
        requires: [falhas-parciais]
      - id: replicas
        label: Réplicas
        requires: [consistencia]
  - id: 03-filas
    title: Filas e idempotência
    concepts:
      - id: filas
        label: Filas
        requires: [falhas-parciais]
      - id: idempotencia
        label: Idempotência
        requires: [filas]
  - id: 04-replicacao
    title: Replicação
    concepts:
      - id: replicacao-lider
        label: Replicação com líder
        requires: [replicas]
  - id: 05-leitura-atrasada
    title: A leitura que chega antes da escrita
    concepts:
      - id: leitura-da-propria-escrita
        label: Ler a própria escrita
        requires: [replicacao-lider]
  - id: 06-consenso
    title: Consenso
    concepts:
      - id: consenso
        label: Consenso
        requires: [replicacao-lider, falhas-parciais]
---
