# Skills do projeto — quando usar cada uma

Rota de decisão para trabalho no Portal de Cadastro. **Comece sempre pela linha
de cima que couber.** As skills do projeto estão nesta pasta e vão no git; as
demais vêm instaladas no Claude Code.

## 1. Visual e interface

| Situação | Use |
| --- | --- |
| **Qualquer tela deste portal** (Acompanhamento, Solicitações, formulários, Usuários, Blacklist) | **`portal-visual`** (desta pasta) — **sempre primeiro** |
| Direção estética de uma tela nova, sem protótipo pronto | `frontend-design` |
| Dúvida de padrão de UI/UX (toque, navegação, tabela, gráfico) | `ui-ux-pro-max` |
| Auditoria geral de UX da tela | `vectorlab-ux-skills:ux-audit` |
| Parte específica | `vectorlab-ux-skills:` `typography` · `spacing` · `colour-palette` · `viewports` · `page-patterns` · `forms` · `empty-states` · `loaders` · `motion` · `reduced-motion` · `anti-slop` |
| Crítica do que já está pronto | `design:design-critique` |
| Acessibilidade (WCAG) | `design:accessibility-review` |
| Texto de botão, erro, estado vazio | `design:ux-copy` |
| Documentar ou estender o sistema de design | `design:design-system` |

**Regra que vale acima de todas:** neste portal o desenho **já está decidido no
protótipo** (`docs/v2/visual-geral/prototipo/v1`). As skills de design servem
para resolver o que o protótipo não cobre, **nunca** para inventar um visual
diferente dele. Em conflito, o protótipo ganha.

## 2. Código, banco e testes

| Situação | Use |
| --- | --- |
| Rota, serviço ou middleware no Express | `nodejs-backend-patterns` |
| Tabela, índice, tipo de coluna | `postgresql-table-design` |
| Mudança de schema (sempre arquivo numerado em `sql/migrations`, nunca aplicada) | `database-migration` |
| Login, sessão, permissão | `auth-implementation-patterns` |
| Bug que não se explica | `debugging-strategies` |
| Revisar o que foi escrito | `code-review-excellence` ou `engineering:code-review` |
| O que testar e como | `engineering:testing-strategy` |
| Supabase (só SELECT, e só com autorização) | `supabase:supabase` |

## 3. O que NÃO usar aqui

- **`web-artifacts-builder`, `artifact-design`, `theme-factory`,
  `brand-guidelines`:** são para páginas publicadas no claude.ai, com React,
  Tailwind e shadcn. Este portal é **HTML + CSS + JS puro, sem CDN e sem
  build** — usá-las traria dependência nova, que é proibida aqui.
- **`render:*`:** o portal é hospedado na **Vercel**, não na Render.
- **`copywriting`, `seo-*`, `canvas-design`:** são de site de marketing. Este é
  um sistema interno, sem SEO e sem landing page.

## 4. Fecho de qualquer entrega

Pronto · falta · **uma** decisão para validar (com recomendação) ·
"Aguardando validação". Ao fechar o assunto, `/relatorio`.
