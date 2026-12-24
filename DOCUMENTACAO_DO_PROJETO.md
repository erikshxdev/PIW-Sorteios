# PIW Sorteios — documentação de continuidade

**Projeto:** PIW Sorteios  
**Repositório:** https://github.com/erikshxdev/PIW-Sorteios  
**Versão da interface:** 0.4.0  
**Idioma:** Português do Brasil  
**Objetivo:** ferramenta local para organizar sorteios de Poke Idle World durante transmissões.

Leia este documento e o código atual antes de fazer alterações. Diferencie recursos implementados de itens que ainda precisam de teste. Não afirmar que o projeto já está pronto para produção: o banco SQLite, o backup e os testes reais da integração ainda estão pendentes.

---

## 1. Objetivo e experiência

O painel deve ser simples e organizado para desktop, com três áreas principais:

1. **Prêmio e regras:** configuração do prêmio, chances SUB, regra somente SUB, duração da roleta e bloqueio.
2. **Lista de inscritos:** participantes ativos, busca, remoção individual, limpeza e adição manual.
3. **Ganhadores em pausa:** pessoas temporariamente bloqueadas, sorteio de retorno e liberação manual.

O número atual é chamado de **Sorteio #01**, **Sorteio #02** etc. Não usar “Rodada” nos textos visíveis.

O histórico fica em página separada. Totais de KK, DD, Pokémon e itens só aparecem quando houver distribuição naquela categoria.

Visual: tema escuro, verde para ações positivas, dourado para SUB/bloqueios, tipografia legível e colunas compactas. Evitar métricas redundantes.

---

## 2. Prêmios

Categorias aceitas:

- **KK:** moeda do jogo. Exemplo: 15 KK representa 15 milhões.
- **DD:** diamantes. Manter separado de KK.
- **Pokémon:** prêmio não monetário com nome.
- **Item:** qualquer outro item com nome.

KK e DD são valores decimais positivos e nunca devem ser somados entre si. Pokémon e itens são contagens separadas.

Cada sorteio registra um snapshot do prêmio configurado. Alterar as configurações não pode modificar resultados antigos.

---

## 3. Participantes, inscrições e chances

- A identidade persistente de uma pessoa Twitch é seu **user ID estável**, nunca apenas o nome de exibição.
- Participante normal tem peso x1.
- SUB tem peso configurável x1 a x10; padrão atual x2.
- Peso x2 significa duas chances relativas para aquela conta, mas a pessoa aparece apenas uma vez na lista.
- Pode-se configurar um sorteio exclusivo para SUBs.
- O status SUB é observado pelas badges recebidas nas mensagens EventSub; o código verifica `subscriber` e `founder`.
- A lista real começa vazia. Players fictícios existem somente no modo de teste e nunca são gravados no roster real. Não existem ganhadores pré-carregados.
- Adição manual continua disponível. Se uma conta manual entrar depois pelo chat usando o mesmo nome de exibição, o app tenta associá-la ao ID Twitch. Antes dessa associação, a inscrição manual não tem ID Twitch para confirmação automática.
- Limpar a lista remove inscrições atuais, não o histórico. Remover individualmente uma pessoa também não deve apagar seu histórico.

### Inscrição pelo chat

Configurações:
- Link do chat Twitch (por exemplo `https://www.twitch.tv/popout/canal/chat`); o app extrai o nome do canal.
- O Client ID público da aplicação Public é fixado internamente em `src/twitch.ts`; não existe campo para digitá-lo na interface.
- Cada usuário autoriza a própria conta Twitch; o app não exige nem fixa a conta `devxtst`.
- Palavra-chave, padrão `!sorteio`.
- Opção **Aceitar qualquer mensagem no chat**.

Com palavra-chave:
- A mensagem inteira precisa ser igual à palavra configurada.
- A comparação não diferencia maiúsculas de minúsculas.
- Espaços no início/fim são removidos.

Com qualquer mensagem:
- Qualquer mensagem de texto não vazia inscreve a pessoa.
- Eventos de sistema e mensagens anônimas sem ID de usuário não entram.

A inscrição é única por ID Twitch. Mensagens posteriores atualizam o nome de exibição e o status SUB sem criar uma inscrição adicional.

---

## 4. Twitch: implementação atual

