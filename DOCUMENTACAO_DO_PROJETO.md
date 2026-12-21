# PIW Sorteios — documentação de continuidade do projeto

> Leia este documento antes de alterar o código. Ele registra o objetivo, as decisões, as regras de negócio, o estado real da implementação e o caminho planejado. Foi escrito para que outro desenvolvedor ou uma nova conversa com ChatGPT consiga continuar o trabalho sem depender do histórico da conversa original.

**Projeto:** PIW Sorteios  
**Repositório:** https://github.com/erikshxdev/PIW-Sorteios  
**Idioma da aplicação:** Português do Brasil  
**Público inicial:** um streamer amigo do proprietário, com aproximadamente até 100 participantes por sorteio  
**Jogo de referência:** Poke Idle World  
**Versão da interface:** 0.2.0 — protótipo visual e regras locais

---

## 1. Objetivo do produto

Criar uma ferramenta local, simples e intuitiva para administrar sorteios durante transmissões de Twitch relacionadas ao Poke Idle World.

O organizador deve conseguir acompanhar participantes, identificar inscritos SUB, atribuir chances ponderadas, configurar rodadas e prêmios, executar sorteios com animação, dar ao ganhador 20 segundos para responder no chat, aplicar bloqueios temporários e manter o histórico diário e geral.

O escopo inicial é um canal e um organizador. Não construir agora uma plataforma multi-streamer ou SaaS.

## 2. Direção visual e experiência

A interface deve ser objetiva e priorizar:
1. Configuração do prêmio e das regras da próxima rodada.
2. Lista de participantes.
3. Botão de sortear.
4. Animação e anúncio do ganhador.
5. Pessoas em pausa e respectiva rodada de retorno.

O histórico fica em uma página separada. Evitar mostrar métricas, configurações, painéis e textos que não ajudem a executar o sorteio atual.

O visual atual usa tema escuro, verde para ações positivas, dourado para SUBs e bloqueios e layout adaptável a desktop e telas menores.

## 3. Prêmios e regras de negócio

### 3.1 Tipos de prêmio

- **KK:** dinheiro do jogo. Exemplo: 15 KK representa 15 milhões de dinheiro do jogo.
- **DD:** diamantes do jogo, adquiridos via dinheiro real. Manter o total de DD separado de KK.
- **Pokémon:** prêmio não numérico com nome/descrição, por exemplo 1x Gengar.
- **Item:** qualquer outro prêmio não numérico, por exemplo 1x Papel.

Não somar KK e DD em um total genérico: são unidades diferentes. Pokémon e itens também não entram na soma de moedas; devem aparecer na contagem e no histórico.

O valor numérico digitado pelo organizador pode ter casas decimais. Validar que seja maior que zero.

### 3.2 Participantes e chances

- A identificação permanente do participante na Twitch deve usar o ID estável do usuário, não somente o nome exibido.
- Participante normal tem peso x1.
- SUB pode ter peso configurável de x1 a x10.
- Peso representa chances relativas no sorteio. Exemplo: uma pessoa normal e uma SUB x5 geram seis tickets virtuais no total.
- O participante deve aparecer uma única vez na lista. O peso não deve gerar linhas duplicadas.
- Pode haver rodada exclusiva para SUB. Nessa rodada, participantes normais não são elegíveis.
- A futura integração deve atualizar/verificar o status SUB conforme a informação de chat disponível. Não assumir que um status antigo permanece verdadeiro indefinidamente.

### 3.3 Administração da lista

- Limpar participantes remove apenas inscrições atuais. Nunca apagar o histórico de ganhadores nem prêmios já concedidos.
- Remover individualmente alguém da lista não apaga seu histórico.
- Adição manual deve ser possível. Até existir verificação Twitch, participantes adicionados manualmente são considerados normais por padrão.
- A lista mostra uma marca SUB ao lado dos inscritos.
- O organizador pode liberar manualmente uma pessoa da lista de bloqueio.
- Restaurar demonstração repõe dados fictícios de teste; não confundir com a limpeza normal.

