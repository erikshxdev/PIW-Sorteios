# PIW Sorteios

Painel local de sorteios para Poke Idle World. Esta primeira versão é uma demonstração de interface com 50 participantes fictícios; a integração com a Twitch e o banco SQLite serão implementados em etapas posteriores.

## Requisitos

- Node.js 24 ou superior
- npm
- Git

## Executar localmente

    npm install
    npm run dev

Abra o endereço local exibido pelo Vite (normalmente http://127.0.0.1:5173).

## Build de produção

    npm run build
    npm run preview

## Recursos disponíveis nesta versão

- 50 participantes fictícios para testar a interface.
- Identificação visual de SUB.
- Remoção individual e limpeza da lista de participantes.
- Inclusão manual de participantes.
- Chances ponderadas para inscritos (x1 a x10).
- Rodadas exclusivas para SUB.
- Prêmios em KK, DD, Pokémon e itens.
- Bloqueio de ganhadores por quantidade de rodadas.
- Liberação manual de participantes bloqueados.
- Desfazer o último sorteio.
- Histórico diário e geral e acumulado por participante.
- Salvamento dos dados de demonstração no armazenamento local do navegador.

## Persistência nesta etapa

Os dados desta demonstração são salvos no localStorage do navegador. Isso é apenas para testar a interface e as regras. Não é ainda o banco de dados definitivo: SQLite será integrado antes de entregar a aplicação para uso contínuo em outro computador.

## Twitch

A conexão com a Twitch está intencionalmente desativada nesta versão. Nenhuma conta, token ou bot é necessário para testar a interface.

## Segurança

Nunca coloque tokens OAuth, senhas ou arquivos .env no GitHub. Credenciais da Twitch, quando implementadas, ficarão somente na máquina que executa o servidor local.