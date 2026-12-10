-- jmg-trazos · Fase 1 · Rúbrica de etapas gráficas
-- Basada en Lowenfeld (etapas del dibujo), Luquet (realismo) y referencias de figura humana
-- (Goodenough-Harris, Koppitz). Los rangos se solapan a propósito: son orientativos, no normas.

insert into public.rubrica_etapas
  (codigo, nombre, orden, edad_min_meses, edad_max_meses, descripcion, indicadores_tipicos, estimulos)
values
('garabateo_desordenado', 'Garabateo desordenado', 1, 18, 30,
 'Trazos sin control visual, movimiento de todo el brazo. El placer está en el movimiento, no en el resultado.',
 '["trazos largos y cruzados","sale de la hoja","sin formas cerradas","agarre palmar"]',
 '["crayones gruesos y hojas grandes pegadas a la mesa","pintar con dedos","dibujar con tiza en el piso"]'),

('garabateo_controlado', 'Garabateo controlado', 2, 28, 42,
 'Empieza a controlar el trazo: repite líneas, círculos y espirales. Mira lo que hace mientras lo hace.',
 '["círculos y espirales repetidos","trazo dentro de la hoja","primeras formas cerradas","copia un círculo"]',
 '["juegos de trazar caminos","plastilina: bolitas y viboritas","copiar círculos y líneas juntos"]'),

('garabateo_con_nombre', 'Garabateo con nombre', 3, 36, 54,
 'Le pone nombre a lo que dibuja (a veces después de hacerlo). Pasa del pensamiento kinestésico al imaginativo.',
 '["nombra el dibujo","formas cerradas con intención","colores elegidos por gusto","copia una cruz"]',
 '["preguntar ¿me contás qué dibujaste?","dibujar mientras se cuenta un cuento","tijera con punta redonda"]'),

('preesquematica_inicial', 'Preesquemática inicial (renacuajo)', 4, 42, 66,
 'Aparece la figura humana tipo renacuajo: cabeza con piernas. Los objetos flotan en la hoja sin relación espacial.',
 '["figura renacuajo","ojos y boca","objetos flotando","tamaño según importancia afectiva","color no realista"]',
 '["armar un muñeco con partes (rompecabezas del cuerpo)","juegos de nombrar partes del cuerpo","dibujar a la familia"]'),

('preesquematica_avanzada', 'Preesquemática avanzada', 5, 54, 84,
 'La figura humana suma tronco, brazos y más detalles. Aparecen escenas simples y relaciones entre elementos.',
 '["figura con tronco","brazos y manos","pelo, ropa u orejas","primeras escenas","copia un cuadrado","letras o nombre propio"]',
 '["dibujar algo que vivió (paseo, cumple)","copiar formas: cuadrado y triángulo","escribir su nombre en el dibujo"]'),

('esquematica', 'Esquemática', 6, 78, 108,
 'Consolida un esquema propio y estable. Aparece la línea de suelo y de cielo; el color se vuelve más realista.',
 '["línea de suelo","línea de cielo","esquema repetido de figura","color realista","transparencias o rebatimientos"]',
 '["historietas de 3 viñetas","dibujar un mapa de la casa o el barrio","observar y dibujar objetos reales"]'),

('realismo_incipiente', 'Realismo incipiente', 7, 96, 144,
 'Busca representar la realidad visual: superposición, proporción, detalles y primeros intentos de perspectiva.',
 '["superposición de objetos","proporciones","perfil y movimiento","detalle de vestimenta","autocrítica"]',
 '["dibujo de observación","materiales nuevos (acuarela, carbonilla)","valorar el proceso más que el parecido"]')
on conflict (codigo) do update set
  nombre = excluded.nombre, orden = excluded.orden,
  edad_min_meses = excluded.edad_min_meses, edad_max_meses = excluded.edad_max_meses,
  descripcion = excluded.descripcion, indicadores_tipicos = excluded.indicadores_tipicos,
  estimulos = excluded.estimulos;
