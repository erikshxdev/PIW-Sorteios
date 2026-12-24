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

Abra o painel por `http://localhost:5173/`. O servidor local foi configurado para usar esse endereço.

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
- Modo de teste global com 2 a 200 participantes fictícios (50 por padrão), utilizáveis na roleta e nos minijogos sem conexão Twitch.

## Modo de teste global

Na tela inicial da aba **Sorteio**, o painel **Players de teste** permite ativar/desativar participantes fictícios e escolher uma quantidade de 2 a 200 (50 por padrão). A configuração fica salva no navegador. Os mesmos players ficam disponíveis na roleta, na Batalha Elemental e no PIW Grand Prix. Um em cada cinco recebe badge SUB para permitir testar peso e sorteios exclusivos para SUBs.

Os players fictícios não são gravados na lista real da Twitch. Com a Twitch desconectada, a roleta usa os players de teste; com a Twitch conectada, participantes reais e fictícios podem concorrer juntos. Quando um player fictício ganha, o modo de teste permite encerrar a simulação sem mensagem do chat e sem salvar prêmio, bloqueio, histórico ou avançar o número do sorteio. Resultados de participantes reais continuam seguindo a confirmação normal da Twitch.

## Jogos — PIW Grand Prix

O segundo minijogo é uma corrida arcade em um circuito técnico maior, com chicanes, curvas em S e hairpins. A pista e os karts são desenhados diretamente em Canvas vetorial e renderizados em alta densidade para evitar imagens ampliadas e borradas.
- Usa os mesmos participantes reais da Twitch e os players fictícios do modo de teste.
- Duração padrão de 1 minuto; opções de 2, 3 e 4 minutos.
- O vencedor é escolhido aleatoriamente antes da largada, mas não é revelado durante a corrida.
- A simulação cria disputa de posições e uma arrancada final do vencedor sorteado.
- A contagem regressiva usa relógio absoluto para não travar caso o navegador atrase uma atualização.
- Os nomes dos participantes aparecem sobre os karts com linhas-guia; o posicionamento tenta evitar sobreposição mesmo com muitos corredores.
- O painel Top 10 é atualizado em tempo real, incluindo durante a contagem e na chegada.
- Obstáculos fixos incluem cones, óleo, pneus e casca de banana. Eventos aleatórios podem gerar derrapagens, colisões, saída da pista, capotagens e explosões cartunescas.
- Todos os participantes recebem posição no ranking; não há eliminação.
- Ao cruzar a bandeirada, aparece o vencedor. Ao clicar em **OK**, o ranking completo é revelado.
- O resultado da corrida existe apenas na sessão do navegador e não altera o histórico da roleta.
## Jogos — Batalha Elemental

A aba **Jogos** começa com o minijogo **Batalha Elemental**:
- A batalha usa exclusivamente participantes reais que se inscreveram pelo chat da Twitch na aba Sorteio. Contas adicionadas manualmente sem ID Twitch não entram. É necessário manter a conexão do chat ativa e ter pelo menos 2 inscrições para iniciar. A lista de combatentes é capturada no início da batalha; novas inscrições ficam disponíveis para a próxima.
- O jogo usa os **18 tipos tradicionais de Pokémon**: Normal, Fogo, Água, Elétrico, Planta, Gelo, Lutador, Veneno, Terra, Voador, Psíquico, Inseto, Pedra, Fantasma, Dragão, Sombrio, Aço e Fada.
- Primeiro é sorteada a quantidade de tipos: **70% de chance de um tipo e 30% de chance de dois tipos**. Tipagens triplas naturais não são atribuídas. O tipo Stellar é exclusivo da mecânica de Terastalização e não entra no sorteio. Quando há dois tipos, o par precisa ser uma combinação já utilizada por algum Pokémon ou forma oficial; as nove combinações ainda não utilizadas ficam excluídas.
- Em cada ataque, o participante usa aleatoriamente um de seus próprios tipos. O golpe recebe o bônus de mesmo tipo (STAB, 1,5×), e a efetividade defensiva contra um Pokémon de dois tipos é multiplicada entre os dois tipos: pode resultar em 4×, 2×, 1×, 0,5×, 0,25× ou 0×.
- Antes de começar, é possível selecionar 1, 2, 3 ou 4 minutos. O dano base considera a efetividade média e o STAB para aproximar a duração escolhida; imunidades, tipagens duplas e variação dos golpes podem adiantar ou atrasar o resultado.
- **Todos os combatentes vivos atacam simultaneamente em cada rodada.** Cada participante recebe um alvo inicial aleatório e continua atacando o mesmo alvo até ele ser eliminado ou até outro agressor assumir o agro. Vários podem atacar o mesmo alvo (por exemplo, 5 contra 1), e um participante pode atacar e receber ataques na mesma rodada.
- Cada combatente mantém uma tabela individual de agro baseada no dano acumulado que recebeu de cada agressor. Depois de cada rodada, quem causou mais dano efetivo assume o agro e se torna o novo alvo. Dano bloqueado por imunidade e excesso de dano após o nocaute não geram agro; em caso de empate, o alvo atual é mantido. Se o alvo morrer, o jogador troca para o agressor com maior agro entre os sobreviventes ou escolhe outro aleatoriamente se ainda não tiver sofrido dano.
- Cada combatente começa com 100 HP. A tabela de efetividade segue os multiplicadores dos jogos Pokémon e inclui imunidades.
- A arena é um estádio visto de cima, desenhado em Canvas. Ela usa 18 sprites originais de criaturas, um para cada tipo primário, em vez de uma única silhueta recolorida. A segunda tipagem aparece como um segundo emblema e uma aura complementar.
- Cada participante recebe uma posição inicial aleatória distribuída por toda a arena. Todos se movimentam a cada rodada: perseguem seus alvos, fazem deslocamentos laterais e orbitam adversários próximos. As posições finais são preservadas e usadas como ponto de partida do próximo movimento, sem retornar a locais fixos. A câmera acompanha o conjunto de sobreviventes e aproxima o zoom conforme o espaço ocupado diminui.
- Os ataques têm efeitos visuais distintos por tipo, com projéteis, trajetórias e impactos. Ataques concentrados exibem a quantidade de golpes que convergiram no mesmo alvo.
- Quando alguém é eliminado, seu nome e sua tipagem aparecem em um aviso temporário e depois desaparecem. Ao fim, somente o campeão permanece em destaque no centro da arena até o organizador clicar em **OK**; em seguida, é exibido o ranking completo do 1º ao último participante.
- Cada posição do ranking é única. Participantes eliminados na mesma rodada recebem posições em ordem aleatória, pois foram derrotados simultaneamente. Se os últimos combatentes forem nocauteados exatamente ao mesmo tempo, uma escolha aleatória de desempate mantém um único sobrevivente.
- É possível pausar, continuar e iniciar uma nova batalha. O registro mostra ataques simultâneos, alvos concentrados, golpes efetivos, imunidades e eliminações.
- A batalha é independente da roleta e não altera o histórico de prêmios. O bloqueio por premiação vale apenas para sorteios: um participante do chat pode lutar mesmo que esteja temporariamente bloqueado para ganhar outro prêmio. A batalha e seus resultados existem somente durante a sessão atual do navegador.

