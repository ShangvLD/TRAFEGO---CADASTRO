@echo off
rem ===========================================================================
rem  Chama uma rodada da carga automatica da pesquisa BrasilRisk no portal.
rem
rem  Chamado pela tarefa agendada "TRAFEGO - Carga pesquisa BRK", a cada 20 min.
rem  Para rodar na mao, e so dar um duplo clique neste arquivo.
rem
rem  E irmao de espelhar-canal.cmd, e pelo mesmo motivo: a tarefa precisa
rem  entrar na pasta do projeto antes (o .env e o node_modules estao la) e
rem  precisa de um lugar para escrever o log. Na linha de comando da tarefa
rem  isso ficaria invisivel; aqui da para ler e mudar.
rem
rem  O SEGREDO NAO APARECE AQUI nem no log: ele fica no .env e quem o le e o
rem  node, que nunca o imprime.
rem ===========================================================================

cd /d "%~dp0.."

if not exist "logs" mkdir "logs"

node scripts\chamar-carga-pesquisa.js >> "logs\carga-pesquisa.log" 2>&1

rem Log muito grande vira um arquivo novo. Aqui cada rodada escreve UMA linha,
rem entao 2 MB guardam muitos meses - mas o teto fica, pela mesma razao do
rem espelho: arquivo que cresce sem limite ninguem le.
for %%A in ("logs\carga-pesquisa.log") do if %%~zA GTR 2097152 move /y "logs\carga-pesquisa.log" "logs\carga-pesquisa.anterior.log" >nul

exit /b %errorlevel%
