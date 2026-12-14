UPDATE products SET
  name = 'Néctar Kush',
  subtitle = 'Óleo de CBD · 15 ml',
  category = 'Óleos & CBD',
  badge = '15 ml',
  coa_batch = 'KHM-CBD-15',
  thc_cbd_ratio = 'CBD Concentrado',
  volume_label = '15 ml · Conta-Gotas UV',
  terpenes = 'Mirceno · Linalol · Beta-Cariofileno',
  description = 'A essência da matéria em sua forma mais concentrada. Néctar Kush integra a pesquisa botânica de O Jardim de Khemi, explorando os fitocanabinoides em uma composição de base oleosa.',
  image_key = 'elixir_oil',
  model_type = 'dropper',
  sort_order = 1,
  updated_at = NOW()
WHERE slug = 'oleo-de-cbd-15ml';

UPDATE products SET
  name = 'Toque de Khemi',
  subtitle = 'Óleo de massagem · 30 ml',
  category = 'Massagem',
  badge = '30 ml',
  coa_batch = 'KHM-MSG-30',
  thc_cbd_ratio = 'Uso Tópico Botânico',
  volume_label = '30 ml · Frasco Dosador Âmbar',
  terpenes = 'Neroli · Cedro · Lavanda Fina',
  description = 'O cuidado começa pelo toque. Composição oleosa desenvolvida para acompanhar massagens e momentos de cuidado corporal, com inspiração na relação ancestral entre mãos, óleos e matéria viva.',
  image_key = 'massage_elixir',
  model_type = 'pump',
  sort_order = 2,
  updated_at = NOW()
WHERE slug = 'oleo-de-massagem-30ml';

UPDATE products SET
  name = 'Seiva de Jambu',
  subtitle = 'Lubrificante botânico · 10 ml',
  category = 'Lubrificantes',
  badge = '10 ml',
  coa_batch = 'KHM-LUB-10',
  thc_cbd_ratio = 'Botânico Íntimo',
  volume_label = '10 ml · Conta-Gotas de Precisão',
  terpenes = 'Óleo de coco · Jambu concentrado',
  description = 'Da exuberância da flora brasileira nasce uma investigação sobre o toque e a sensorialidade. Composição com óleo de coco, jambu concentrado e fitocanabinoides. Base oleosa: não compatível com preservativos de látex.',
  image_key = 'lubri_oil',
  model_type = 'dropper',
  sort_order = 3,
  updated_at = NOW()
WHERE slug = 'lubri-10ml';

INSERT INTO products (
  slug, name, subtitle, category, price_cents, stock, bottle_stock, restock_qty,
  badge, coa_batch, thc_cbd_ratio, volume_label, terpenes, description,
  image_key, model_type, featured, sort_order
) VALUES (
  'ouro-liquido-10ml', 'Ouro Líquido', 'Preparação oleosa botânica · 10 ml',
  'Lubrificantes', 6000, 5, 10, 10, '10 ml', 'KHM-ORO-10',
  'Infusão botânica', '10 ml · Frasco Oleoso', 'Pussy Kush · Fitocanabinoides',
  'Uma composição que reúne diferentes expressões da pesquisa botânica de O Jardim de Khemi. Óleo de coco purificado e fitocanabinoides. Base oleosa: não compatível com preservativos de látex.',
  'lubri_oil', 'dropper', TRUE, 4
) ON CONFLICT (slug) DO UPDATE SET
  name = EXCLUDED.name,
  subtitle = EXCLUDED.subtitle,
  category = EXCLUDED.category,
  badge = EXCLUDED.badge,
  coa_batch = EXCLUDED.coa_batch,
  thc_cbd_ratio = EXCLUDED.thc_cbd_ratio,
  volume_label = EXCLUDED.volume_label,
  terpenes = EXCLUDED.terpenes,
  description = EXCLUDED.description,
  image_key = EXCLUDED.image_key,
  model_type = EXCLUDED.model_type,
  sort_order = EXCLUDED.sort_order,
  updated_at = NOW();

UPDATE products SET name = 'Jardim Elétrico', subtitle = 'Cachaça de Jambu · 200 ml', category = 'Cachaças Artesanais', badge = '200 ml', coa_batch = 'KHM-JMB-200', thc_cbd_ratio = 'Flor de Jambu', volume_label = '200 ml · Garrafa Artesanal', terpenes = 'Espilantol · Notas Herbáceas Frescas', description = 'Uma expressão da flora brasileira em diálogo com a tradição da cachaça. Inspirada na singularidade do jambu, esta criação explora sabores e sensações da biodiversidade brasileira.', image_key = 'terpene_salts', model_type = 'salt_jar', sort_order = 5, updated_at = NOW() WHERE slug = 'cachaca-jambu-200ml';
UPDATE products SET name = 'Verde Arcano', subtitle = 'Estudo de composição botânica · 200 ml', category = 'Cachaças Artesanais', badge = '200 ml', coa_batch = 'KHM-JMC-200', thc_cbd_ratio = 'Jambu + Cannabis', volume_label = '200 ml · Garrafa Esmeralda', terpenes = 'Espilantol · Limoneno · Pineno Herbal', description = 'Duas espécies, um universo de possibilidades. Estudo experimental de O Jardim de Khemi sobre o encontro entre jambu e Cannabis.', image_key = 'uv_flower', model_type = 'uv_jar', sort_order = 6, updated_at = NOW() WHERE slug = 'cachaca-jambu-cannabis-200ml';
UPDATE products SET name = 'Brasa Dourada', subtitle = 'Cachaça de Pimenta e Canela · 200 ml', category = 'Cachaças Artesanais', badge = '200 ml', coa_batch = 'KHM-PMC-200', thc_cbd_ratio = 'Pimenta & Canela', volume_label = '200 ml · Garrafa Artesanal', terpenes = 'Capsaicina · Cinamaldeído · Cravo', description = 'O encontro entre o calor das especiarias e a tradição da cachaça brasileira. Pimenta e canela encontram a cachaça em uma investigação sobre aromas, contrastes e especiarias.', image_key = 'live_rosin', model_type = 'rosin_jar', sort_order = 7, updated_at = NOW() WHERE slug = 'cachaca-pimenta-y-canela-200ml';
INSERT INTO admin_settings(key, value) VALUES ('store_brand_name', 'O Jardim de Khemi')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