Os tipos, as combinações permitidas e a tabela elemental estão isolados em `src/ElementalBattleGame.tsx`. Os sprites usados na arena ficam em `public/sprites/columns/creatures-0.png` a `creatures-5.png`.

## Configurar a Twitch

A integração usa **OAuth Authorization Code com PKCE** e **EventSub WebSocket**. O aplicativo pede somente a permissão de leitura `user:read:chat`; não pede `Client Secret` nem permissão para enviar mensagens no chat.

1. A aplicação Twitch já está configurada no código do PIW Sorteios como cliente **Public**. O Client ID é um identificador público fixado internamente; por isso não existe campo para digitá-lo no painel.
2. Em **OAuth Redirect URLs**, mantenha `http://localhost:5173/` para desenvolvimento local. Não use `127.0.0.1` nem `https` nesse endereço local.
3. Abra o PIW Sorteios por `http://localhost:5173/` e informe o link do chat, por exemplo `https://www.twitch.tv/popout/nome_do_canal/chat`.
4. Ajuste a palavra-chave no painel de conexão, se necessário. A opção **Aceitar qualquer mensagem no chat** fica na coluna **NOVO SORTEIO → Prêmio e regras**.
5. Clique em **Conectar com Twitch** e autorize usando sua própria conta. O site aceita a conta do streamer ou outra conta que consiga entrar no chat do canal.
6. Cada streamer autoriza a própria conta; ninguém precisa usar a conta `devxtst`. O PIW Sorteios pede somente leitura e nunca envia mensagens ao chat.

Não crie nem configure Client Secret: o fluxo usa OAuth PKCE para cliente Public.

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

## Publicar na Vercel

O projeto é um frontend Vite e pode ser implantado pela integração Git:
1. Importe o repositório `erikshxdev/PIW-Sorteios` na Vercel.
2. Use o preset **Vite**. O comando de build é `npm run build` e a pasta de saída é `dist` (normalmente detectados automaticamente).
3. Depois do primeiro deploy, copie o domínio de produção atribuído pela Vercel.
4. No Twitch Developer Console, adicione como OAuth Redirect URL o endereço exato de produção, por exemplo `https://seu-projeto.vercel.app/`. Mantenha também `http://localhost:5173/` para testes locais.
5. Abra o domínio de produção, entre na Twitch com sua própria conta e conecte o chat do canal que deseja administrar.

A conexão EventSub desta versão é mantida pelo navegador. Cada usuário autoriza sua própria conta Twitch no navegador que usará o painel. A página precisa permanecer aberta para continuar recebendo mensagens. Os participantes, configurações e histórico ainda ficam no `localStorage` daquele navegador; hospedar o frontend na Vercel não cria um banco de dados nem sincroniza os dados entre dispositivos.

A Vercel Hobby é gratuita, mas seus termos restringem esse plano a uso pessoal ou não comercial. Confira os [termos atuais da Vercel](https://vercel.com/legal/terms) antes de usar o painel em uma atividade comercial.

## Limitações conhecidas

- O Client ID público está fixo no código e não aparece como campo na interface; como todo Client ID de aplicação Public, ele continua visível no JavaScript entregue ao navegador.
- O fluxo Twitch ainda não foi validado ponta a ponta com um canal real.
- O token não é persistido e a reconexão EventSub ainda é manual.
- Participantes e histórico ainda são salvos no localStorage. SQLite, backup e persistência independente do navegador ainda não foram implementados.

## Segurança

Nunca publique tokens OAuth, Client Secret, senhas, arquivos de ambiente ou bancos de dados pessoais no GitHub. O Client ID público não substitui nem deve conter um Client Secret.
