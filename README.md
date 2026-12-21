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

## Funcionalidades atuais — versão 0.4.0

- Lista começa vazia: não há mais nomes fictícios ou resultados de demonstração.
- Inscrição automática pelo chat da Twitch por palavra-chave ou por qualquer mensagem não vazia.
- Identificação de participantes pelo ID estável da Twitch, evitando duplicidade por nome de exibição.
- Leitura do status SUB por badges recebidos no chat.
- SUB com peso configurável de x1 a x10; padrão x2.
- Sorteio exclusivo para SUBs.
- Prêmios KK, DD, Pokémon e outros itens.
- Bloqueio temporário de ganhadores e liberação manual.
- Roleta configurável: 10, 20, 30, 40, 50, 60 segundos ou tempo manual.
- Roleta rápida no início e progressivamente mais lenta até parar no tempo selecionado.
- Confirmação automática do ganhador quando a mesma conta Twitch envia uma mensagem em até 20 segundos.
- Histórico diário, geral e acumulados por categoria.
- Desfazer o último sorteio.
- Adição manual de participante e persistência local no navegador.

## Configurar a Twitch

A integração usa OAuth PKCE e Twitch IRC sobre WebSocket seguro. O aplicativo não tenta ler o conteúdo interno do iframe/popout do chat.

1. Acesse [Twitch Developer Console](https://dev.twitch.tv/console/apps) e crie uma aplicação.
2. Escolha o tipo de cliente **Public**.
3. Em OAuth Redirect URLs, cadastre exatamente o endereço usado para abrir o painel. Exemplos:
   - `http://localhost:5173/`
   - `http://127.0.0.1:5173/`
   
   Pode cadastrar os dois para poder abrir o app por qualquer um desses endereços.
4. Copie o **Client ID** da aplicação. Não é necessário criar nem colar Client Secret.
5. No PIW Sorteios, preencha o Client ID e o link do chat, por exemplo `https://www.twitch.tv/popout/nome_do_canal/chat`.
6. Defina a palavra-chave (padrão `!sorteio`) ou marque **Aceitar qualquer mensagem no chat**.
7. Clique em **Conectar com Twitch** e autorize a permissão de leitura do chat.

A conta Twitch autorizada precisa conseguir entrar no chat do canal. É possível autorizar a própria conta do streamer; não é obrigatório criar uma conta de bot separada.

O código usa o escopo IRC `chat:read`, valida o token no início e periodicamente e mantém o token de acesso somente na memória da aplicação. Ao recarregar a página, conecte novamente.

### Regras de entrada e confirmação

- Com palavra-chave, a mensagem precisa ser igual ao texto configurado, sem diferenciar maiúsculas e minúsculas.
- Com a opção de qualquer mensagem, qualquer mensagem de texto não vazia inscreve o usuário.
- O identificador usado para a inscrição é o ID de usuário enviado pela Twitch, não o nome exibido.
- O status SUB é atualizado a partir das badges recebidas pelo IRC.
- Depois de sorteado, somente uma mensagem enviada pelo mesmo ID Twitch do ganhador confirma o prêmio dentro dos 20 segundos.
- Sem resposta, nenhum prêmio é registrado nem bloqueio aplicado; a pessoa é excluída apenas do restante daquele sorteio.

## Limitações conhecidas

- O Client ID precisa ser criado pelo proprietário da aplicação Twitch e configurado localmente.
- A conexão deve ser testada com a conta e o canal reais. IRC é suportado pela Twitch, mas tem limitações; a documentação atual recomenda EventSub para integrações mais completas.
- O token não é persistido. Se a página ou o navegador forem reiniciados, será necessário reconectar.
- Os dados de participantes e histórico ainda são salvos em localStorage. SQLite, backups e persistência independente do navegador ainda não foram implementados.
- Participantes adicionados manualmente podem ser associados ao ID Twitch quando entrarem pelo chat com o mesmo nome de exibição.

## Segurança

Nunca publique tokens OAuth, Client Secret, senhas, arquivos de ambiente ou bancos de dados pessoais no GitHub. O Client ID público não substitui nem deve conter um Client Secret.
