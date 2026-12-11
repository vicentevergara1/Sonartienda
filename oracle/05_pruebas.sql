WHENEVER OSERROR EXIT FAILURE ROLLBACK
WHENEVER SQLERROR EXIT FAILURE ROLLBACK
SET SERVEROUTPUT ON SIZE UNLIMITED
SET SQLBLANKLINES ON
SET LINESIZE 180
PROMPT Informe del 10 de junio (fin excluido)
CALL p_informe(DATE '2026-06-10', DATE '2026-06-11');
PROMPT Historial completo
CALL p_cierre();
SELECT f_ingresos(DATE '2026-06-01', DATE '2026-07-01') AS clp, f_alertas() AS alertas FROM dual;

DECLARE
    n NUMBER;
    v_filas NUMBER;
    v_eventos NUMBER;
    v_ok NUMBER := 0;
    PROCEDURE verificar(p_condicion BOOLEAN, p_caso VARCHAR2) IS
    BEGIN
        IF p_condicion IS NULL OR NOT p_condicion THEN
            RAISE_APPLICATION_ERROR(-20999, 'Fallo: ' || p_caso);
        END IF;
        v_ok := v_ok + 1;
        DBMS_OUTPUT.PUT_LINE('OK ' || v_ok || ' ' || p_caso);
    END;
    PROCEDURE rechazo(p_folio NUMBER, p_items pkg_ventas.t_carrito, p_error NUMBER) IS
        v_codigo NUMBER := 0;
    BEGIN
        BEGIN
            pkg_ventas.registrar(p_folio, DATE '2026-06-12', p_items);
        EXCEPTION WHEN OTHERS THEN v_codigo := SQLCODE;
        END;
        verificar(v_codigo = p_error, 'rechazo ' || p_error || ' folio ' || p_folio);
    END;
