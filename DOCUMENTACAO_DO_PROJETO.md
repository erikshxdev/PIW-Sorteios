# PIW Sorteios — documentação de continuidade

**Projeto:** PIW Sorteios  
**Repositório:** https://github.com/erikshxdev/PIW-Sorteios  
**Versão atual da interface:** 0.4.0  
**Idioma:** Português do Brasil  
**Objetivo:** ferramenta local para organizar sorteios de Poke Idle World durante transmissões.

Leia este documento e o código atual antes de fazer alterações. Diferencie recursos implementados de limitações e não afirme que SQLite ou uma implantação pronta para produção já existem.

---

## 1. Objetivo e experiência

O painel deve ser simples e organizado para desktop, com três áreas principais:

1. **Prêmio e regras:** configuração do prêmio, chances SUB, regra somente SUB, duração da roleta e bloqueio.
2. **Lista de inscritos:** participantes ativos, busca, remoção individual, limpeza e adição manual.
3. **Ganhadores em pausa:** pessoas temporariamente bloqueadas, rodada/sorteio de retorno e liberação manual.

O número atual é chamado de **Sorteio #01**, **Sorteio #02** etc. Não utilizar “rodada” nos textos visíveis.

O histórico fica em uma página separada. Totais de KK, DD, Pokémon e itens só devem aparecer quando houver distribuição naquela categoria.

Visual: tema escuro, verde para ações positivas, dourado para SUB/bloqueios, tipografia legível e colunas compactas. Evitar indicadores redundantes.

---

## 2. Prêmios

Categorias aceitas:

- **KK:** moeda do jogo. Exemplo: 15 KK representa 15 milhões.
- **DD:** diamantes. Manter separado de KK.
- **Pokémon:** item/prêmio não monetário com nome.
- **Item:** qualquer outro item com nome.

KK e DD são valores decimais positivos e nunca devem ser somados entre si. Pokémon e itens são contagens separadas.

Cada sorteio registra um snapshot do prêmio configurado. Alterar as configurações não pode mudar resultados antigos.

---

## 3. Participantes, inscrições e chances

- A identificação persistente de uma pessoa Twitch é seu **user ID estável**, nunca apenas o nome de exibição.
- Participante normal tem peso x1.
- SUB tem peso configurável x1 a x10; padrão atual x2.
- Peso x2 significa duas chances relativas para aquela conta, mas a pessoa aparece apenas uma vez na lista.
- Pode-se configurar um sorteio exclusivo para SUBs.
- O status SUB é observado a partir das badges IRC recebidas; o código verifica badges `subscriber` e `founder`, além da tag `subscriber=1`.
- A lista começa vazia. Não existem mais participantes fictícios ou ganhadores pré-carregados.
- Adição manual continua disponível. Se uma conta manual entrar depois pelo chat usando o mesmo nome de exibição, o app tenta associá-la ao user ID Twitch. Antes dessa associação, uma inscrição manual não tem ID Twitch para confirmação automática.
- Limpar a lista remove inscrições atuais, não o histórico. Remover individualmente uma pessoa também não deve apagar o histórico dela.

### Inscrição pelo chat

Configurações da integração:

- Link do chat Twitch (por exemplo `https://www.twitch.tv/popout/canal/chat`). O app extrai o nome do canal desse endereço.
- Client ID da aplicação Twitch, do tipo Public.
- Palavra-chave, padrão `!sorteio`.
- Opção **Aceitar qualquer mensagem no chat**.

Com palavra-chave:
- a mensagem inteira precisa ser igual à palavra configurada;
- a comparação não diferencia maiúsculas de minúsculas;
- espaços no início/fim são removidos.

Com qualquer mensagem:
- qualquer mensagem de texto não vazia recebida no chat inscreve a pessoa.
- Mensagens de sistema que não sejam PRIVMSG não são tratadas como inscrição.

A inscrição é única por user ID Twitch. Novas mensagens da mesma pessoa atualizam nome de exibição e estado SUB, sem criar uma segunda inscrição.

---

## 4. Twitch: implementação atual