### 3.4 Bloqueio após ganhar

O organizador escolhe zero ou mais rodadas de bloqueio para cada sorteio.

Regra: se uma pessoa ganha na rodada N e o bloqueio é K rodadas, fica fora das próximas K rodadas e retorna na rodada N + K + 1.

Exemplo: ganha na rodada 1 com bloqueio de 3 rodadas:
- não participa das rodadas 2, 3 e 4;
- volta na rodada 5.

A tela mostra a rodada exata de retorno. O organizador pode liberar o participante antecipadamente.

Aplicar o bloqueio somente quando o prêmio for confirmado/entregue. Um resultado sem resposta não deve gerar bloqueio de ganhador.

### 3.5 Animação, confirmação e prazo de 20 segundos

Fluxo pretendido:
1. Organizador clica em Sortear ganhador.
2. A tela mostra nomes passando rapidamente em uma animação.
3. O resultado final aparece em destaque.
4. Inicia um prazo de 20 segundos para o ganhador escrever no chat.
5. Na integração real, a confirmação ocorre quando uma mensagem do mesmo usuário é recebida dentro do prazo.
6. Se responder, salvar o ganhador, o prêmio e o bloqueio configurado.
7. Se não responder, não conceder prêmio nem aplicar bloqueio. Excluir o participante somente do restante da rodada atual e oferecer outro sorteio.

Uma tentativa sem resposta não deve avançar o número da rodada. A próxima pessoa é sorteada na mesma rodada, sem repetir alguém que já expirou nessa rodada. Quando alguém confirma e a rodada termina, limpar as exclusões temporárias para a rodada seguinte.

**Estado atual:** o chat ainda não está conectado. A interface oferece botões de demonstração para simular resposta e ausência de resposta. Eles servem somente para testar o fluxo. Os 20 segundos também contam automaticamente; se zerarem, o estado muda para prazo encerrado. Não afirmar que a confirmação real do chat já funciona.

## 4. Correção de sorteio

O organizador pode desfazer a última rodada caso haja erro técnico.

A operação deve:
- remover o último registro de ganhador e o prêmio correspondente dos acumulados;
- restaurar o número da próxima rodada;
- retirar o bloqueio causado por essa rodada;
- preservar resultados anteriores;
- idealmente registrar uma auditoria do cancelamento em vez de apagar fisicamente o histórico em uma versão com banco de dados.

Na versão de protótipo, Desfazer última rodada remove o último resultado local e restaura o bloqueio anterior da mesma pessoa quando esse registro está disponível. Ao implementar SQLite, preferir status de cancelado/anulado e registro de auditoria.

## 5. Histórico e acumulados

Devem existir:
- histórico do dia atual, selecionado por padrão;
- seletor de data para consultar dias anteriores;
- histórico geral de todas as rodadas;
- acumulado de cada participante;
- totais distribuídos por tipo de prêmio.

Cada resultado deve guardar, no mínimo:
- número da rodada;
- participante e ID estável;
- condição SUB observada;
- peso/chances usados;
- configuração de elegibilidade (todos ou somente SUB);
- prêmio, categoria, valor e descrição;
- data e horário;
- quantidade de rodadas de bloqueio;
- rodada prevista para retorno;
- estado do resultado (confirmado, sem resposta, anulado);
- identificador da tentativa de sorteio.

Guardar snapshot das regras utilizadas em cada rodada. Alterações posteriores em configurações não podem modificar resultados antigos.

## 6. Estado real da implementação

### Já implementado na interface atual (protótipo)

