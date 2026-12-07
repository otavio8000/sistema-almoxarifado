const TIPOS = { nenhuma: 'Nenhuma', serie: 'Número de série', placa: 'Número da placa' };

const form = document.getElementById('formMaterial');
const campoCodigo = document.getElementById('codigo');
const campoNome = document.getElementById('nome');
const campoUnidade = document.getElementById('unidade');
const campoTipo = document.getElementById('tipo');
const tituloForm = document.getElementById('tituloForm');
const btnCancelarEdicao = document.getElementById('btnCancelarEdicao');
const campoBusca = document.getElementById('busca');

let materiais = [];
let editandoId = null;

function limparForm() {
  editandoId = null;
  form.reset();
  campoUnidade.value = 'UN';
  tituloForm.textContent = 'Novo material';
  btnCancelarEdicao.hidden = true;
}

function editar(material) {
  editandoId = material.id;
  campoCodigo.value = material.codigo;
  campoNome.value = material.nome;
  campoUnidade.value = material.unidade;
  campoTipo.value = material.tipo_identificacao;
  tituloForm.textContent = `Editando: ${material.codigo}`;
  btnCancelarEdicao.hidden = false;
  campoCodigo.focus();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function alternarAtivo(material) {
  if (material.ativo) {
    const confirmou = confirm(
      `Inativar o material "${material.codigo} - ${material.nome}"? Ele deixa de aparecer ` +
      'nas novas retiradas, mas o histórico é mantido.'
    );
    if (!confirmou) return;
  }
  try {
    await chamar(`/api/cadastros/materiais/${material.id}/ativo`, 'PUT', { ativo: !material.ativo });
    mostrar(material.ativo ? 'Material inativado.' : 'Material reativado.');
    await carregar();
  } catch (erro) {
    mostrar(erro.message, true);
  }
}

// Mostra a lista, aplicando a busca por código ou nome
function renderizar() {
  const busca = campoBusca.value.trim().toLowerCase();
  const filtrados = materiais.filter(m =>
    !busca || m.codigo.toLowerCase().includes(busca) || m.nome.toLowerCase().includes(busca));

  document.getElementById('contagem').textContent = `${filtrados.length} material(is).`;
  const corpo = document.getElementById('corpoTabela');
  corpo.innerHTML = '';

  for (const m of filtrados) {
    const tr = document.createElement('tr');
    if (!m.ativo) tr.className = 'inativa';

    const valores = [m.codigo, m.nome, m.unidade, TIPOS[m.tipo_identificacao], m.ativo ? 'Ativo' : 'Inativo'];
    for (const valor of valores) {
      const td = document.createElement('td');
      td.textContent = valor;
      tr.appendChild(td);
    }

    const acoes = document.createElement('td');
    acoes.append(
      criarBotao('Editar', 'claro', () => editar(m)),
      criarBotao(m.ativo ? 'Inativar' : 'Reativar', m.ativo ? 'perigo' : 'claro', () => alternarAtivo(m))
    );
    tr.appendChild(acoes);
    corpo.appendChild(tr);
  }
}

async function carregar() {
  materiais = await chamar('/api/cadastros/materiais');
  renderizar();
}

form.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  const dados = {
    codigo: campoCodigo.value,
    nome: campoNome.value,
    unidade: campoUnidade.value,
    tipoIdentificacao: campoTipo.value,
  };
  try {
    if (editandoId) {
      await chamar(`/api/cadastros/materiais/${editandoId}`, 'PUT', dados);
      mostrar('Material atualizado.');
    } else {
      await chamar('/api/cadastros/materiais', 'POST', dados);
      mostrar('Material cadastrado.');
    }
    limparForm();
    await carregar();
  } catch (erro) {
    mostrar(erro.message, true);
  }
});

btnCancelarEdicao.addEventListener('click', limparForm);
campoBusca.addEventListener('input', renderizar);

carregar().catch(erro => mostrar(erro.message, true));