@echo off
rem ===========================================================================
rem  Roda uma rodada do coletor da pesquisa OpenTech (SGR) direto na VM.
rem
rem  Chamado pela tarefa agendada "TRAFEGO - Coletor pesquisa OpenTech", a cada
rem  30 min. Para rodar na mao, e so dar um duplo clique neste arquivo.
rem
rem  E irmao de ..\scripts\carga-pesquisa.cmd (BRK), e pelo mesmo motivo: a
rem  tarefa precisa entrar na pasta do projeto antes (os .env e o node_modules
rem  estao la) e precisa de um lugar para escrever o log.
rem
rem  OS SEGREDOS NAO APARECEM AQUI nem no log: usuario/senha ficam em
rem  API_Opentech\.env e a string do banco no .env da raiz; quem os le e o
rem  node, que nunca os imprime.
rem ===========================================================================

rem Sobe da pasta API_Opentech para a RAIZ do projeto (onde esta o .env e o node_modules).
cd /d "%~dp0.."

if not exist "logs" mkdir "logs"

node API_Opentech\coletor-pesquisa.js >> "logs\coletor-opentech.log" 2>&1

rem Log muito grande vira um arquivo novo (cada rodada escreve uma linha).
for %%A in ("logs\coletor-opentech.log") do if %%~zA GTR 2097152 move /y "logs\coletor-opentech.log" "logs\coletor-opentech.anterior.log" >nul

exit /b %errorlevel%
