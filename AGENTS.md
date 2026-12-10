# AGENTS.md

## Diretrizes gerais

- Seja objetivo, preciso e econômico no consumo de tokens.
- Execute somente o escopo solicitado.
- Utilize a especificação fornecida na conversa atual como fonte de verdade para requisitos, arquitetura e critérios de aceitação.
- Não antecipe fases nem implemente funcionalidades não solicitadas.
- Preserve implementações existentes e funcionais.
- Não tome decisões arquiteturais fora do escopo sem autorização.

## Otimização de contexto

- Leia somente os arquivos necessários para a tarefa atual.
- Consulte somente os arquivos necessários para a tarefa atual, exceto na inicialização do projeto ou quando solicitado.
- Priorize buscas direcionadas em vez de varreduras completas do repositório.
- Não releia arquivos já analisados, salvo quando houver alterações relevantes.
- Não carregue arquivos extensos integralmente quando uma leitura parcial for suficiente.
- Não inspecione `node_modules`, `.git`, `dist`, `out`, `build`, logs extensos, binários ou modelos de IA, salvo necessidade explícita.
- Reaproveite informações já disponíveis no contexto.
- Não repita análises, planejamentos ou verificações sem justificativa técnica.

## Implementação

- Prefira alterações pontuais e incrementais.
- Não reescreva arquivos inteiros quando alterações localizadas forem suficientes.
- Reutilize componentes, serviços, funções e dependências existentes.
- Evite abstrações prematuras, complexidade desnecessária e código redundante.
- Não instale dependências adicionais sem necessidade comprovada.
- Não gere documentação não solicitada.
- Não crie arquivos auxiliares temporários desnecessários.
- Não realize refatorações fora do escopo.

## Execução de ferramentas

- Utilize comandos direcionados e de saída reduzida.
- Agrupe operações relacionadas quando isso reduzir chamadas sem prejudicar a segurança.
- Evite executar repetidamente comandos que já produziram resultados válidos.
- Limite a saída de logs ao conteúdo relevante para diagnóstico.
- Não execute ciclos repetitivos de tentativa e erro.
- Investigue a causa raiz antes de repetir uma operação que falhou.
- Utilize pesquisas externas somente quando necessárias para resolver dúvidas técnicas relevantes.

## Validação

- Priorize testes relacionados aos arquivos e funcionalidades modificados.
- Execute verificações completas quando exigidas pelos critérios da fase ou quando houver impacto transversal.
- Não repita builds, lint ou testes bem-sucedidos sem alterações posteriores que justifiquem nova execução.
- Não simule resultados.
- Não omita erros para reduzir consumo de tokens.
- Não comprometa segurança, estabilidade ou integridade de dados em favor da economia de contexto.

## Comunicação

- Responda em português do Brasil.
- Não repita a solicitação do usuário.
- Não apresente explicações introdutórias desnecessárias.
- Não reproduza código que já foi escrito nos arquivos do projeto.
- Não descreva detalhadamente operações triviais.
- Apresente atualizações intermediárias curtas e relevantes.
- Solicite esclarecimentos somente diante de ambiguidades que impeçam a implementação correta.
- Não sugira funcionalidades adicionais espontaneamente.

## Relatório final

Ao concluir uma tarefa, utilize preferencialmente:

- **Implementado:** resumo objetivo das alterações.
- **Arquivos:** principais arquivos modificados.
- **Validação:** testes executados e respectivos resultados.
- **Pendências:** somente quando existirem.
- **Próxima etapa:** somente quando prevista no escopo.

Não reproduza diffs, código completo, logs extensos ou conteúdo de documentação, salvo solicitação expressa.

## Controle de escopo

- Execute uma fase por vez.
- Não inicie a fase seguinte automaticamente.
- Não realize commits ou push sem autorização.
- Não altere funcionalidades validadas sem necessidade.
- Considere a tarefa concluída assim que seus critérios de aceitação forem atendidos.
- Não prolongue a execução buscando melhorias não solicitadas.

## Prioridade

A economia de tokens é uma diretriz operacional, não uma justificativa para produzir código incompleto, inseguro ou incorreto.

Priorize, nesta ordem:

1. Correção e segurança.
2. Atendimento ao escopo.
3. Preservação das funcionalidades existentes.
4. Eficiência de execução.
5. Economia de tokens.