BEGIN
    SAVEPOINT pruebas;
    SELECT COUNT(*) INTO n FROM user_errors WHERE attribute = 'ERROR';
    verificar(n = 0, 'sin errores de compilacion en el esquema de prueba');
    SELECT COUNT(*) INTO n FROM ventas;
    verificar(n = 2, 'dos ventas');
    SELECT SUM(cantidad), COUNT(*) INTO n, v_filas FROM detalle_venta;
    verificar(n = 6 AND v_filas = 4, 'cuatro lineas y seis unidades');
    verificar(f_ingresos(DATE '2026-06-01', DATE '2026-07-01') = 95000, 'junio CLP 95000');
    verificar(f_ingresos(DATE '2026-06-10', DATE '2026-06-11') = 62000, 'fin excluido CLP 62000');
    verificar(f_ingresos(DATE '2026-06-11', DATE '2026-06-12') = 33000, 'segundo dia CLP 33000');
    verificar(f_ingresos(DATE '2026-07-01', DATE '2026-08-01') = 0, 'periodo vacio');
    verificar(f_alertas = 2, 'dos alertas');
    SELECT COUNT(*) INTO n FROM productos WHERE
        (sku='VIN-01' AND stock=2) OR (sku='VIN-02' AND stock=6) OR
        (sku='COL-01' AND stock=1) OR (sku='CD-01' AND stock=3);
    verificar(n = 4, 'saldos por SKU');
    SELECT COUNT(*) INTO v_eventos FROM bitacora_detalle;
    verificar(v_eventos = 4, 'cuatro sentencias de detalle');

    UPDATE productos SET precio = 32000 WHERE sku = 'VIN-01';
    verificar(f_ingresos(DATE '2026-06-01', DATE '2026-07-01') = 95000, 'precio historico invariable');
    rechazo(1001, pkg_ventas.t_carrito(pkg_ventas.linea('CD-01', 1)), -20005);
    rechazo(3000, pkg_ventas.t_carrito(), -20004);
    rechazo(3001, pkg_ventas.t_carrito(pkg_ventas.linea('CD-01', 0)), -20001);
    rechazo(3002, pkg_ventas.t_carrito(pkg_ventas.linea('CD-01', 1.5)), -20001);
    rechazo(3003, pkg_ventas.t_carrito(pkg_ventas.linea('NO-EXISTE', 1)), -20002);
    rechazo(3004, pkg_ventas.t_carrito(pkg_ventas.linea('CD-01', 1), pkg_ventas.linea('VIN-01', 3)), -20003);
    rechazo(3005, pkg_ventas.t_carrito(pkg_ventas.linea('CD-01', 1), pkg_ventas.linea('CD-01', 1)), -20005);
    rechazo(0, pkg_ventas.t_carrito(pkg_ventas.linea('VIN-01', 1)), -20007);
    SELECT COUNT(*) INTO n FROM ventas;
    verificar(n = 2, 'sin cabeceras parciales');
    SELECT stock INTO n FROM productos WHERE sku = 'CD-01';
    verificar(n = 3, 'reversion del primer descuento');
    SELECT COUNT(*) INTO n FROM bitacora_detalle;
    verificar(n = v_eventos, 'sin eventos de ventas fallidas');
    SELECT precio INTO n FROM productos WHERE sku = 'VIN-01';
    verificar(n = 32000, 'se conserva el trabajo previo del cliente');

    INSERT INTO ventas VALUES (4000, DATE '2026-06-15');
    INSERT INTO detalle_venta(folio, sku, cantidad)
        SELECT 4000, sku, 1 FROM productos WHERE sku IN ('CD-01','VIN-01');
    v_filas := SQL%ROWCOUNT;
    SELECT COUNT(*) INTO n FROM bitacora_detalle;
    verificar(v_filas = 2 AND n = v_eventos + 1, 'dos filas y un evento por sentencia');
    SELECT COUNT(*) INTO n FROM productos WHERE (sku='CD-01' AND stock=2) OR (sku='VIN-01' AND stock=1);
    verificar(n = 2 AND f_alertas = 3, 'dos descuentos y alerta al igualar el minimo');

    BEGIN
        DELETE FROM detalle_venta WHERE folio = 4000;
        verificar(FALSE, 'borrado indebido');
    EXCEPTION WHEN OTHERS THEN verificar(SQLCODE = -20006, 'detalle inmutable'); END;
    BEGIN
        INSERT INTO detalle_venta(folio, sku, cantidad) VALUES (9999, 'CD-01', 1);
        verificar(FALSE, 'sin venta padre');
    EXCEPTION WHEN OTHERS THEN verificar(SQLCODE = -2291, 'clave foranea'); END;
    BEGIN
        UPDATE productos SET stock = -1 WHERE sku = 'CD-01';
        verificar(FALSE, 'saldo negativo');
    EXCEPTION WHEN OTHERS THEN verificar(SQLCODE = -2290, 'restriccion de stock'); END;
    BEGIN
        n := f_ingresos(DATE '2026-06-10', DATE '2026-06-10');
        verificar(FALSE, 'intervalo vacio');
    EXCEPTION WHEN OTHERS THEN verificar(SQLCODE = -20008, 'intervalo invalido'); END;
    UPDATE productos SET stock = 1000 WHERE sku = 'VIN-02';
    FOR i IN 1 .. 1000 LOOP
        pkg_ventas.registrar(5000 + i, DATE '2026-07-10', pkg_ventas.t_carrito(pkg_ventas.linea('VIN-02', 1)));
    END LOOP;
    verificar(f_ingresos(DATE '2026-07-01', DATE '2026-08-01') = 30000000, 'lote de 1000 ventas CLP 30000000');
    SELECT stock INTO n FROM productos WHERE sku = 'VIN-02';
    verificar(n = 0, 'ultima unidad vendida sin saldo negativo');
    p_informe(DATE '2026-07-01', DATE '2026-08-01');
    ROLLBACK TO pruebas;
    SELECT COUNT(*) INTO n FROM bitacora_detalle;
    verificar(n = 4 AND f_alertas = 2 AND f_ingresos(DATE '2026-06-01', DATE '2026-07-01') = 95000,
              'estado original restablecido');
    DBMS_OUTPUT.PUT_LINE('ORACLE OK ' || v_ok || ' controles');
    p_cierre;
EXCEPTION
    WHEN OTHERS THEN
        ROLLBACK TO pruebas;
        RAISE;
END;
/