A integração está separada em `src/twitch.ts` e usa **OAuth Authorization Code com PKCE** e **Twitch EventSub WebSocket**.

### Configuração da aplicação Twitch

A aplicação Public e seu Client ID já estão configurados no código do projeto. O Client ID é público e está definido em `src/twitch.ts`; ele não é exibido como campo na interface. O fluxo usa PKCE e não utiliza Client Secret.

Para desenvolvimento local, registrar `http://localhost:5173/` em OAuth Redirect URLs. Para a implantação, adicionar também a URL HTTPS exata fornecida pela Vercel, por exemplo `https://seu-projeto.vercel.app/`. É necessário abrir o painel pelo mesmo domínio/porta/caminho cadastrado como Redirect URL.

Cada streamer ou organizador autoriza a própria conta Twitch. O login retornado é exibido no painel, mas não há uma conta fixa exigida. O token é validado após a autorização e de hora em hora.

### Escopo e leitura

O app pede somente o escopo `user:read:chat`, para ler mensagens. Não pede `chat:edit` nem permissão para enviar mensagens.

Fluxo atual:
1. Extrair o login do canal a partir do link popout.
2. Iniciar OAuth PKCE e receber a autorização.
3. Validar o token em `https://id.twitch.tv/oauth2/validate`.
4. Consultar o ID estável do canal usando Helix `GET /helix/users?login=...`.
5. Abrir WebSocket em `wss://eventsub.wss.twitch.tv/ws`.
6. Ao receber `session_welcome`, criar a assinatura EventSub `channel.chat.message` com transporte WebSocket e o ID da sessão.
7. A condição usa `broadcaster_user_id` do canal e `user_id` da conta que autorizou. Conforme a documentação Twitch, o user ID da condição precisa corresponder ao user ID do token.
8. Processar notificações `channel.chat.message`: `chatter_user_id`, `chatter_user_name`, `message.text` e `badges`.
9. Usar o ID Twitch para deduplicar participantes e confirmar o ganhador.
10. Validar o token periodicamente; token inválido encerra o socket e requer nova autorização.

A conta que autorizou o app precisa conseguir entrar no chat do canal. Para uso por terceiros, cada streamer conecta a própria conta (ou uma conta que já possa participar daquele chat). O app pede somente leitura e não envia mensagens.

### Link popout

O link exemplo é aceito:

`https://www.twitch.tv/popout/lokiivlr/chat`

O link serve para identificar o canal e oferecer abertura do chat em outra aba. O app não tenta ler o conteúdo interno de um iframe/popout: o navegador impede acesso ao DOM de outra origem. As mensagens chegam pelo EventSub oficial.

### Limitações Twitch

- O fluxo de código foi implementado, mas ainda precisa de teste ponta a ponta com Client ID e canal reais.
- O token fica somente em memória, não é gravado em localStorage. Ao atualizar/reabrir o app, precisa autorizar novamente.
- A conexão EventSub apresenta estado de conexão e encerra se houver revogação/erro. A reconexão automática após queda ou `session_reconnect` ainda não foi implementada; o usuário precisa clicar em reconectar.
- Não considerar a integração validada antes de testar inscrição por palavra-chave, qualquer mensagem, condição SUB, e resposta do mesmo ganhador dentro dos 20 segundos.

---

## 5. Roleta, duração e confirmação

Duração padrão atual: 10 segundos.

Seis opções fixas:
- 10, 20, 30, 40, 50 e 60 segundos.

A sétima opção é **Personalizado**. O campo manual aceita segundos inteiros de 1 a 3600; exemplo: 120 segundos.

A animação:
- começa com trocas de nomes rápidas;
- cresce progressivamente o intervalo entre nomes;
- desacelera bastante no final;
- usa a duração configurada como limite final, sem encerrar cedo nem prolongar a animação.

Depois da roleta, o ganhador tem 20 segundos para responder. A confirmação compara o user ID da mensagem com o ID Twitch do ganhador. Não confirmar pelo nome de exibição.

Se confirmar:
- registrar ganhador e prêmio;
- aplicar o bloqueio configurado;
- avançar o número do sorteio;
- limpar exclusões da tentativa atual.

Se não responder:
- não registrar prêmio;
- não aplicar bloqueio;
- excluir a pessoa do restante da tentativa atual;
- oferecer outro sorteio no mesmo número.

