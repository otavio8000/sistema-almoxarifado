# Sistema de Controle de Retirada e Devolução de Materiais

Sistema web que substitui o documento de retirada em papel e a planilha online usados no almoxarifado. Ele registra o que cada equipe de eletricistas retira e devolve de material, gera o documento de retirada (para impressão, PDF e Excel) e guarda tudo em um banco de dados, com consulta, filtros e exportação.

## Acesso ao Projeto
* **Site publicado:** não publicado. O sistema roda localmente em `http://localhost:3000` (veja a seção de instalação).
* **Capturas de tela:** na seção [Capturas de tela](#capturas-de-tela), para quem não puder instalar o sistema.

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
├── banco.sql               # Script que cria o banco, as tabelas e os dados de teste
├── package.json            # Dependências do projeto
├── .env.example            # Modelo do arquivo .env
├── .gitignore              # Arquivos que não vão para o GitHub
├── README.md               # Documentação do projeto
├── docs/                   # Capturas de tela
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

1. **Baixar o projeto e instalar as dependências**
   ```
   git clone https://github.com/otavio8000/sistema-almoxarifado.git
   cd sistema-almoxarifado
   npm install
   ```

2. **Criar o banco de dados:** no MySQL Workbench, abra o arquivo `banco.sql` (menu *File > Open SQL Script*) e execute tudo com o botão do raio. Ele cria o banco `controle_retirada`, as tabelas, os gatilhos, as visões e alguns dados de teste.

3. **Criar o arquivo `.env`:** copie o arquivo `.env.example` para `.env` e troque a senha do MySQL pela sua:
   ```
   DB_HOST=localhost
   DB_USER=root
   DB_PASSWORD=SUA_SENHA_DO_MYSQL
   DB_NAME=controle_retirada
   SESSION_SECRET=um-texto-longo-e-dificil-de-adivinhar
   ```

4. **Criar o usuário de demonstração (administrador)**
   ```
   node criar-usuario.js "Professor" professor@exemplo.com professor123 administrador
   ```
   Os usuários que vêm no `banco.sql` são só de teste e não conseguem entrar. Use o que foi criado neste passo.

5. **Iniciar o servidor**
   ```
   node server.js
   ```

6. Abrir `http://localhost:3000` no navegador e entrar com o e-mail `professor@exemplo.com` e a senha `professor123`.

### Problemas comuns
* **`Unknown database 'controle_retirada'`:** o passo 2 não foi executado. Rode o `banco.sql` no Workbench.
* **`Access denied for user`:** a senha do MySQL no `.env` está errada.
* **"E-mail ou senha incorretos" mesmo com os dados certos:** o usuário do passo 4 ainda não existe. Rodar o `banco.sql` de novo apaga o banco, então é preciso repetir o passo 4.

## Perfis de Usuário
* **Almoxarife:** registra retiradas e devoluções, gera o documento, informa o link do Drive e consulta o histórico.
* **Administrador:** tudo o que o almoxarife faz, mais o cadastro de equipes, materiais e usuários.

## Capturas de tela
![Login](docs/login.png)
![Painel](docs/painel.png)
![Nova retirada](docs/nova-retirada.png)
![Documento de retirada](docs/documento.png)

## Equipe / Autores
* **Otávio**
* **Breno**