# PIW Sorteios

Painel local de sorteios para Poke Idle World.

**Documentação completa:** [DOCUMENTACAO_DO_PROJETO.md](./DOCUMENTACAO_DO_PROJETO.md)

## Executar localmente

Requisitos: Node.js 24 ou superior, npm e Git.

Na pasta do projeto:

```powershell
npm install
npm run dev
```

Abra o endereço local exibido pelo Vite, normalmente `http://127.0.0.1:5173/` ou `http://localhost:5173/`.

Verifique a compilação com:

```powershell
npm run build
```

Para atualizar a cópia local:

```powershell
git pull origin main
npm install
```

## Funcionalidades — versão 0.4.0

- Lista de participantes começa vazia: não há nomes fictícios ou resultados de demonstração.
- Inscrição automática por palavra-chave ou por qualquer mensagem não vazia do chat.
- Identificação dos participantes pelo ID estável da Twitch.
- Leitura das mensagens por Twitch EventSub WebSocket.
- Leitura do status SUB a partir das badges recebidas.
- Peso SUB configurável de x1 a x10; padrão x2.
- Sorteio exclusivo para SUBs.
- Prêmios KK, DD, Pokémon e outros itens.
- Bloqueio temporário de ganhadores e liberação manual.
- Roleta de 10, 20, 30, 40, 50 ou 60 segundos, ou duração manual.
- Animação rápida no início e progressivamente mais lenta até o tempo final escolhido.
- Confirmação automática do ganhador quando a mesma conta Twitch envia uma mensagem em até 20 segundos.
- Histórico diário, geral e acumulados por categoria.
- Desfazer o último sorteio.
- Adição manual de participante e persistência local no navegador.

## Configurar a Twitch

A integração usa **OAuth Authorization Code com PKCE** e **EventSub WebSocket**. O aplicativo pede somente a permissão de leitura `user:read:chat`; não pede `Client Secret` nem permissão para enviar mensagens no chat.

1. Acesse o [Twitch Developer Console](https://dev.twitch.tv/console/apps) e crie uma aplicação.
2. Escolha o tipo de cliente **Public**.
3. Em **OAuth Redirect URLs**, cadastre exatamente o endereço que será usado para abrir o painel. É útil cadastrar os dois:
   - `http://localhost:5173/`
   - `http://127.0.0.1:5173/`
4. Copie o **Client ID** da aplicação. Não crie nem cole Client Secret no PIW Sorteios.
5. Abra o PIW Sorteios pelo mesmo endereço que cadastrou, preencha o Client ID e o link do chat, por exemplo `https://www.twitch.tv/popout/nome_do_canal/chat`.
6. Configure a palavra-chave (padrão `!sorteio`) ou marque **Aceitar qualquer mensagem no chat**.
7. Clique em **Conectar com Twitch** e autorize a permissão de leitura do chat.

A conta Twitch autorizada precisa conseguir entrar no chat do canal. A conta do próprio streamer é a opção mais simples, mas outra conta com acesso ao chat também pode ser autorizada; não é obrigatório criar uma conta de bot separada.

O link popout é usado para identificar o canal e oferecer a abertura do chat em outra aba. O aplicativo não tenta ler o conteúdo do popout dentro de um iframe; as mensagens chegam pelo EventSub oficial.

### Como a inscrição funciona

- Com palavra-chave, a mensagem inteira precisa ser igual ao texto configurado, sem diferenciar maiúsculas e minúsculas.
- Com a opção de qualquer mensagem, qualquer mensagem de texto não vazia inscreve a pessoa.
- A inscrição é única pelo ID de usuário da Twitch, mesmo que a pessoa envie várias mensagens.
- O nome exibido e a condição SUB são atualizados pelas mensagens posteriores.
- Depois de sorteado, somente uma mensagem recebida do mesmo ID Twitch do ganhador confirma o prêmio dentro dos 20 segundos.

### Estado da integração

O fluxo OAuth/PKCE, a consulta do ID do canal, a assinatura EventSub `channel.chat.message` e o processamento de mensagens estão implementados. A integração ainda precisa ser testada com a aplicação Twitch e o canal reais do proprietário; não considerar a conexão validada até testar entrada por palavra-chave, entrada livre, badge SUB e confirmação do ganhador.

O token de acesso permanece em memória e é validado de hora em hora. Ao recarregar a página, será necessário conectar novamente. A reconexão após uma interrupção EventSub é manual nesta versão.

## Limitações conhecidas

- O Client ID precisa ser criado pelo proprietário da aplicação Twitch e configurado localmente.
- O fluxo Twitch ainda não foi validado ponta a ponta com um canal real.
- O token não é persistido e a reconexão EventSub ainda é manual.
- Participantes e histórico ainda são salvos no localStorage. SQLite, backup e persistência independente do navegador ainda não foram implementados.

## Segurança

Nunca publique tokens OAuth, Client Secret, senhas, arquivos de ambiente ou bancos de dados pessoais no GitHub. O Client ID público não substitui nem deve conter um Client Secret.
