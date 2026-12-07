const form = document.getElementById('formLogin');
const erro = document.getElementById('erro');

form.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  erro.textContent = '';
  try {
    const resposta = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: document.getElementById('email').value,
        senha: document.getElementById('senha').value,
      }),
    });
    const dados = await resposta.json();
    if (!resposta.ok) {
      erro.textContent = dados.erro;
      return;
    }
    window.location.href = '/painel';
  } catch {
    erro.textContent = 'Não foi possível conectar ao servidor.';
  }
});