- React + TypeScript + Vite.
- Tema escuro simplificado com duas áreas: Sorteio e Histórico.
- 50 participantes fictícios para teste, incluindo 17 marcados como SUB.
- Busca de participantes e filtro de pessoas em pausa.
- Marca visual SUB.
- Remoção individual e limpeza da lista atual, com confirmação.
- Adição manual de participante normal.
- Configuração de prêmio KK, DD, Pokémon e item.
- Valor numérico decimal para KK/DD.
- Peso SUB x1 a x10.
- Rodada exclusiva de SUB.
- Bloqueio por quantidade de rodadas, com retorno calculado.
- Liberação manual de pessoa bloqueada.
- Sorteio ponderado.
- Animação de nomes por aproximadamente 2,8 segundos.
- Destaque do nome sorteado.
- Contagem regressiva de 20 segundos.
- Simulação manual da resposta do chat.
- Simulação de ausência de resposta e exclusão da pessoa da rodada atual.
- Histórico diário e geral.
- Acumulado de KK, DD, Pokémon e itens.
- Desfazer o último sorteio.
- Salvamento do protótipo em localStorage.

### Ainda NÃO implementado

- Conexão com Twitch.
- Leitura real do chat.
- Identificação SUB real.
- Confirmação automática de resposta pelo chat.
- Persistência em banco SQLite.
- Backups e restauração do banco.
- Tela pública/overlay de OBS.
- Testes automatizados de regras de sorteio.
- Auditoria persistente de anulações.

**Importante:** localStorage é somente persistência temporária de demonstração no navegador. Ainda não é o banco definitivo. Não entregar a aplicação para uso real prolongado antes de implementar SQLite e testar recuperação e backup.

## 7. Twitch: decisão e questão em aberto

O proprietário quer, inicialmente, testar a interface e as regras sem autenticação, conta adicional ou bot no chat. Não introduzir bot, token OAuth ou conta de streamer sem discutir e receber autorização explícita.

A leitura real do chat está intencionalmente fora do protótipo atual. Mais tarde, pesquisar uma abordagem técnica permitida, estável e compatível com os termos e documentação atuais da Twitch.

Não prometer que um link público de chat permite leitura anônima oficial. Tratar leitura sem autenticação como uma hipótese não comprovada e verificar as opções antes de implementar.

Projetar a integração futura por meio de um adaptador/serviço isolado, para que as regras de sorteio não dependam diretamente de Twitch. O adaptador deverá emitir eventos normalizados, por exemplo:
- mensagem recebida;
- ID estável do usuário;
- nome de exibição;
- status SUB observado;
- horário da mensagem.

A regra dos 20 segundos deve comparar o ID Twitch estável do ganhador com o autor da mensagem. Não aceitar confirmação de outra pessoa com nome parecido.

## 8. Arquitetura planejada

### Protótipo atual
- Frontend: React + TypeScript + Vite.
- Ícones: lucide-react.
- Persistência de teste: localStorage.
- Sem backend, sem banco e sem conexão Twitch.

### Arquitetura alvo local-first
- Interface web React/Vite.
- Backend local Node.js, capaz de manter serviços permanentes.
- SQLite como banco local em arquivo.
- Módulo isolado para Twitch, somente quando a abordagem técnica for definida.
- Uma máquina executa a aplicação durante a transmissão; banco e histórico ficam nessa máquina.

O objetivo é que o streamer receba o projeto, instale dependências e execute localmente sem pagar por hospedagem ou serviço de banco remoto. SQLite não exige mensalidade. Fazer backups regulares e documentar o arquivo do banco.

### Modelo de dados futuro (sugestão)

- events: eventos/sessões de sorteio.
- rounds: número, tipo de prêmio, valor/descrição, peso SUB, regra somente SUB, bloqueio e snapshot das configurações.
- participants: ID Twitch estável, nome mais recente, status SUB observado e datas.
- round_entries: participantes elegíveis em cada rodada, peso aplicado e origem da inscrição.
- draw_attempts: tentativas, ganhador candidato e prazo de resposta.
- winners ou resultado de rodada: prêmio concedido, estado de confirmação, horário e dados do ganhador.
- cooldowns: rodada em que o bloqueio começa e rodada de retorno, com possibilidade de liberação manual.
- audit_log: remoções, limpezas, desbloqueios e anulações manuais.

