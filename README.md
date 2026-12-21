# PIW Sorteios

Painel local de sorteios para Poke Idle World.

**Documentação completa e guia de continuidade:** [DOCUMENTACAO_DO_PROJETO.md](./DOCUMENTACAO_DO_PROJETO.md)

## Executar localmente

Requisitos: Node.js 24 ou superior, npm e Git.

Na pasta do projeto, execute:

    npm install
    npm run dev

Abra o endereço exibido pelo Vite, normalmente http://127.0.0.1:5173.

## Verificar o projeto

    npm run build

## Importar ou atualizar do GitHub

Na pasta local do projeto:

    git pull origin main

Se uma alteração adicionar ou remover dependências:

    npm install

## O que existe na versão 0.2.0

- Interface simplificada com as áreas Sorteio e Histórico.
- 50 participantes fictícios para demonstração, incluindo participantes marcados como SUB.
- Remoção individual, limpeza e adição manual de participantes.
- Chances ponderadas de SUB entre x1 e x10.
- Rodadas exclusivas para SUB.
- Prêmios KK, DD, Pokémon e outros itens.
- Bloqueio temporário com retorno automático e liberação manual.
- Animação de nomes e destaque do ganhador.
- Janela de 20 segundos para resposta, simulada manualmente até existir conexão com o chat.
- Histórico diário, geral e acumulados por categoria.

## Estado e limitações

Esta é uma versão de protótipo. Os dados de demonstração são salvos no localStorage do navegador. SQLite, backend e integração com Twitch ainda não foram implementados.

A integração com Twitch foi intencionalmente adiada. Não há conta de bot, autenticação ou envio de mensagens nesta versão.

Leia DOCUMENTACAO_DO_PROJETO.md antes de desenvolver novas funcionalidades: o documento descreve regras de negócio, arquitetura planejada, decisões e próximos passos.

## Segurança

Nunca publique tokens OAuth, senhas, arquivos de ambiente ou bancos de dados pessoais no GitHub.