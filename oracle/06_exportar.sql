WHENEVER SQLERROR EXIT FAILURE ROLLBACK
WHENEVER OSERROR EXIT FAILURE ROLLBACK
SET ECHO OFF FEEDBACK OFF HEADING OFF PAGESIZE 0 VERIFY OFF TERMOUT OFF
SET LINESIZE 32767 LONG 1000000 LONGCHUNKSIZE 1000000 TRIMSPOOL ON TAB OFF
SPOOL mongodb/sonar.json
SELECT JSON_OBJECT(
    'productos' VALUE (
        SELECT JSON_ARRAYAGG(JSON_OBJECT(
            '_id' VALUE sku, 'nombre' VALUE nombre, 'categoria' VALUE categoria,
            'precio' VALUE precio, 'stock' VALUE stock, 'minimo' VALUE minimo
        ) ORDER BY sku RETURNING CLOB) FROM productos
    ) FORMAT JSON,
    'ventas' VALUE (
        SELECT JSON_ARRAYAGG(JSON_OBJECT(
            '_id' VALUE v.folio, 'fecha' VALUE TO_CHAR(v.fecha, 'YYYY-MM-DD"T"HH24:MI:SS'),
            'items' VALUE (
                SELECT JSON_ARRAYAGG(JSON_OBJECT(
                    'sku' VALUE d.sku, 'cantidad' VALUE d.cantidad, 'precio_unitario' VALUE d.precio_unitario
                ) ORDER BY d.sku RETURNING CLOB)
                FROM detalle_venta d WHERE d.folio = v.folio
            ) FORMAT JSON RETURNING CLOB
        ) ORDER BY v.folio RETURNING CLOB) FROM ventas v
    ) FORMAT JSON RETURNING CLOB
) FROM dual;
SPOOL OFF
SET TERMOUT ON FEEDBACK ON HEADING ON PAGESIZE 14 LINESIZE 180
