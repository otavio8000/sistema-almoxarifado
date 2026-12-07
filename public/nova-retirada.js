// [nome do campo, rótulo, tipo do input, obrigatório?]
const CAMPOS = [
  ['data', 'Data da retirada', 'date', true],
  ['ocorrencia', 'Ocorrência (NR)', 'text', true],
  ['pep', 'PEP da obra', 'text', true],
  ['numeroReserva', 'Número da reserva', 'text', true],
  ['municipio', 'Município', 'text'],
  ['localidade', 'Localidade / povoado', 'text'],
  ['areaSetor', 'Área / setor', 'text'],
  ['placaVeiculo', 'Placa do veículo', 'text'],
  ['requisicao', 'Requisição', 'text'],
  ['dataRequisicao', 'Data da requisição', 'date'],
  ['solicitadoPor', 'Solicitado por', 'text'],
  ['autorizadoPor', 'Autorizado por', 'text'],
  ['numeroComponente', 'Número do componente', 'text'],
  ['dataProcessamentoReserva', 'Data de processamento da reserva', 'date'],
  ['horaProcessamentoReserva', 'Hora de processamento da reserva', 'time'],
  ['dataSaquePlanejada', 'Data planejada do saque', 'date'],
  ['horaSaquePlanejada', 'Hora planejada do saque', 'time'],
  ['nomeRecebedor', 'Nome do recebedor', 'text'],
  ['matriculaRecebedor', 'Matrícula do recebedor', 'text'],
  ['nomeEntregador', 'Nome do entregador', 'text'],
  ['matriculaEntregador', 'Matrícula do entregador', 'text'],
  ['nomeSeparador', 'Nome do separador', 'text'],
  ['matriculaSeparador', 'Matrícula do separador', 'text'],
  ['linkDrive', 'Link do Drive', 'url'],
  ['observacao', 'Observação', 'text'],
];

let materiais = [];

function novaOpcao(valor, texto) {
  const opcao = document.createElement('option');
  opcao.value = valor;
  opcao.textContent = texto;
  return opcao;
}

function montarCampos() {
  const grade = document.getElementById('campos');
  for (const [nome, rotulo, tipo, obrigatorio] of CAMPOS) {
    const label = document.createElement('label');
    label.textContent = obrigatorio ? `${rotulo} *` : rotulo;

    const input = document.createElement('input');
    input.id = `campo-${nome}`;
    input.type = tipo;
    input.required = Boolean(obrigatorio);

    label.appendChild(input);
    grade.appendChild(label);
  }
}

// Mostra os campos de número de série / placa conforme o material e a quantidade expedida (RF06)
function montarIdentificacoes(div) {
  const area = div.querySelector('.identificacoes');
  const material = materiais.find(m => m.codigo === div.querySelector('.material').value);
  const tipo = material ? material.tipo_identificacao : 'nenhuma';
  const quantidade = Math.min(parseInt(div.querySelector('.expedida').value, 10) || 0, 100);

  // Guarda o que já foi digitado para não perder ao mudar a quantidade
  const antigos = [...area.querySelectorAll('.ident')].map(linha =>
    [...linha.querySelectorAll('input')].map(i => i.value));

  area.innerHTML = '';
  if (tipo === 'nenhuma') return;

  for (let n = 0; n < quantidade; n++) {
    const linha = document.createElement('div');
    linha.className = 'ident';
    linha.innerHTML = tipo === 'serie'
      ? `<label>Nº de série (${n + 1}) *<input type="text" required></label>
         <label>Nº do grupo Equatorial *<input type="text" required></label>`
      : `<label>Nº da placa (${n + 1}) *<input type="text" required></label>`;

    const campos = linha.querySelectorAll('input');
    (antigos[n] || []).forEach((valor, i) => { if (campos[i]) campos[i].value = valor; });
    area.appendChild(linha);
  }
}

function adicionarItem() {
  const div = document.createElement('div');
  div.className = 'item';
  div.innerHTML = `
    <div class="item-linha">
      <label>Material *<select class="material" required></select></label>
      <label>Qtd. solicitada<input class="solicitada" type="number" min="0" step="1" value="0"></label>
      <label>Qtd. expedida *<input class="expedida" type="number" min="1" step="1" required></label>
      <button type="button" class="perigo remover">Remover</button>
    </div>
    <div class="identificacoes"></div>`;

  const select = div.querySelector('.material');
  select.appendChild(novaOpcao('', 'Selecione...'));
  for (const m of materiais) select.appendChild(novaOpcao(m.codigo, `${m.codigo} - ${m.nome}`));

  select.addEventListener('change', () => montarIdentificacoes(div));
  div.querySelector('.expedida').addEventListener('input', () => montarIdentificacoes(div));
  div.querySelector('.remover').addEventListener('click', () => {
    if (document.querySelectorAll('.item').length > 1) div.remove();
  });

  document.getElementById('itens').appendChild(div);
}

function coletar() {
  const dados = { idEquipe: document.getElementById('equipe').value };
  for (const [nome] of CAMPOS) {
    dados[nome] = document.getElementById(`campo-${nome}`).value.trim();
  }
  dados.itens = [...document.querySelectorAll('.item')].map(div => ({
    codigo: div.querySelector('.material').value,
    qtdSolicitada: div.querySelector('.solicitada').value,
    qtdExpedida: div.querySelector('.expedida').value,
    identificacoes: [...div.querySelectorAll('.ident')].map(linha => {
      const [numero, grupo] = [...linha.querySelectorAll('input')].map(i => i.value.trim());
      return { numero, grupo };
    }),
  }));
  return dados;
}

document.getElementById('formRetirada').addEventListener('submit', async (evento) => {
  evento.preventDefault();
  const erro = document.getElementById('erro');
  const sucesso = document.getElementById('sucesso');
  erro.textContent = '';
  sucesso.textContent = '';

  try {
    const resposta = await fetch('/api/retiradas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(coletar()),
    });
    if (resposta.status === 401) {
      window.location.href = '/login.html';
      return;
    }
    const dados = await resposta.json();
    if (!resposta.ok) {
      erro.textContent = dados.erro;
      return;
    }
    sucesso.textContent = `Retirada salva! Documento nº ${dados.numeroDocumento}.`;
    setTimeout(() => { window.location.href = `/retirada/${dados.numeroDocumento}`; }, 1500);
  } catch {
    erro.textContent = 'Não foi possível conectar ao servidor.';
  }
});

async function iniciar() {
  const me = await fetch('/api/me');
  if (!me.ok) {
    window.location.href = '/login.html';
    return;
  }

  const [respEquipes, respMateriais] = await Promise.all([
    fetch('/api/equipes'), fetch('/api/materiais'),
  ]);
  const equipes = await respEquipes.json();
  materiais = await respMateriais.json();

  const select = document.getElementById('equipe');
  select.appendChild(novaOpcao('', 'Selecione...'));
  for (const e of equipes) select.appendChild(novaOpcao(e.id, e.nome));

  montarCampos();
  adicionarItem();
  document.getElementById('btnAddItem').addEventListener('click', adicionarItem);
}

iniciar();