Não devem existir botões para simular mensagens ou ausência de resposta.

---

## 6. Bloqueios

Se uma pessoa ganha no sorteio N e o bloqueio escolhido é K, fica fora dos próximos K sorteios e retorna no N + K + 1.

Exemplo: ganha no #01 com bloqueio de 3:
- não participa do #02, #03 e #04;
- retorna no #05.

O bloqueio só é aplicado depois da confirmação. A pessoa pode ser liberada manualmente. Um sorteio sem resposta não gera bloqueio.

---

## 7. Correção e histórico

A ação de desfazer o último sorteio permanece disponível. Ela remove o último resultado dos acumulados, recupera o número de sorteio e tenta restaurar o estado de bloqueio anterior do ganhador.

Com SQLite, substituir remoção física por status anulado/cancelado e entrada em audit_log.

Histórico:
- dia atual por padrão;
- seletor de data;
- visão geral;
- acumulados individuais por participante;
- totais separados por KK, DD, Pokémon e itens.

Cada resultado deve guardar número do sorteio, ID Twitch, nome, condição SUB, peso, regra de elegibilidade, prêmio, data/hora, bloqueio, retorno e estado de confirmação.

---

## 8. Estado real da implementação

### Implementado na versão 0.4.0

- React 19, TypeScript 6, Vite 8 e lucide-react.
- Interface de três colunas no desktop e adaptável a telas menores.
- Lista começa vazia e não há dados fictícios; a antiga chave local de demonstração é removida na inicialização.
- Configuração de duração 10–60 segundos ou valor manual.
- Animação rápida no início e progressivamente lenta até a duração final.
- Configuração do link do chat, Client ID fixo no código, palavra-chave e modo de qualquer mensagem.
- OAuth PKCE para aplicação Twitch Public.
- Escopo de leitura `user:read:chat`.
- Validação de token, lookup do canal via Helix e assinatura EventSub WebSocket para `channel.chat.message`.
- Entrada automática por mensagem e leitura de ID/user/badges.
- Confirmação do ganhador pela mensagem do mesmo user ID dentro de 20 segundos.
- Prêmios KK, DD, Pokémon e itens.
- Peso SUB, regra somente SUB, bloqueio e liberação.
- Adição manual, remoção e limpeza dos participantes.
- Histórico diário e geral, ranking e acumulados.
- Desfazer último sorteio.
- Persistência temporária em localStorage.

### Ainda não implementado / não validado

- SQLite e backend local.
- Backup/restauração.
- Persistência durável de token OAuth ou renovação sem nova autorização.
- Reconexão automática do EventSub após queda ou `session_reconnect`.
- Teste ponta a ponta com uma conta de streamer e um canal real.
- Testes automatizados das regras e fluxo Twitch.
- Auditoria persistente de remoções, desbloqueios e anulações.
- Overlay OBS.

**Não apresentar como pronto para uso prolongado em produção antes de implementar SQLite, backups e testar a integração e reconexão em canal real.**

---

## Modo de teste global

Na tela inicial de Sorteio, o painel **Players de teste** pode ser ativado para gerar de 2 a 200 participantes fictícios (50 por padrão). A quantidade e a ativação ficam salvas no navegador. Os mesmos players são utilizados na roleta e na **Batalha Elemental**, sem serem inseridos no roster real da Twitch. Um em cada cinco recebe a marca SUB para testar multiplicadores e sorteios exclusivos.

Os players fictícios podem ser usados sem conexão Twitch; quando a Twitch está conectada, podem participar junto dos usuários reais. Se um fictício ganhar a roleta, a simulação pode ser encerrada sem confirmação de chat e sem salvar prêmio, bloqueio, histórico ou avançar o número do sorteio. Os resultados de participantes reais continuam seguindo a confirmação normal da Twitch.

## Ideia futura — PIW Grand Prix (pausada)

O PIW Grand Prix foi colocado em pausa e removido da interface por enquanto. A ideia original é uma corrida arcade em circuito, com duração padrão de 1 minuto, opções de 2, 3 ou 4 minutos, vencedor escolhido aleatoriamente antes da largada, disputa visual de posições, obstáculos e acidentes cartunescos, além de revelação do ranking completo após a chegada.

