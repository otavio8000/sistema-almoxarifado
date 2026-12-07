// A URL é /retirada/3/documento, então o número do documento é o terceiro pedaço
const numero = window.location.pathname.split('/')[2];
document.getElementById('linkExcel').href = `/api/retiradas/${numero}/excel`;

function formatarData(valor) {
  return valor ? String(valor).split('-').reverse().join('/') : '';
}

function formatarHora(valor) {
  return valor ? String(valor).slice(0, 5) : '';
}

function juntar(...partes) {
  return partes.filter(Boolean).join(' ');
}

async function carregar() {
  const resposta = await fetch(`/api/retiradas/${numero}`);
  if (resposta.status === 401) {
    window.location.href = '/login.html';
    return;
  }
  const r = await resposta.json();
  if (!resposta.ok) {
    document.getElementById('aviso').textContent = r.erro;
    return;
  }

  document.getElementById('voltar').href = `/retirada/${r.numeroDocumento}`;

  const c = r.cabecalho;

  // Se a data da devolução do cabeçalho não foi preenchida, usa a data da última devolução
  const datasDevolucao = r.itens.flatMap(i => i.devolucoes.map(d => d.data)).sort();
  const dataDevolucao = c.dataDevolucao || datasDevolucao[datasDevolucao.length - 1] || null;

  const valores = {
    numeroDocumento: r.numeroDocumento,
    processamentoReserva: juntar(formatarData(c.dataProcessamentoReserva), formatarHora(c.horaProcessamentoReserva)),
    municipio: c.municipio,
    localidade: c.localidade,
    areaSetor: c.areaSetor,
    saquePlanejado: juntar(formatarData(c.dataSaquePlanejada), formatarHora(c.horaSaquePlanejada)),
    equipe: r.equipe,
    placaVeiculo: c.placaVeiculo,
    requisicao: c.requisicao,
    dataRequisicao: formatarData(c.dataRequisicao),
    solicitadoPor: c.solicitadoPor,
    autorizadoPor: c.autorizadoPor,
    ocorrencia: r.ocorrencia,
    numeroComponente: c.numeroComponente,
    pep: r.pep,
    dataDevolucao: formatarData(dataDevolucao),
    docSapTransferencia: c.docSapTransferencia,
    nomeRecebedor: c.nomeRecebedor,
    matriculaRecebedor: c.matriculaRecebedor,
    nomeEntregador: c.nomeEntregador,
    matriculaEntregador: c.matriculaEntregador,
    nomeSeparador: c.nomeSeparador,
    matriculaSeparador: c.matriculaSeparador,
    dataRecebimento: formatarData(r.data),
    observacao: c.observacao,
  };
  for (const elemento of document.querySelectorAll('[data-c]')) {
    elemento.textContent = valores[elemento.dataset.c] ?? '';
  }

  if (r.status === 'cancelada') {
    const selo = document.getElementById('selo');
    selo.textContent = `RETIRADA CANCELADA: ${r.motivoCancelamento ?? ''}`;
    selo.hidden = false;
  }

  // Tabela de itens: o número da reserva se repete em todas as linhas (RN13)
  const corpo = document.getElementById('corpoItens');
  for (const i of r.itens) {
    const series = i.identificacoes.filter(d => d.tipo === 'serie');
    const placas = i.identificacoes.filter(d => d.tipo === 'placa');
    const celulas = [
      r.numeroReserva,
      i.codigo,
      i.nome,
      i.unidade,
      i.qtdSolicitada,
      i.qtdExpedida,
      i.qtdBaixada,
      i.totalDevolvido,
      series.map(d => d.numero).join('\n'),
      series.map(d => d.grupo).join('\n'),
      placas.map(d => d.numero).join('\n'),
      i.docSapSaque,
      i.docSapDevolucao,
    ];
    const tr = document.createElement('tr');
    for (const valor of celulas) {
      const td = document.createElement('td');
      td.textContent = valor ?? '';
      tr.appendChild(td);
    }
    corpo.appendChild(tr);
  }
}

document.getElementById('btnImprimir').addEventListener('click', () => window.print());

carregar().catch(() => {
  document.getElementById('aviso').textContent = 'Não foi possível carregar o documento.';
    document.getElementById('linkExcel').href = `/api/retiradas/${r.numeroDocumento}/excel`;
});