Preferir integridade referencial e transações para que salvar ganhador, conceder prêmio no histórico e aplicar bloqueio aconteçam juntos ou não aconteçam.

## 9. Tecnologias e execução

Tecnologias atuais:
- Node.js 24 ou superior (versão previamente informada pelo proprietário: 24.19.0).
- npm.
- Git.
- Visual Studio Code.
- React 19.
- TypeScript 6.
- Vite 8.
- lucide-react.

Comandos de execução na raiz do projeto:

    npm install
    npm run dev

O Vite deve mostrar um endereço local, normalmente http://127.0.0.1:5173.

Verificação de compilação:

    npm run build

Pré-visualização do build:

    npm run preview

Atualizar a cópia local depois de uma alteração publicada no GitHub:

    git pull origin main

O script build executa tsc --noEmit e vite build. Executar após cada mudança significativa. Se mudar dependências, executar npm install.

## 10. Estrutura atual do repositório

- src/App.tsx: interface, estado local, regras demonstrativas e sorteio.
- src/styles.css: aparência responsiva.
- src/main.tsx: entrada React.
- src/vite-env.d.ts: tipos do Vite.
- index.html: documento inicial.
- vite.config.ts: configuração Vite.
- tsconfig.json: configuração TypeScript.
- package.json: dependências e scripts.
- .gitignore: ignora dependências, builds, arquivos de ambiente e bases SQLite.
- README.md: início rápido.
- DOCUMENTACAO_DO_PROJETO.md: este documento de continuidade.

## 11. Plano de desenvolvimento recomendado

1. Refinar e validar visualmente a interface compacta, a animação, os 20 segundos e o fluxo de ausência de resposta.
2. Corrigir todos os erros de TypeScript/build e criar testes para regras críticas.
3. Implementar backend Node.js + SQLite, migrações e backup.
4. Migrar o estado de demonstração do localStorage para o banco, mantendo modo de demonstração opcional.
5. Testar dezenas de rodadas, vários prêmios, bloqueios, liberação manual, remoção e anulação.
6. Investigar opções de leitura do chat Twitch compatíveis com a preferência do proprietário; não introduzir autenticação/bot sem aprovação.
7. Implementar integração real, detecção SUB e confirmação de resposta dentro dos 20 segundos.
8. Criar overlay opcional para OBS e documentação de instalação para o streamer.

## 12. Instruções para quem for continuar com ChatGPT

Ao iniciar uma nova conversa, anexe ou peça para ler este arquivo e o código atual. Depois:

1. Confirmar o estado real do repositório e ler package.json, src/App.tsx e src/styles.css antes de alterar.
2. Distinguir claramente recursos existentes de itens planejados. Não afirmar que Twitch, SQLite ou confirmação real já funcionam.
3. Preservar todas as regras de negócio deste documento.
4. Priorizar mudanças pequenas e verificáveis. Evitar redesenhar o painel para uma tela cheia de métricas.
5. Não apagar histórico ao limpar participantes.
6. Não bloquear ganhadores sem confirmação do prêmio.
7. Em caso de ausência, não registrar prêmio nem bloquear; sortear outra pessoa na mesma rodada sem repetir quem expirou.
8. Quando publicar alterações no GitHub, informar commit/arquivos e fornecer os comandos exatos para atualizar o VS Code (git pull origin main) e executar/testar.
9. Não colocar segredos, tokens, senhas, dados de autenticação nem banco de dados pessoal no repositório.
10. Não realizar conexão Twitch ou criar/autorizar uma conta/bot sem decisão explícita do proprietário.

---

**Próximo passo:** validar a interface 0.2.0 no computador do proprietário, corrigir erros observados e então construir a persistência SQLite local.