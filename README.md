# Inventário Serhum

Sistema web para organizar os notebooks e celulares corporativos da Serhum.

- **Dashboard** com indicadores, gráficos por status, marca, RAM e SO, e alertas
- **Dispositivos**: busca, filtros, ordenação, visão em tabela ou cartões, exportação e importação CSV (Excel)
- **Kanban**: arraste os cartões para mudar o status (Em uso, Disponível, Avaliação, Manutenção, Baixa)
- **Problemas**: defeitos registrados e verificação automática de dados inconsistentes
- **Histórico**: quem alterou o quê e quando
- **Administradores**: somente e-mails liberados acessam; o administrador principal gerencia o acesso

## Como funciona o acesso

Os dados ficam no Supabase, protegidos por regras RLS: só quem tem o e-mail na tabela `inv_admins` vê ou altera os dados.
Para liberar alguém, adicione o e-mail na tela **Administradores**. A pessoa então abre o site, clica em **Primeiro acesso** e cria a própria senha.

Site estático (HTML, CSS e JS), publicado pelo GitHub Pages. Nenhum dado do inventário fica neste repositório.
