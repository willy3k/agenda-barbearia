# Agendamento Willy Cortes

## Arquivos
- `index.html`: o site (agendamento e painel do barbeiro)
- `Code.gs`: o servidor, que grava tudo em uma planilha Google

Sem configurar nada, o `index.html` abre em modo demonstração: os dados ficam só no navegador.

## Colocar em uso real
1. Crie uma planilha no Google Planilhas e abra **Extensões > Apps Script**.
2. Apague o conteúdo e cole o `Code.gs`.
3. No editor do Apps Script, selecione a função `configurarPlanilha` e clique em **Executar**. Autorize o acesso. Isso salva o ID da planilha e cria a aba `Agenda`. O projeto precisa ter sido aberto por **Extensões > Apps Script** nessa planilha. Se for um projeto independente, crie a propriedade `PLANILHA_ID` em **Configurações do projeto > Propriedades do script**, usando o ID da planilha (o trecho entre `/d/` e `/edit` na URL).
4. Em **Configurações do projeto > Propriedades do script**, crie `SENHA` com uma senha longa.
5. Clique em **Implantar > Nova implantação > App da Web**. Executar como: **você**. Quem pode acessar: **qualquer pessoa**. Se já existe implantação, edite-a e escolha **Nova versão**.
6. Copie a URL terminada em `/exec` e cole em `apiUrl`, no topo do script do `index.html`.
7. Publique o `index.html` em uma hospedagem estática (Netlify, Vercel, GitHub Pages).
8. Faça um agendamento de teste e confira na planilha e no painel.

## Personalizar para cada cliente
Edite o bloco `CFG` no `index.html`: nome, endereço, WhatsApp, serviços, preços, barbeiros e horários.
Repita serviços, preços, barbeiros e horários no topo do `Code.gs`.
Depois de mudar o `Code.gs`, atualize a implantação em **Gerenciar implantações > Editar > Nova versão**.

## Limites desta versão
- Não envia lembretes automáticos.
- O painel usa uma única senha para a barbearia.
- Não há verificação do telefone, então alguém pode marcar horários falsos (há limite de 3 por número).
- Não há bloqueio de folgas ou feriados.
- A planilha guarda nome e telefone dos clientes: compartilhe-a só com quem precisa.