A implementação que já foi desenvolvida foi preservada nos arquivos `src/RacingGame.tsx` e `src/RacingGame.css`, mas não é importada nem exibida pelo aplicativo. O único minijogo disponível na aba **Jogos** é a Batalha Elemental. A retomada do Grand Prix deve ocorrer somente quando o proprietário decidir voltar a trabalhar nessa ideia.

## 9. Arquitetura e armazenamento

### Atual
- Frontend: React + TypeScript + Vite.
- Twitch: `src/twitch.ts`, OAuth PKCE + EventSub WebSocket.
- Persistência: localStorage.
- Sem backend e sem banco.

### Alvo local-first
- Interface React/Vite.
- Backend Node.js local.
- SQLite em arquivo local.
- Módulo Twitch isolado da lógica de sorteio.
- Backup automático e manual.

Tabelas futuras sugeridas:
- events;
- rounds;
- participants;
- round_entries;
- draw_attempts;
- winners/results;
- cooldowns;
- audit_log.

Usar transações para que prêmio, resultado e bloqueio sejam gravados juntos.

---

## 12. Executar e testar

Requisitos: Node.js 24 ou superior, npm, Git e Visual Studio Code.

```powershell
npm install
npm run dev
npm run build
```

O Vite está configurado para servir em `http://localhost:5173/`. O Redirect URL da Twitch deve corresponder exatamente a esse endereço.

Atualizar a cópia local:

```powershell
git switch feature/elemental-battle-testing
git pull origin feature/elemental-battle-testing
npm install
npm run build
npm run dev
```

---

## 13. Arquivos principais

- `src/App.tsx`: interface, regras de sorteio, entradas e confirmação.
- `src/twitch.ts`: extração de canal, OAuth PKCE, validação, lookup Helix e EventSub.
- `src/ElementalBattleGame.tsx`: lógica e apresentação da Batalha Elemental.
- `src/RacingGame.tsx` e `src/RacingGame.css`: implementação preservada do PIW Grand Prix, pausada e fora da interface.
- `src/styles.css`: layout global, modo de teste e seletor dos jogos.
- `src/main.tsx`: inicialização React.
- `src/vite-env.d.ts`: tipos Vite.
- `package.json`: dependências e scripts.
- `README.md`: guia rápido.
- `DOCUMENTACAO_DO_PROJETO.md`: este documento de continuidade.

---

## Política de publicação

Deploys automáticos da Vercel estão desativados nas branches `main` e `feature/elemental-battle-testing`. Commits e builds de CI podem continuar normalmente, mas não devem criar Preview nem Production na Vercel. Uma publicação manual só pode ser iniciada mediante autorização explícita do proprietário.

## Publicação na Vercel

O projeto pode ser publicado como frontend Vite:
- Importar o repositório `erikshxdev/PIW-Sorteios` na Vercel.
- Preset: Vite; Build Command: `npm run build`; Output Directory: `dist`.
- Depois do primeiro deploy, adicionar o domínio HTTPS de produção da Vercel como OAuth Redirect URL na aplicação Twitch, mantendo também `http://localhost:5173/` para desenvolvimento.
- Cada usuário autoriza a própria conta Twitch, sem compartilhar credenciais entre usuários.

Nesta versão, o navegador mantém a conexão EventSub WebSocket e o `localStorage` guarda participantes, configurações e histórico. A página deve permanecer aberta para receber mensagens; os dados não são compartilhados entre dispositivos e não existe banco remoto configurado. Para persistência centralizada, a próxima etapa é implementar uma API server-side e conectá-la a um Postgres, mantendo a credencial do banco apenas no servidor.

## 12. Instruções para continuar com ChatGPT

1. Ler esta documentação e os arquivos atuais antes de alterar.
2. Distinguir o que está implementado do que depende de teste Twitch real.
3. Preservar ID Twitch estável; não usar nome como chave de identidade.
4. Não confirmar ganhador por mensagem de outra pessoa.
5. Não aplicar bloqueio nem prêmio antes da confirmação dentro dos 20 segundos.
6. Não repor participantes ou resultados fictícios.
7. Não remover histórico ao limpar participantes.
8. Não publicar tokens, Client Secret, senhas ou dados privados no GitHub.
9. Executar build após cada mudança importante.
10. Ao publicar código, fornecer os comandos exatos de PowerShell para atualizar e testar a cópia local.
