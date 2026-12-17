# AutoVerse 8.3
[Visitar o AutoVerse](https://autoverse-site.vercel.app)

Showroom com cinco modelos 3D, personalização, comparação, garagem, simulação de compra e anúncios particulares. As compras são simulações, sem cobrança real.

## Executar
Use Node.js 24. Não há dependências externas para instalar. Execute `npm run build` para montar o GLB original do Brabus e verificar os pacotes. O site está em `public/` e a API da Vercel em `api/index.mjs`. A Vercel utiliza as configurações de `vercel.json`.

O servidor espera `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` nas variáveis do ambiente. A instalação existente usa a função `public.autoverse81`, o esquema `av81` e o bucket privado `autoverse81`. A tabela temporária SQLite em memória é usada para consultar os modelos. Os dados das contas ficam no Supabase. Nunca inclua senhas, chaves privadas nem bancos locais no repositório.

Para servir pelo Node com `npm start`, configure também `AV_PUBLIC_URL` com a origem HTTPS do proxy, que deve preservar o Host. A porta padrão é 10000. Para testes locais da API e dos arquivos, use `npm test` com Node 24. O teste usa dados simulados e não cria contas.

## Verificação após publicar
Abra `/healthz` e consulte `/api/state` como visitante. Verifique a coleção, os cinco modelos no Studio, os favoritos, a comparação e o painel de login. Confira o endereço de retorno do Supabase Auth antes de testar a confirmação por e-mail. As integrações de identificação automática e geração externa são opcionais e vêm desativadas sem credenciais.
