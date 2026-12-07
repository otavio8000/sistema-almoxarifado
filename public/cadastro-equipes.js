const form = document.getElementById('formEquipe');
const campoNome = document.getElementById('nome');
const campoEncarregado = document.getElementById('encarregado');
const tituloForm = document.getElementById('tituloForm');
const btnCancelarEdicao = document.getElementById('btnCancelarEdicao');

let editandoId = null;

function limparForm() {
  editandoId = null;
  form.reset();
  tituloForm.textContent = 'Nova equipe';
  btnCancelarEdicao.hidden = true;
}

function editar(equipe) {
  editandoId = equipe.id;
  campoNome.value = equipe.nome;
  campoEncarregado.value = equipe.encarregado;
  tituloForm.textContent = `Editando: ${equipe.nome}`;
  btnCancelarEdicao.hidden = false;
  campoNome.focus();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function alternarAtivo(equipe) {
  if (equipe.ativo) {
    const confirmou = confirm(
      `Inativar a equipe "${equipe.nome}"? Ela deixa de aparecer nas novas retiradas, ` +
      'mas o histórico é mantido.'
    );
    if (!confirmou) return;
  }
  try {
    await chamar(`/api/cadastros/equipes/${equipe.id}/ativo`, 'PUT', { ativo: !equipe.ativo });
    mostrar(equipe.ativo ? 'Equipe inativada.' : 'Equipe reativada.');
    await carregar();
  } catch (erro) {
    mostrar(erro.message, true);
  }
}

async function carregar() {
  const equipes = await chamar('/api/cadastros/equipes');
  const corpo = document.getElementById('corpoTabela');
  corpo.innerHTML = '';

  for (const e of equipes) {
    const tr = document.createElement('tr');
    if (!e.ativo) tr.className = 'inativa';

    for (const valor of [e.nome, e.encarregado, e.ativo ? 'Ativa' : 'Inativa']) {
      const td = document.createElement('td');
      td.textContent = valor;
      tr.appendChild(td);
    }

    const acoes = document.createElement('td');
    acoes.append(
      criarBotao('Editar', 'claro', () => editar(e)),
      criarBotao(e.ativo ? 'Inativar' : 'Reativar', e.ativo ? 'perigo' : 'claro', () => alternarAtivo(e))
    );
    tr.appendChild(acoes);
    corpo.appendChild(tr);
  }
}

form.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  const dados = { nome: campoNome.value, encarregado: campoEncarregado.value };
  try {
    if (editandoId) {
      await chamar(`/api/cadastros/equipes/${editandoId}`, 'PUT', dados);
      mostrar('Equipe atualizada.');
    } else {
      await chamar('/api/cadastros/equipes', 'POST', dados);
      mostrar('Equipe cadastrada.');
    }
    limparForm();
    await carregar();
  } catch (erro) {
    mostrar(erro.message, true);
  }
});

btnCancelarEdicao.addEventListener('click', limparForm);

carregar().catch(erro => mostrar(erro.message, true));