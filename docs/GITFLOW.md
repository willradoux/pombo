# Gitflow

- main: versões liberadas; preservar LICENSE e histórico do repositório remoto.
- develop: integração do próximo release.
- feature/*: mudanças pequenas, com pull request para develop.
- release/*: estabilização a partir de develop; PR para main, tag e sincronização de volta em develop.
- hotfix/*: correções urgentes a partir de main, devolvidas a main e develop.

Exigir CI / verify nas branches protegidas. Não fazer force push em main ou develop. Commits usam a identidade Git configurada e descrevem o comportamento alterado.

O worktree de entrega é DEVELOP/Pombo-release, branch feature/pombo-architecture. ApiSubmite e Pombo continuam preservados como bases locais anteriores. O histórico publicado parte da main do repositório willradoux/pombo.
