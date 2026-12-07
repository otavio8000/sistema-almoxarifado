async function carregar() {
  const me = await fetch('/api/me');
  if (!me.ok) {
    window.location.href = '/login.html';
    return;
  }
  const usuario = await me.json();
  document.getElementById('nomeUsuario').textContent = `${usuario.nome} (${usuario.perfil})`;

  if (usuario.perfil === 'administrador') {
    document.querySelectorAll('.so-admin').forEach(item => { item.hidden = false; });
  }

  const resposta = await fetch('/api/pesquisa-retiradas');
  if (!resposta.ok) return;
  const todas = await resposta.json();

  // Resumo no topo do painel
  const contar = (status) => todas.filter(l => l.status === status).length;
  document.getElementById('qtdAbertas').textContent = contar('aberta');
  document.getElementById('qtdFinalizadas').textContent = contar('finalizada');
  document.getElementById('qtdCanceladas').textContent = contar('cancelada');

  // Tabela só com as retiradas abertas
  const abertas = todas.filter(l => l.status === 'aberta');
  const corpo = document.getElementById('corpoTabela');
  corpo.innerHTML = '';
  document.getElementById('vazio').hidden = abertas.length > 0;

  for (const l of abertas) {
    const tr = document.createElement('tr');
    const valores = [l.numero_documento, l.data_retirada, l.equipe, l.ocorrencia, l.pep, l.numero_reserva];
    valores.forEach((valor, i) => {
      const td = document.createElement('td');
      if (i === 0) {
        // O número do documento é um link para a tela da retirada
        const link = document.createElement('a');
        link.href = `/retirada/${valor}`;
        link.textContent = valor;
        td.appendChild(link);
      } else {
        td.textContent = valor ?? '';
      }
      tr.appendChild(td);
    });
    corpo.appendChild(tr);
  }
}

document.getElementById('btnSair').addEventListener('click', async () => {
  await fetch('/api/logout', { method: 'POST' });
  window.location.href = '/login.html';
});

carregar();