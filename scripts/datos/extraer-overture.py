# Extrae de Overture Maps Places todos los lugares con nombre de una zona (cualquier giro, cualquier país).
# Uso: pip install duckdb
#      python scripts/datos/extraer-overture.py 2026-09-23.1 -93.30 16.65 -92.95 16.86 zona.json
#      (edición mensual vigente: https://docs.overturemaps.org/release/latest/; luego importar-overture.mjs)
import sys, time, duckdb
release, minx, miny, maxx, maxy, salida = sys.argv[1], *map(float, sys.argv[2:6]), sys.argv[6]
t = time.time()
con = duckdb.connect()
con.sql("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2';")
src = f"s3://overturemaps-us-west-2/release/{release}/theme=places/type=place/*"
con.sql(f"""COPY (SELECT id, names.primary AS name, basic_category, taxonomy.primary AS categoria, confidence,
  websites, socials, len(phones) > 0 AS tel, len(emails) > 0 AS correo,
  addresses[1].freeform AS direccion, addresses[1].locality AS localidad, addresses[1].region AS region, addresses[1].country AS pais,
  bbox.xmin AS lon, bbox.ymin AS lat
  FROM read_parquet('{src}', hive_partitioning=1)
  WHERE bbox.xmin BETWEEN {minx} AND {maxx} AND bbox.ymin BETWEEN {miny} AND {maxy} AND names.primary IS NOT NULL
) TO '{salida}' (FORMAT JSON)""")
print("segundos", round(time.time() - t, 1), con.sql(f"SELECT count(*) FROM read_json_auto('{salida}')").fetchone())
print(con.sql(f"SELECT basic_category, count(*) c, count(*) FILTER (WHERE websites IS NOT NULL) web FROM read_json_auto('{salida}') GROUP BY 1 ORDER BY 2 DESC LIMIT 70").fetchall())