A integração técnica foi iniciada e implementada no frontend em `src/twitch.ts`:

1. O usuário cria sua própria aplicação no [Twitch Developer Console](https://dev.twitch.tv/console/apps).
2. A aplicação deve ser do tipo **Public**, porque o fluxo usado é Authorization Code com PKCE e não exige Client Secret.
3. O usuário registra o Redirect URL exato do endereço local usado para abrir o painel. Em execução local, exemplos:
   - `http://localhost:5173/`
   - `http://127.0.0.1:5173/`
4. O usuário cola o Client ID no painel.
5. O app inicia OAuth com PKCE S256, estado aleatório e escopo IRC `chat:read`.
6. Após o retorno OAuth, valida o access token em `https://id.twitch.tv/oauth2/validate` e recupera o login e user ID da conta autorizada.
7. Conecta via WebSocket TLS a `wss://irc-ws.chat.twitch.tv:443`.
8. Solicita as capacidades IRC `twitch.tv/tags` e `twitch.tv/commands`, autentica com `PASS oauth:<token>` e `NICK <login>`, e entra em `#canal`.
9. Responde aos PING do IRC e interpreta PRIVMSG e tags de usuário.
10. A mensagem normalizada inclui Twitch user ID, nome de exibição, status SUB e texto.

### Autorização e conta

A conta autenticada precisa conseguir entrar no chat do canal. A conta do próprio streamer pode ser usada; não é obrigatório criar uma conta de bot separada para esta primeira implementação IRC.

O Client ID é público e pode ficar na configuração local. Não solicitar nem armazenar Client Secret, senhas ou tokens em arquivos versionados.

O token de acesso é mantido em memória, não no localStorage. O app valida o token no início e de hora em hora. Ao recarregar a página, o usuário precisa clicar em conectar novamente e autorizar uma nova sessão.

### Link do chat

O campo aceita links popout, como:

`https://www.twitch.tv/popout/lokiivlr/chat`

Também aceita um link de canal padrão. O app usa o endereço para descobrir o nome do canal e conectar via IRC. Não tenta ler mensagens acessando o DOM do popout/iframe: isso não é permitido pela política de mesma origem do navegador.

### Limitações e evolução

A conexão IRC é suportada pela Twitch, mas possui limitações. A documentação da Twitch recomenda EventSub para integrações mais completas. Se o projeto evoluir para EventSub, a assinatura `channel.chat.message` exige a combinação correta de autorização e escopos, devendo ser revista diretamente na documentação antes da mudança.

Não afirmar que a integração funcionou com um canal real até o proprietário informar que testou a autenticação, a leitura, as badges SUB e a confirmação.

---

## 5. Roleta, duração e confirmação

A duração padrão atual é 10 segundos. O seletor apresenta seis opções fixas:
- 10, 20, 30, 40, 50 e 60 segundos.

A sétima opção é **Personalizado**. O campo manual aceita segundos inteiros entre 1 e 3600; exemplo: 120 segundos.

A animação:
- começa com trocas de nomes rápidas;
- aumenta progressivamente o intervalo entre nomes;
- desacelera bastante no final;
- termina pelo temporizador de duração configurada, sem encerrar antes nem prolongar o sorteio.

Depois da roleta, o ganhador tem 20 segundos para responder no chat. O app compara o user ID Twitch da mensagem com o user ID do ganhador. Não confirmar por nome de exibição.

Se a pessoa confirmar:
- registrar ganhador e prêmio;
- aplicar bloqueio configurado;
- avançar o número do sorteio;
- limpar exclusões da tentativa atual.

Se não responder:
- não registrar prêmio;
- não aplicar bloqueio;
- excluir a pessoa do restante da tentativa atual;
- oferecer outro sorteio no mesmo número.

Não deve existir botão de simulação de mensagem ou ausência de resposta.

---

## 6. Bloqueios

Se uma pessoa ganha no sorteio N e o bloqueio escolhido é K, ela fica fora dos próximos K sorteios e retorna no N + K + 1.

Exemplo: ganha no #01 com bloqueio de 3:
- não participa do #02, #03 e #04;
- retorna no #05.

O bloqueio só é aplicado depois da confirmação do ganhador. A pessoa pode ser liberada manualmente. Um sorteio sem resposta não gera bloqueio.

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
- Lista vazia sem dados fictícios; a antiga chave local de demonstração é removida ao inicializar.
- Configuração de duração 10–60 segundos ou valor manual.
- Animação com desaceleração progressiva.
- Configuração de link de chat, Client ID, palavra-chave e modo de qualquer mensagem.
- Fluxo OAuth PKCE para aplicação Twitch Public, escopo `chat:read`.
- Validação de token e cliente IRC WebSocket seguro.
- Entrada automática por mensagem e leitura de badges/ID.
- Confirmação de ganhador pela mensagem do mesmo user ID dentro de 20 segundos.
- Prêmios KK, DD, Pokémon e itens.
- Peso SUB, regra somente SUB, bloqueio e liberação.
- Adição manual, remoção e limpeza dos participantes.
- Histórico diário e geral, ranking e acumulados.
- Desfazer último sorteio.
- Persistência temporária em localStorage.

### Ainda não implementado

- SQLite e backend local.
- Backup/restauração dos dados.
- Persistência durável dos tokens OAuth (atualmente por escolha, token fica apenas em memória).
- Renovação automática do token sem interação do usuário.
- Reconexão automática do WebSocket após queda de rede.
- Testes automatizados e validação end-to-end da integração em canal Twitch real.
- Auditoria durável de remoções, desbloqueios e anulações.
- Overlay de OBS.

**Não apresentar o projeto como pronto para uso prolongado de produção antes de implementar SQLite, backup, teste de reconexão e validação com a conta/canal reais.**

---

## 9. Arquitetura e armazenamento

### Atual
- Frontend: React + TypeScript + Vite.
- Twitch: módulo independente `src/twitch.ts`, OAuth PKCE e IRC via WebSocket.
- Persistência: localStorage do navegador.
- Sem backend e sem banco de dados.

### Alvo local-first
- Interface React/Vite.
- Backend Node.js local.
- SQLite em arquivo local.
- Módulo Twitch isolado da lógica de sorteio.
- Backup automático e manual do banco.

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

## 10. Executar e testar

Requisitos:
- Node.js 24 ou superior;
- npm;
- Git;
- Visual Studio Code.

Comandos:

```powershell
npm install
npm run dev
npm run build
```

O Vite costuma servir localmente em `http://127.0.0.1:5173/` ou `http://localhost:5173/`.

Para a autorização Twitch, o Redirect URL cadastrado deve corresponder exatamente ao endereço local usado no navegador.

Atualizar o repositório:

```powershell
git pull origin main
npm install
npm run build
npm run dev
```

---

## 11. Arquivos principais

- `src/App.tsx`: estado, interface, regras de sorteio, entrada de participantes e confirmação.
- `src/twitch.ts`: extração do canal, OAuth PKCE, validação e conexão IRC.
- `src/styles.css`: layout e aparência responsiva.
- `src/main.tsx`: inicialização React.
- `src/vite-env.d.ts`: tipos Vite.
- `package.json`: dependências e comandos.
- `README.md`: guia rápido.
- `DOCUMENTACAO_DO_PROJETO.md`: este documento.

---

## 12. Instruções para continuar com ChatGPT

1. Ler esta documentação e os arquivos atuais antes de alterar.
2. Distinguir o que está implementado do que depende de teste Twitch real.
3. Preservar ID Twitch estável e não usar nome como chave de identidade.
4. Não confirmar ganhador por mensagem de outra pessoa.
5. Não aplicar bloqueio nem prêmio antes da confirmação dentro dos 20 segundos.
6. Não repor participantes ou resultados fictícios.
7. Não remover histórico ao limpar participantes.
8. Não publicar tokens, segredos ou dados privados no GitHub.
9. Executar build após cada mudança importante.
10. Ao publicar código, fornecer os comandos exatos de PowerShell para o proprietário atualizar e testar a cópia local.
