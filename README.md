# 3dXess

Xadrez 2D/3D no navegador, com partidas locais, bot, salas P2P e treinamento por posições. O projeto está estruturado como uma aplicação React com build Vite e publicação estática no GitHub Pages.

## Desenvolvimento

Requisitos: Node.js 24.12 ou superior.

Instale as dependências e inicie o servidor de desenvolvimento:

    npm install
    npm run dev

Comandos principais:

    npm test       # valida sintaxe e executa os testes automatizados
    npm run build  # prepara o bundle e gera as 32 rotas
    npm run preview

## Organização

    src/
      app/                  # resolução de rotas e configuração
      components/            # layout, SEO e tratamento de erros
      features/game/         # integração React para o jogo
      features/training/     # integração React para os exercícios
      pages/locales/         # páginas React por idioma
      shared/lib/            # carregador dos módulos legados
      styles/                # estilos globais e do jogo
      data/                  # metadados localizados
    legacy/
      game/                  # motor, bot, renderizadores e controlador P2P
      training/              # integração dos exercícios com o motor
      vendor/                # Three.js, OrbitControls e Trystero
    scripts/                 # preparação dos assets e rotas estáticas
    public/                  # ícones, manifest, sitemap e arquivos públicos
    test/                    # testes do motor, treino e arquitetura

## Arquitetura do jogo

A navegação, o layout, as páginas públicas, os metadados e a composição das telas usam React. As páginas são carregadas por idioma e compartilham o mesmo layout e sistema de SEO.

O motor de regras, o bot, o renderizador 2D, a cena Three.js e a comunicação P2P foram mantidos em legacy/ como módulos isolados. O controlador atual manipula elementos identificados por IDs e coordena relógios, workers, WebRTC e renderizadores. Por isso, a árvore do jogo é montada uma vez em componentes JSX e o controlador é inicializado por GameRuntime. Essa fronteira impede que o React e o controlador disputem a propriedade dos mesmos nós durante uma partida. A integração pode ser substituída gradualmente por hooks e serviços React sem reescrever o motor ou alterar o protocolo P2P.

O renderizador 3D é carregado somente quando selecionado no jogo. As peças usam os modelos do arquivo ChessGLB.glb do projeto mrabhin03/3D-Chess-Game; o script verifica e reutiliza a cópia versionada. Se ela estiver ausente ou inválida, tenta baixar a revisão fixada com prazo e limite de tamanho; sem um modelo válido, o renderizador usa as peças procedurais. O treinamento carrega seus módulos quando a página correspondente é aberta.

## Funcionalidades preservadas

- Tabuleiro 2D e 3D, temas, skins, orientação e efeitos.
- Motor com movimentos legais, roque, en passant, promoção, xeque e empate.
- Bot com seis níveis, estilos e busca em Web Worker.
- Partida local, rápida, salas privadas/públicas, convite, chat e espectadores.
- Relógios, desistência, empate, revanche e histórico de lances.
- Quatro idiomas: português, inglês, espanhol e chinês simplificado.
- Páginas de apresentação, aprendizagem, prática, desafios e regras.
- Progresso de treino salvo localmente no navegador.

O modo online continua dependendo de WebRTC e de relays públicos do Trystero. O anfitrião precisa permanecer online durante a partida; redes com NAT/CGNAT restritivo ainda podem impedir a conexão.

## Efeitos de partida

Movimento, captura e promoção têm animações próprias nos tabuleiros 2D e 3D. As partículas são decorativas: não bloqueiam os controles nem alteram as regras, o relógio ou o resultado. Os sons são sintetizados no navegador, sem baixar arquivos de áudio.

Abra as configurações da partida para controlar **Efeitos especiais** e **Sons** separadamente. O jogo respeita a preferência de movimento reduzido para as animações do tabuleiro. O navegador pode manter o áudio bloqueado até a primeira interação.

## GitHub Pages

Edite o código-fonte em `src/` e `legacy/`. O build copia `legacy/` para `public/legacy/` e gera os HTMLs e bundles de publicação. Não inclua esses arquivos gerados em PRs de código; o workflow de publicação os sincroniza.

Em pull requests, o workflow `tests.yml` valida o código sem publicar.

O workflow .github/workflows/pages.yml executa os testes, gera o bundle de produção e sincroniza o site estático gerado na raiz da branch main. O GitHub Pages publica a raiz da main; cada push também aciona o workflow automático pages build and deployment. Em Settings → Pages, a fonte deve permanecer configurada para Deploy from a branch, branch main e pasta / (root).

O build usa a base /3dXess/, gera index.html em cada rota localizada e mantém canonical, hreflang, Open Graph, Twitter Cards e JSON-LD específicos por página.

## Testes

Os testes usam o runner nativo do Node.js. O motor de xadrez é validado por cenários de movimentos, regras especiais e perft; os testes de interface validam a estrutura React, rotas, SEO e integração com os módulos do jogo.


## Firebase e contas

O 3dXess usa Firebase Authentication com e-mail/senha e Cloud Firestore para perfis/ranking. O nome de jogador é usado apenas para exibição no perfil e nas partidas. Ao entrar na conta, ele é sincronizado com o apelido local já utilizado pelo lobby P2P. A recuperação de senha usa o e-mail automático do Firebase Authentication; não há TOTP, Cloudflare ou servidor próprio. Não há login Google nem exigência de verificação de e-mail.

Veja [FIREBASE_SETUP.md](FIREBASE_SETUP.md) para configurar Authentication, Firestore e as regras de segurança.

O perfil inicia com rating 1000, nível 1, XP 0 e patente Bronze. O ranking consulta os perfis do Firestore, mas vitórias, XP e rating ainda não são atualizados ao terminar uma partida. O modo online atual é P2P e ainda não possui arbitragem confiável de resultados; não é seguro permitir que o navegador escreva esses pontos diretamente.
