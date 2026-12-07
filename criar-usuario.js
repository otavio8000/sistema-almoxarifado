const { pool, UsuarioRepository } = require('./sistema');

async function main() {
  const [, , nome, email, senha, perfil] = process.argv;

  if (!nome || !email || !senha || !perfil) {
    console.log('Uso: node criar-usuario.js "Nome" email senha perfil');
    console.log('Exemplo: node criar-usuario.js "Maria" maria@teste.com 123456 administrador');
    return;
  }

  const repositorio = new UsuarioRepository(pool);
  const id = await repositorio.criar({ nome, email, senha, perfil });
  console.log(`Usuário criado com sucesso (id ${id}).`);
}

main()
  .catch(erro => console.error('Erro:', erro.message))
  .finally(() => pool.end());