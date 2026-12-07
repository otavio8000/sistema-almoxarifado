# Sistema de Controle de Retirada e Devolução de Materiais

Sistema web que substitui o documento de retirada em papel e a planilha online usados no almoxarifado. Ele registra o que cada equipe de eletricistas retira e devolve de material, gera o documento de retirada (para impressão, PDF e Excel) e guarda tudo em um banco de dados, com consulta, filtros e exportação.

## Acesso ao Projeto
* **Site publicado:** não publicado. O sistema roda localmente em `http://localhost:3000` (veja a seção de instalação).

## Páginas do Site
* **Login (`public/login.html`):** entrada no sistema com e-mail e senha.
* **Painel (`/painel`):** retiradas abertas e atalhos para as demais telas.
* **Nova retirada (`/nova-retirada`):** cabeçalho do documento e lista de itens, com número de série e de placa quando o material exige.
* **Retirada (`/retirada/:número`):** devoluções parciais, dados do SAP, link do Drive, finalizar e cancelar.
* **Documento (`/retirada/:número/documento`):** documento para impressão, PDF e download em Excel.
* **Retiradas (`/retiradas`):** lista com filtros (período, equipe, PEP, reserva, ocorrência, material e status) e exportação em Excel.
* **Cadastros (somente administrador):** equipes (`/cadastros/equipes`), materiais (`/cadastros/materiais`) e usuários (`/cadastros/usuarios`).

## Tecnologias Utilizadas
* **HTML5 e CSS3:** estrutura e estilo das telas, com layout responsivo (Grid e Flexbox).
* **JavaScript (ES6+):** lógica no navegador e regras de negócio com programação orientada a objetos (classes, herança, encapsulamento e composição).
* **Node.js e Express:** servidor, rotas e API.
* **MySQL:** banco de dados, com gatilhos (triggers) e visões.
* **Bibliotecas:** `mysql2` (conexão com o banco), `bcryptjs` (senhas com hash), `express-session` (login), `exceljs` (planilhas Excel) e `dotenv` (configurações).

## Estrutura de Pastas
```
sistema-almoxarifado/
├── server.js               # Servidor Express: rotas, login e API
├── sistema.js              # Classes (regras de negócio) e repositórios do MySQL
├── exportador-excel.js     # Geração das planilhas em Excel
├── db.js                   # Conexão com o MySQL
├── criar-usuario.js        # Cria usuários pelo terminal
├── package.json            # Dependências do projeto
├── .env                    # Senha do banco e segredo da sessão (não vai para o GitHub)
├── README.md               # Documentação do projeto
├── views/                  # Páginas que exigem login
│   ├── painel.html
│   ├── nova-retirada.html
│   ├── retirada.html
│   ├── documento.html
│   ├── lista.html
│   ├── cadastro-equipes.html
│   ├── cadastro-materiais.html
│   └── cadastro-usuarios.html
└── public/                 # Arquivos públicos (login, estilos e scripts)
    ├── login.html
    ├── estilos.css
    ├── documento.css
    ├── comum.js
    └── *.js                # Um script para cada tela
```

## Instalação e Execução

**Pré-requisitos:** Node.js 18 ou superior, MySQL 8.0.16 ou superior (com o MySQL Workbench) e Git.

1. **Clonar o repositório e instalar as dependências**
   ```
   cd sistema-almoxarifado
   npm install
   ```

2. **Criar o banco de dados:** no MySQL Workbench, abra o arquivo `banco.sql` e execute tudo. Ele cria o banco `controle_retirada`, as tabelas, os gatilhos, as visões e alguns dados de teste.

3. **Criar o arquivo `.env`** na raiz do projeto:
   ```
   DB_HOST=localhost
   DB_USER=root
   DB_PASSWORD=SUA_SENHA_DO_MYSQL
   DB_NAME=controle_retirada
   SESSION_SECRET=um-texto-longo-e-dificil-de-adivinhar
   ```

4. **Criar o primeiro usuário administrador**
   ```
   node criar-usuario.js "Seu Nome" seuemail@exemplo.com suasenha administrador
   ```

5. **Iniciar o servidor**
   ```
   node server.js
   ```

6. Abrir `http://localhost:3000` no navegador e entrar com o e-mail e a senha criados.

## Perfis de Usuário
* **Almoxarife:** registra retiradas e devoluções, gera o documento, informa o link do Drive e consulta o histórico.
* **Administrador:** tudo o que o almoxarife faz, mais o cadastro de equipes, materiais e usuários.

## Equipe / Autores
* **Otávio** 
* **Breno** 