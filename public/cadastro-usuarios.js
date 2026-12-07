const PERFIS = { administrador: 'Administrador', almoxarife: 'Almoxarife' };

const form = document.getElementById('formUsuario');
const campoNome = document.getElementById('nome');
const campoEmail = document.getElementById('email');
const campoPerfil = document.getElementById('perfil');
const campoSenha = document.getElementById('senha');
const rotuloSenha = document.getElementById('rotuloSenha');
const tituloForm = document.getElementById('tituloForm');
const btnCancelarEdicao = document.getElementById('btnCancelarEdicao');

const formSenha = document.getElementById('formSenha');
const campoSenhaNova = document.getElementById('senhaNova');
const tituloSenha = document.getElementById('tituloSenha');

let eu = null;          // usuário que está logado
let editandoId = null;  // usuário sendo editado (null = cadastrando um novo)
let senhaDeId = null;   // usuário que vai ter a senha trocada

function limparForm() {
  editandoId = null;
  form.reset();
  campoPerfil.disabled = false;
  campoSenha.required = true;
  rotuloSenha.hidden = false;
  tituloForm.textContent = 'Novo usuário';
  btnCancelarEdicao.hidden = true;
}

function editar(usuario) {
  fecharSenha();
  editandoId = usuario.id;
  campoNome.value = usuario.nome;
  campoEmail.value = usuario.email;
  campoPerfil.value = usuario.perfil;
  // O administrador não pode mudar o próprio perfil (o servidor também confere)
  campoPerfil.disabled = usuario.id === eu.id;
  // A senha só é pedida no cadastro; para trocar, existe o botão "Trocar senha"
  campoSenha.required = false;
  campoSenha.value = '';
  rotuloSenha.hidden = true;
  tituloForm.textContent = `Editando: ${usuario.nome}`;
  btnCancelarEdicao.hidden = false;
  campoNome.focus();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function fecharSenha() {
  senhaDeId = null;
  formSenha.reset();
  formSenha.hidden = true;
}

function abrirSenha(usuario) {
  limparForm();
  senhaDeId = usuario.id;
  tituloSenha.textContent = `Nova senha para: ${usuario.nome}`;
  formSenha.hidden = false;
  campoSenhaNova.focus();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function alternarAtivo(usuario) {
  if (usuario.ativo) {
    const confirmou = confirm(
      `Inativar o usuário "${usuario.nome}"? Ele deixa de conseguir entrar no sistema.`
    );
    if (!confirmou) return;
  }
  try {
    await chamar(`/api/cadastros/usuarios/${usuario.id}/ativo`, 'PUT', { ativo: !usuario.ativo });
    mostrar(usuario.ativo ? 'Usuário inativado.' : 'Usuário reativado.');
    await carregar();
  } catch (erro) {
    mostrar(erro.message, true);
  }
}

async function carregar() {
  const usuarios = await chamar('/api/cadastros/usuarios');
  const corpo = document.getElementById('corpoTabela');
  corpo.innerHTML = '';

  for (const u of usuarios) {
    const tr = document.createElement('tr');
    if (!u.ativo) tr.className = 'inativa';

    const sou = u.id === eu.id;
    const valores = [
      sou ? `${u.nome} (você)` : u.nome,
      u.email,
      PERFIS[u.perfil],
      u.ativo ? 'Ativo' : 'Inativo',
    ];
    for (const valor of valores) {
      const td = document.createElement('td');
      td.textContent = valor;
      tr.appendChild(td);
    }

    const acoes = document.createElement('td');
    acoes.append(
      criarBotao('Editar', 'claro', () => editar(u)),
      criarBotao('Trocar senha', 'claro', () => abrirSenha(u))
    );
    // Ninguém inativa o próprio usuário
    if (!sou) {
      acoes.append(
        criarBotao(u.ativo ? 'Inativar' : 'Reativar', u.ativo ? 'perigo' : 'claro', () => alternarAtivo(u))
      );
    }
    tr.appendChild(acoes);
    corpo.appendChild(tr);
  }
}

form.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  const dados = { nome: campoNome.value, email: campoEmail.value, perfil: campoPerfil.value };
  try {
    if (editandoId) {
      await chamar(`/api/cadastros/usuarios/${editandoId}`, 'PUT', dados);
      mostrar('Usuário atualizado.');
    } else {
      await chamar('/api/cadastros/usuarios', 'POST', { ...dados, senha: campoSenha.value });
      mostrar('Usuário cadastrado.');
    }
    limparForm();
    await carregar();
  } catch (erro) {
    mostrar(erro.message, true);
  }
});

formSenha.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  try {
    await chamar(`/api/cadastros/usuarios/${senhaDeId}/senha`, 'PUT', { senha: campoSenhaNova.value });
    mostrar('Senha alterada.');
    fecharSenha();
  } catch (erro) {
    mostrar(erro.message, true);
  }
});

btnCancelarEdicao.addEventListener('click', limparForm);
document.getElementById('btnCancelarSenha').addEventListener('click', fecharSenha);

async function iniciar() {
  eu = await chamar('/api/me');
  await carregar();
}

iniciar().catch(erro => mostrar(erro.message, true));