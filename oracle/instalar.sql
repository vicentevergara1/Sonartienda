WHENEVER OSERROR EXIT FAILURE ROLLBACK
WHENEVER SQLERROR EXIT FAILURE ROLLBACK
SET SERVEROUTPUT ON SIZE UNLIMITED
SET SQLBLANKLINES ON
SET DEFINE OFF
SET VERIFY OFF
SET LINESIZE 180
SET TRIMSPOOL ON
COLUMN product FORMAT A45
COLUMN version_full FORMAT A16
DECLARE
    n NUMBER;
BEGIN
    SELECT COUNT(*) INTO n FROM user_objects WHERE object_name IN (
        'PRODUCTOS','VENTAS','DETALLE_VENTA','BITACORA_DETALLE','IX_DETALLE_SKU','IX_VENTAS_FECHA',
        'TR_DETALLE_FILA','TR_DETALLE_SENTENCIA','PKG_VENTAS','F_INGRESOS','F_ALERTAS','P_INFORME','P_CIERRE');
    IF n > 0 THEN
        RAISE_APPLICATION_ERROR(-20010, 'Use un esquema nuevo. Para repetir las pruebas use oracle/05_pruebas.sql');
    END IF;
END;
/
SPOOL evidencias/oracle.log
SELECT product, version_full FROM product_component_version WHERE product LIKE 'Oracle Database%';
@@01_modelo.sql
@@02_ventas.sql
@@03_informes.sql
DECLARE
    n NUMBER;
BEGIN
    SELECT COUNT(*) INTO n FROM user_objects
    WHERE object_name IN ('TR_DETALLE_FILA','TR_DETALLE_SENTENCIA','PKG_VENTAS',
                          'F_INGRESOS','F_ALERTAS','P_INFORME','P_CIERRE') AND status = 'VALID';
    IF n <> 8 THEN RAISE_APPLICATION_ERROR(-20011, 'Revise USER_ERRORS'); END IF;
END;
/
@@04_datos.sql
@@05_pruebas.sql
SPOOL OFF
@@06_exportar.sql
PROMPT Instalacion completa. Archivo mongodb/sonar.json listo.
