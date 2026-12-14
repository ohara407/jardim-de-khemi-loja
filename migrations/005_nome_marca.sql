INSERT INTO admin_settings(key, value) VALUES ('store_brand_name', 'O Jardim de Khemi')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
