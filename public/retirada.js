const numero = window.location.pathname.split('/').pop();
const aviso = document.getElementById('aviso');

function criar(tag, texto) {
  const elemento = document.createElement(tag);
  elemento.textContent = texto;
  return elemento;
}

// Data de hoje no horário local (AAAA-MM-DD)
function hoje() {
  const d = new Date();
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mes}-${dia}`;
}

async function chamar(url, metodo, corpo) {
  const resposta = await fetch(url, {
    method: metodo,
    headers: { 'Content-Type': 'application/json' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  if (resposta.status === 401) {
    window.location.href = '/login.html';
    throw new Error('Sessão expirada.');
  }
  const dados = await resposta.json();
  if (!resposta.ok) throw new Error(dados.erro);
  return dados;
}

// Executa uma ação, mostra o erro (se houver) e recarrega a tela
// Aviso flutuante: aparece no rodapé da tela, mesmo com a página rolada
const toast = document.getElementById('toast');
let temporizador;

function mostrar(texto, comErro = false) {
  toast.textContent = texto;
  toast.className = comErro ? 'toast toast-erro' : 'toast';
  toast.hidden = false;
  clearTimeout(temporizador);
  temporizador = setTimeout(() => { toast.hidden = true; }, 4000);
}

// Executa uma ação, avisa o resultado e recarrega a tela
async function executar(acao) {
  aviso.textContent = '';
  try {
    await acao();
    await carregar();
    mostrar('Salvo com sucesso.');
  } catch (erro) {
    mostrar(erro.message, true);
  }
}

function cartaoItem(item, indice, aberta) {
  const div = document.createElement('div');
  div.className = 'item';
  div.appendChild(criar('h3', `${item.codigo} - ${item.nome}`));
  div.appendChild(criar('p',
    `Solicitada: ${item.qtdSolicitada} | Expedida: ${item.qtdExpedida} | ` +
    `Devolvida: ${item.totalDevolvido} | Utilizada: ${item.qtdUtilizada} (${item.unidade})`));

  if (item.identificacoes.length > 0) {
    const textos = item.identificacoes.map(d =>
      d.tipo === 'serie' ? `Série ${d.numero} (grupo ${d.grupo})` : `Placa ${d.numero}`);
    div.appendChild(criar('p', textos.join(' | ')));
  }

  if (item.devolucoes.length > 0) {
    const lista = document.createElement('ul');
    for (const d of item.devolucoes) {
      lista.appendChild(criar('li', `${d.quantidade} ${item.unidade} devolvida(s) em ${d.data}`));
    }
    div.appendChild(lista);
  }

  if (aberta) {
    const form = document.createElement('form');
    form.className = 'linha-devolucao';
    form.innerHTML = `
      <label>Qtd. devolvida<input type="number" min="1" step="1" required></label>
      <label>Data da devolução<input type="date" required></label>
      <button type="submit">Registrar devolução</button>`;
    const [campoQtd, campoData] = form.querySelectorAll('input');
    campoData.value = hoje();

    form.addEventListener('submit', (evento) => {
      evento.preventDefault();
      executar(() => chamar(`/api/retiradas/${numero}/devolucoes`, 'POST', {
        indiceItem: indice, quantidade: campoQtd.value, data: campoData.value,
      }));
    });
    div.appendChild(form);
  }
  // RN14: baixada e documentos SAP podem ser preenchidos a qualquer momento
  div.appendChild(criar('h4', 'Dados do SAP'));
  const sap = document.createElement('form');
  sap.className = 'linha-devolucao';
  sap.innerHTML = `
    <label>Qtd. baixada<input type="number" min="0" step="1"></label>
    <label>Doc. SAP de saque<input type="text" maxlength="30"></label>
    <label>Doc. SAP de devolução<input type="text" maxlength="30"></label>
    <button type="submit" class="claro">Salvar dados do SAP</button>`;
  const [campoBaixada, campoSaque, campoDevolucao] = sap.querySelectorAll('input');
  campoBaixada.value = item.qtdBaixada ?? '';
  campoSaque.value = item.docSapSaque ?? '';
  campoDevolucao.value = item.docSapDevolucao ?? '';

  sap.addEventListener('submit', (evento) => {
    evento.preventDefault();
    executar(() => chamar(`/api/retiradas/${numero}/itens/${indice}/sap`, 'PUT', {
      baixada: campoBaixada.value,
      docSapSaque: campoSaque.value.trim(),
      docSapDevolucao: campoDevolucao.value.trim(),
    }));
  });
  div.appendChild(sap);

  return div;
}

async function carregar() {
  const r = await chamar(`/api/retiradas/${numero}`, 'GET');
  const aberta = r.status === 'aberta';
  const nomesStatus = { aberta: 'Aberta', finalizada: 'Finalizada', cancelada: 'Cancelada' };

  document.getElementById('titulo').textContent = `Retirada nº ${r.numeroDocumento}`;
  document.getElementById('linkDocumento').href = `/retirada/${r.numeroDocumento}/documento`;

  const resumo = [
    ['Status', nomesStatus[r.status]],
    ['Data', r.data],
    ['Equipe', r.equipe],
    ['Almoxarife', r.almoxarife],
    ['Ocorrência', r.ocorrencia],
    ['PEP', r.pep],
    ['Reserva', r.numeroReserva],
  ];
  if (r.motivoCancelamento) resumo.push(['Motivo do cancelamento', r.motivoCancelamento]);

  const grade = document.getElementById('resumo');
  grade.innerHTML = '';
  for (const [rotulo, valor] of resumo) {
    const p = document.createElement('p');
    p.append(criar('strong', `${rotulo}: `));
    if (rotulo === 'Status') {
      const etiqueta = criar('span', valor);
      etiqueta.className = `etiqueta ${r.status}`;
      p.append(etiqueta);
    } else {
      p.append(document.createTextNode(valor ?? ''));
    }
    grade.appendChild(p);
  }

  document.getElementById('linkDrive').value = r.linkDrive ?? '';
  document.getElementById('docSapTransferencia').value = r.cabecalho.docSapTransferencia ?? '';

  const itens = document.getElementById('itens');
  itens.innerHTML = '';
  r.itens.forEach((item, indice) => itens.appendChild(cartaoItem(item, indice, aberta)));

  document.getElementById('acoes').hidden = !aberta;
}

document.getElementById('btnLink').addEventListener('click', () => {
  executar(() => chamar(`/api/retiradas/${numero}/link-drive`, 'PUT', {
    link: document.getElementById('linkDrive').value.trim(),
  }));
});


document.getElementById('btnDocSap').addEventListener('click', () => {
  executar(() => chamar(`/api/retiradas/${numero}/doc-sap-transferencia`, 'PUT', {
    numero: document.getElementById('docSapTransferencia').value.trim(),
  }));
});

document.getElementById('btnFinalizar').addEventListener('click', () => {
  if (!confirm('Encerrar as devoluções e finalizar esta retirada?')) return;
  executar(() => chamar(`/api/retiradas/${numero}/finalizar`, 'POST'));
});

document.getElementById('btnCancelar').addEventListener('click', () => {
  const motivo = prompt('Informe o motivo do cancelamento:');
  if (motivo === null) return;
  executar(() => chamar(`/api/retiradas/${numero}/cancelar`, 'POST', { motivo }));
});

carregar().catch(erro => { aviso.textContent = erro.message; });