const NOMES_STATUS = { aberta: 'Aberta', finalizada: 'Finalizada', cancelada: 'Cancelada' };
const aviso = document.getElementById('aviso');

function novaOpcao(valor, texto) {
  const opcao = document.createElement('option');
  opcao.value = valor;
  opcao.textContent = texto;
  return opcao;
}

// Monta a consulta com os filtros preenchidos (os vazios ficam de fora)
function parametros() {
  const campos = {
    de: 'fDe', ate: 'fAte', idEquipe: 'fEquipe', status: 'fStatus',
    material: 'fMaterial', pep: 'fPep', reserva: 'fReserva', ocorrencia: 'fOcorrencia',
  };
  const params = new URLSearchParams();
  for (const [nome, id] of Object.entries(campos)) {
    const valor = document.getElementById(id).value.trim();
    if (valor) params.set(nome, valor);
  }
  return params;
}

function formatarData(valor) {
  return valor ? String(valor).split('-').reverse().join('/') : '';
}

async function pesquisar() {
  aviso.textContent = '';
  const resposta = await fetch(`/api/pesquisa-retiradas?${parametros()}`);
  if (resposta.status === 401) {
    window.location.href = '/login.html';
    return;
  }
  const dados = await resposta.json();
  if (!resposta.ok) {
    aviso.textContent = dados.erro;
    return;
  }

  document.getElementById('contagem').textContent = `${dados.length} retirada(s) encontrada(s).`;
  const corpo = document.getElementById('corpoTabela');
  corpo.innerHTML = '';

  for (const l of dados) {
    const tr = document.createElement('tr');
    const celulas = [
      l.numero_documento, formatarData(l.data_retirada), l.equipe, l.ocorrencia,
      l.pep, l.numero_reserva, NOMES_STATUS[l.status] ?? l.status, l.almoxarife, l.link_drive,
    ];
    celulas.forEach((valor, i) => {
      const td = document.createElement('td');
      if (i === 0) {
        const link = document.createElement('a');
        link.href = `/retirada/${valor}`;
        link.textContent = valor;
        td.appendChild(link);
      } else if (i === 6) {
        const etiqueta = document.createElement('span');
        etiqueta.className = `etiqueta ${l.status}`;
        etiqueta.textContent = valor;
        td.appendChild(etiqueta);
      } else if (i === 8) {
        // O link do Drive só vira link clicável se começar com http(s)
        if (valor && /^https?:\/\//i.test(valor)) {
          const drive = document.createElement('a');
          drive.href = valor;
          drive.target = '_blank';
          drive.rel = 'noopener';
          drive.textContent = 'Abrir';
          td.appendChild(drive);
        }
      } else {
        td.textContent = valor ?? '';
      }
      tr.appendChild(td);
    });
    corpo.appendChild(tr);
  }
}

document.getElementById('formFiltros').addEventListener('submit', (evento) => {
  evento.preventDefault();
  pesquisar();
});

document.getElementById('btnLimpar').addEventListener('click', () => {
  document.getElementById('formFiltros').reset();
  pesquisar();
});

// RF10: a exportação usa os mesmos filtros que estão na tela
document.getElementById('btnExcel').addEventListener('click', () => {
  window.location.href = `/api/pesquisa-retiradas/excel?${parametros()}`;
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
  const materiais = await respMateriais.json();

  const selectEquipe = document.getElementById('fEquipe');
  selectEquipe.appendChild(novaOpcao('', 'Todas'));
  for (const e of equipes) selectEquipe.appendChild(novaOpcao(e.id, e.nome));

  const selectMaterial = document.getElementById('fMaterial');
  selectMaterial.appendChild(novaOpcao('', 'Todos'));
  for (const m of materiais) selectMaterial.appendChild(novaOpcao(m.codigo, `${m.codigo} - ${m.nome}`));

  pesquisar();
}

iniciar();