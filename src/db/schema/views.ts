import { sqliteView, text, integer, real } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

export const vw_location = sqliteView("vw_location", {
  id_a: text("id_a").primaryKey(),
  codigo: text("codigo"),
  lng: real("lng"),
  lat: real("lat"),
  arbolVerificado: integer("arbolVerificado", { mode: "boolean" }),
}).as(sql`
  SELECT 
    a.id_a,
    a.codigo,
    MAX(CASE WHEN c.idMetaCaracteristica = 2 THEN CAST(c.valor AS REAL) ELSE NULL END) as lng,
    MAX(CASE WHEN c.idMetaCaracteristica = 3 THEN CAST(c.valor AS REAL) ELSE NULL END) as lat,
    a.arbolVerificado
  FROM tb_arbol a
  LEFT JOIN tb_caracteristica c ON a.id_a = c.idArbol
  WHERE c.habilitado = 1 AND a.habilitado = 1
  GROUP BY a.id_a, a.codigo, a.arbolVerificado
`);