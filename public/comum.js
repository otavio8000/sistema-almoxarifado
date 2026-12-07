// Funções compartilhadas pelas telas de cadastro
const toast = document.getElementById('toast');
let temporizador;

// Aviso flutuante no rodapé da tela
function mostrar(texto, comErro = false) {
  toast.textContent = texto;
  toast.className = comErro ? 'toast toast-erro' : 'toast';
  toast.hidden = false;
  clearTimeout(temporizador);
  temporizador = setTimeout(() => { toast.hidden = true; }, 4000);
}

// Chama a API. Erros viram exceção; se a sessão expirou, volta ao login.
async function chamar(url, metodo = 'GET', corpo) {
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

function criarBotao(texto, classe, aoClicar) {
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.className = classe;
  botao.textContent = texto;
  botao.addEventListener('click', aoClicar);
  return botao;
}